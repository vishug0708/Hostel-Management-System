const db = require("../config/database");
const { generateQrPngBuffer, generateQrSvgString } = require("../utils/qrCodeGenerator");
const { saveVisitorMemberPhoto } = require("../services/visitorPhotoStorageService");
const {
    ACTIVE_REQUEST_STATUSES,
    VISITOR_UTC_SQL,
    VISITOR_DATE_SQL,
    VISITOR_TIME_SQL,
    getVisitingHoursConfig,
    getIndiaNowParts,
    istDateTimeToUtcDate,
    toMysqlUtcDatetime,
    formatIstDateDisplay,
    formatIstTimeDisplay,
    sanitizeText,
    isValidEmail,
    normalizePhone,
    isValidPhone,
    buildQrPayloadForMember,
    syncVisitorRequestStateInExecutor,
    formatMemberForResponse,
    formatRequestSummary,
    insertStudentNotificationSafe
} = require("../utils/visitorHelpers");

const ALLOWED_RELATIONSHIPS = new Set([
    "Father",
    "Mother",
    "Parent",
    "Guardian",
    "Brother",
    "Sister",
    "Sibling",
    "Relative",
    "Spouse",
    "Other"
]);

const fetchStudentWithHostelContext = async (executor, studentId) => {
    const [studentRows] = await executor.query(
        `SELECT id, name, email, mobile, hostel, photo
         FROM students
         WHERE id = ?
         LIMIT 1`,
        [studentId]
    );
    if (studentRows.length === 0) return null;

    const student = studentRows[0];
    const [allocRows] = await executor.query(
        `SELECT r.room_no, r.block, r.hostel
         FROM room_allocation ra
         INNER JOIN rooms r ON ra.room_id = r.id
         WHERE ra.student_id = ?
           AND ra.status = 'Allocated'
         ORDER BY ra.id DESC
         LIMIT 1`,
        [studentId]
    );

    const activeRoom = allocRows[0] || null;
    const hostelName = String(activeRoom?.hostel || student.hostel || "").trim() || null;

    return {
        ...student,
        hostel_name: hostelName,
        room_no: activeRoom?.room_no || null,
        block: activeRoom?.block || null
    };
};

const syncActiveRequestsForStudent = async (executor, studentId, now = new Date()) => {
    const placeholders = ACTIVE_REQUEST_STATUSES.map(() => "?").join(", ");
    const [activeIds] = await executor.query(
        `SELECT id
         FROM visitor_requests
         WHERE student_id = ?
           AND visit_status IN (${placeholders})`,
        [studentId, ...ACTIVE_REQUEST_STATUSES]
    );

    for (const row of activeIds) {
        await syncVisitorRequestStateInExecutor(executor, row.id, now);
    }

    const [remaining] = await executor.query(
        `SELECT id, request_code, visit_status,
                ${VISITOR_DATE_SQL("visit_date", "visit_date")},
                ${VISITOR_TIME_SQL("scheduled_entry_time", "scheduled_entry_time")},
                ${VISITOR_TIME_SQL("scheduled_exit_time", "scheduled_exit_time")}
         FROM visitor_requests
         WHERE student_id = ?
           AND visit_status IN (${placeholders})
         ORDER BY id DESC
         LIMIT 1`,
        [studentId, ...ACTIVE_REQUEST_STATUSES]
    );

    return remaining[0] || null;
};

const getMembersForRequests = async (executor, requestIds) => {
    if (!Array.isArray(requestIds) || requestIds.length === 0) return new Map();
    const placeholders = requestIds.map(() => "?").join(", ");
    const [rows] = await executor.query(
        `SELECT vm.id,
                vm.visitor_request_id,
                vm.visitor_number,
                vm.pass_code,
                vm.full_name,
                vm.relationship,
                vm.phone,
                vm.email,
                vm.photo_mime,
                vm.photo_size,
                vm.photo_storage,
                vm.photo_external_url,
                vm.qr_token_encrypted,
                vm.visit_status,
                ${VISITOR_UTC_SQL("vm.actual_entry_time", "actual_entry_time")},
                vm.entry_verified_by,
                se_in.name AS entry_security_name,
                ${VISITOR_UTC_SQL("vm.actual_exit_time", "actual_exit_time")},
                vm.exit_verified_by,
                se_out.name AS exit_security_name,
                vm.late_exit_minutes,
                vm.email_status,
                vm.email_attempts,
                ${VISITOR_UTC_SQL("vm.email_sent_at", "email_sent_at")},
                vm.email_error
         FROM visitor_members vm
         LEFT JOIN security se_in ON vm.entry_verified_by = se_in.id
         LEFT JOIN security se_out ON vm.exit_verified_by = se_out.id
         WHERE vm.visitor_request_id IN (${placeholders})
         ORDER BY vm.visitor_request_id ASC, vm.visitor_number ASC`,
        requestIds
    );

    const grouped = new Map();
    for (const row of rows) {
        const key = Number(row.visitor_request_id);
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(row);
    }
    return grouped;
};

// ======================================================
// GET ELIGIBILITY & STUDENT CONTEXT
// GET /api/student/visitors/eligibility
// ======================================================
const getStudentVisitorEligibility = async (req, res) => {
    try {
        const studentCtx = await fetchStudentWithHostelContext(db, req.student.id);
        if (!studentCtx) {
            return res.status(404).json({
                success: false,
                message: "Student profile not found."
            });
        }

        const hours = getVisitingHoursConfig();
        const blocking = await syncActiveRequestsForStudent(db, studentCtx.id);

        let eligible = true;
        let reason = "";

        if (!studentCtx.hostel_name) {
            eligible = false;
            reason = "You must be assigned to a hostel before submitting a visitor request.";
        } else if (blocking) {
            eligible = false;
            reason = `You already have an active visitor request (${blocking.request_code} · ${blocking.visit_status}) on ${formatIstDateDisplay(blocking.visit_date)}. You can submit a new request once it is completed, expired, or rejected.`;
        }

        return res.status(200).json({
            success: true,
            eligible,
            reason,
            active_request: blocking
                ? {
                      id: Number(blocking.id),
                      request_code: blocking.request_code,
                      visit_status: blocking.visit_status,
                      visit_date: blocking.visit_date,
                      visit_date_display: formatIstDateDisplay(blocking.visit_date)
                  }
                : null,
            visiting_hours: {
                start: hours.start,
                end: hours.end,
                start_display: formatIstTimeDisplay(hours.startHms),
                end_display: formatIstTimeDisplay(hours.endHms)
            },
            student: {
                id: Number(studentCtx.id),
                student_id: `STU-${String(studentCtx.id).padStart(4, "0")}`,
                name: studentCtx.name,
                email: studentCtx.email,
                mobile: studentCtx.mobile,
                hostel_name: studentCtx.hostel_name,
                room_no: studentCtx.room_no || "Not Allocated",
                block: studentCtx.block || "—"
            }
        });
    } catch (error) {
        console.error("Student Visitor Eligibility Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to verify visitor request eligibility."
        });
    }
};

// ======================================================
// CREATE VISITOR REQUEST (TRANSACTIONAL WITH PHOTOS)
// POST /api/student/visitors
// ======================================================
const createStudentVisitorRequest = async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const studentId = req.student.id;
        const studentCtx = await fetchStudentWithHostelContext(conn, studentId);
        if (!studentCtx) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Student account not found."
            });
        }

        if (!studentCtx.hostel_name) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "You must be assigned to a hostel to submit a visitor request."
            });
        }

        // Lock student's existing requests to prevent race condition duplicates
        await conn.query(
            `SELECT id FROM visitor_requests WHERE student_id = ? FOR UPDATE`,
            [studentId]
        );

        const blocking = await syncActiveRequestsForStudent(conn, studentId);
        if (blocking) {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: `You already have an active visitor request (${blocking.request_code} · ${blocking.visit_status}). Wait until it is completed, expired, or rejected before creating another.`
            });
        }

        const totalVisitors = Number(req.body?.total_visitors);
        if (totalVisitors !== 1 && totalVisitors !== 2) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Total visitors must be 1 or 2."
            });
        }

        const visitDate = String(req.body?.visit_date || "").trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(visitDate)) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Please select a valid visit date (YYYY-MM-DD)."
            });
        }

        const entryTimeRaw = String(req.body?.scheduled_entry_time || "").trim();
        const exitTimeRaw = String(req.body?.scheduled_exit_time || "").trim();
        const entryTimeMatch = entryTimeRaw.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);
        const exitTimeMatch = exitTimeRaw.match(/^(\d{2}):(\d{2})(?::\d{2})?$/);

        if (!entryTimeMatch || !exitTimeMatch) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Please select valid scheduled entry and exit times."
            });
        }

        const entryHm = `${entryTimeMatch[1]}:${entryTimeMatch[2]}`;
        const exitHm = `${exitTimeMatch[1]}:${exitTimeMatch[2]}`;
        const entryHms = `${entryHm}:00`;
        const exitHms = `${exitHm}:00`;

        const entryUtc = istDateTimeToUtcDate(visitDate, entryHms);
        const exitUtc = istDateTimeToUtcDate(visitDate, exitHms);
        if (!entryUtc || !exitUtc) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Invalid visit date or time."
            });
        }

        const now = new Date();
        const indiaNow = getIndiaNowParts(now);

        if (visitDate < indiaNow.date) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Past dates are not allowed for visitor requests."
            });
        }

        if (exitHms <= entryHms) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Scheduled exit time must be strictly after scheduled entry time."
            });
        }

        const hours = getVisitingHoursConfig();
        if (entryHms < hours.startHms || exitHms > hours.endHms) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Visits are allowed only during hostel visiting hours (${formatIstTimeDisplay(hours.startHms)} to ${formatIstTimeDisplay(hours.endHms)}).`
            });
        }

        if (visitDate === indiaNow.date && entryUtc.getTime() < now.getTime()) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Scheduled entry time cannot be in the past for today's visit."
            });
        }

        const purpose = sanitizeText(req.body?.purpose, 300);
        if (purpose.length < 3) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Please enter a valid purpose of visit (minimum 3 characters)."
            });
        }

        let parsedVisitors = [];
        try {
            if (typeof req.body?.visitors === "string") {
                parsedVisitors = JSON.parse(req.body.visitors);
            } else if (Array.isArray(req.body?.visitors)) {
                parsedVisitors = req.body.visitors;
            }
        } catch {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Invalid visitors payload format."
            });
        }

        if (!Array.isArray(parsedVisitors) || parsedVisitors.length !== totalVisitors) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Details for exactly ${totalVisitors} visitor(s) are required.`
            });
        }

        const photos = req.validatedVisitorPhotos || {};
        const cleanMembers = [];

        for (let i = 0; i < totalVisitors; i += 1) {
            const raw = parsedVisitors[i] || {};
            const fullName = sanitizeText(raw.full_name, 120);
            const relRaw = sanitizeText(raw.relationship, 80);
            const phone = normalizePhone(raw.phone);
            const email = String(raw.email || "").trim().toLowerCase();

            if (fullName.length < 2) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${i + 1}: Please enter full name (at least 2 characters).`
                });
            }

            if (!relRaw || !ALLOWED_RELATIONSHIPS.has(relRaw)) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${i + 1}: Please select a valid relationship.`
                });
            }

            if (!isValidPhone(phone)) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${i + 1}: Please enter a valid 10-digit mobile number.`
                });
            }

            if (!isValidEmail(email)) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${i + 1}: Please enter a valid email address.`
                });
            }

            if (!photos[i]) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${i + 1}: Visitor photo upload (JPG/PNG/WEBP, max 2 MB) is mandatory.`
                });
            }

            cleanMembers.push({
                visitor_number: i + 1,
                full_name: fullName,
                relationship: relRaw,
                phone,
                email,
                photo: photos[i]
            });
        }

        if (totalVisitors === 2) {
            if (cleanMembers[0].email === cleanMembers[1].email) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Visitor 1 and Visitor 2 must have different email addresses so each receives their individual QR pass."
                });
            }
            if (cleanMembers[0].phone === cleanMembers[1].phone) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Visitor 1 and Visitor 2 must have distinct phone numbers."
                });
            }
        }

        const tempCode = `TMP-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
        const qrValidUntilUtc = toMysqlUtcDatetime(exitUtc);

        const [insertReqResult] = await conn.query(
            `INSERT INTO visitor_requests (
                request_code,
                student_id,
                hostel_name,
                room_no,
                block,
                total_visitors,
                visit_date,
                scheduled_entry_time,
                scheduled_exit_time,
                purpose,
                rector_status,
                visit_status,
                qr_valid_until
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 'Awaiting Approval', ?)`,
            [
                tempCode,
                studentId,
                studentCtx.hostel_name,
                studentCtx.room_no,
                studentCtx.block,
                totalVisitors,
                visitDate,
                entryHms,
                exitHms,
                purpose,
                qrValidUntilUtc
            ]
        );

        const requestId = insertReqResult.insertId;
        const requestCode = `VP-${String(requestId).padStart(5, "0")}`;

        await conn.query(
            `UPDATE visitor_requests SET request_code = ? WHERE id = ?`,
            [requestCode, requestId]
        );

        for (const member of cleanMembers) {
            const [memberRes] = await conn.query(
                `INSERT INTO visitor_members (
                    visitor_request_id,
                    visitor_number,
                    full_name,
                    relationship,
                    phone,
                    email,
                    visit_status,
                    email_status
                ) VALUES (?, ?, ?, ?, ?, ?, 'Pending Approval', 'Not Required')`,
                [
                    requestId,
                    member.visitor_number,
                    member.full_name,
                    member.relationship,
                    member.phone,
                    member.email
                ]
            );

            await saveVisitorMemberPhoto(conn, memberRes.insertId, member.photo);
        }

        const visitorNamesSummary = cleanMembers.map((m) => m.full_name).join(" & ");
        await insertStudentNotificationSafe(conn, {
            studentId,
            title: "Visitor Request Submitted",
            message: `Visitor request ${requestCode} for ${visitorNamesSummary} on ${formatIstDateDisplay(visitDate)} (${formatIstTimeDisplay(entryHms)} – ${formatIstTimeDisplay(exitHms)}) has been submitted and is awaiting Rector approval.`
        });

        await conn.commit();

        const [reqRows] = await db.query(
            `SELECT vr.*,
                    ${VISITOR_DATE_SQL("vr.visit_date", "visit_date")},
                    ${VISITOR_TIME_SQL("vr.scheduled_entry_time", "scheduled_entry_time")},
                    ${VISITOR_TIME_SQL("vr.scheduled_exit_time", "scheduled_exit_time")},
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                    ${VISITOR_UTC_SQL("vr.created_at", "created_at")},
                    s.name AS student_name, s.email AS student_email, s.mobile AS student_mobile, s.photo AS student_photo
             FROM visitor_requests vr
             INNER JOIN students s ON vr.student_id = s.id
             WHERE vr.id = ?
             LIMIT 1`,
            [requestId]
        );

        const membersMap = await getMembersForRequests(db, [requestId]);
        const formatted = formatRequestSummary(reqRows[0], membersMap.get(requestId) || []);

        return res.status(201).json({
            success: true,
            message: `Visitor request ${requestCode} submitted successfully.`,
            request: formatted
        });
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error("Create Student Visitor Request Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to submit visitor request."
        });
    } finally {
        conn.release();
    }
};

// ======================================================
// LIST STUDENT VISITOR REQUESTS
// GET /api/student/visitors
// ======================================================
const getStudentVisitors = async (req, res) => {
    try {
        const studentId = req.student.id;
        await syncActiveRequestsForStudent(db, studentId);

        const [rows] = await db.query(
            `SELECT vr.id,
                    vr.request_code,
                    vr.student_id,
                    vr.hostel_name,
                    vr.room_no,
                    vr.block,
                    vr.total_visitors,
                    ${VISITOR_DATE_SQL("vr.visit_date", "visit_date")},
                    ${VISITOR_TIME_SQL("vr.scheduled_entry_time", "scheduled_entry_time")},
                    ${VISITOR_TIME_SQL("vr.scheduled_exit_time", "scheduled_exit_time")},
                    vr.purpose,
                    vr.rector_status,
                    vr.visit_status,
                    vr.approved_by_rector_id,
                    ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                    vr.rejected_by_rector_id,
                    ${VISITOR_UTC_SQL("vr.rejected_at", "rejected_at")},
                    vr.rejection_reason,
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                    ${VISITOR_UTC_SQL("vr.created_at", "created_at")},
                    s.name AS student_name,
                    s.email AS student_email,
                    s.mobile AS student_mobile,
                    s.photo AS student_photo,
                    rec.name AS approved_by_rector_name,
                    rec.phone AS approved_by_rector_phone,
                    rej.name AS rejected_by_rector_name
             FROM visitor_requests vr
             INNER JOIN students s ON vr.student_id = s.id
             LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
             LEFT JOIN rectors rej ON vr.rejected_by_rector_id = rej.id
             WHERE vr.student_id = ?
             ORDER BY vr.created_at DESC, vr.id DESC`,
            [studentId]
        );

        const ids = rows.map((r) => Number(r.id));
        const membersMap = await getMembersForRequests(db, ids);
        const now = new Date();

        const requests = rows.map((row) =>
            formatRequestSummary(row, membersMap.get(Number(row.id)) || [], now)
        );

        return res.status(200).json({
            success: true,
            requests
        });
    } catch (error) {
        console.error("Get Student Visitors Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch visitor requests."
        });
    }
};

// ======================================================
// VIEW SINGLE STUDENT VISITOR REQUEST
// GET /api/student/visitors/:id
// ======================================================
const getStudentVisitorById = async (req, res) => {
    try {
        const requestId = Number(req.params.id);
        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid visitor request ID."
            });
        }

        const [rows] = await db.query(
            `SELECT vr.*,
                    ${VISITOR_DATE_SQL("vr.visit_date", "visit_date")},
                    ${VISITOR_TIME_SQL("vr.scheduled_entry_time", "scheduled_entry_time")},
                    ${VISITOR_TIME_SQL("vr.scheduled_exit_time", "scheduled_exit_time")},
                    ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                    ${VISITOR_UTC_SQL("vr.rejected_at", "rejected_at")},
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                    ${VISITOR_UTC_SQL("vr.created_at", "created_at")},
                    s.name AS student_name,
                    s.email AS student_email,
                    s.mobile AS student_mobile,
                    s.photo AS student_photo,
                    rec.name AS approved_by_rector_name,
                    rec.phone AS approved_by_rector_phone,
                    rej.name AS rejected_by_rector_name
             FROM visitor_requests vr
             INNER JOIN students s ON vr.student_id = s.id
             LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
             LEFT JOIN rectors rej ON vr.rejected_by_rector_id = rej.id
             WHERE vr.id = ?
             LIMIT 1`,
            [requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        if (Number(rows[0].student_id) !== Number(req.student.id)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own visitor requests."
            });
        }

        await syncVisitorRequestStateInExecutor(db, requestId);

        const membersMap = await getMembersForRequests(db, [requestId]);
        const members = membersMap.get(requestId) || [];
        const now = new Date();

        const summary = formatRequestSummary(rows[0], members, now);
        summary.visitors = members.map((m) =>
            formatMemberForResponse(m, rows[0], { includeQrPayload: true, now })
        );

        return res.status(200).json({
            success: true,
            request: summary
        });
    } catch (error) {
        console.error("Get Student Visitor Detail Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load visitor request details."
        });
    }
};

// ======================================================
// DOWNLOAD QR PNG FOR A SINGLE VISITOR MEMBER
// GET /api/student/visitors/:id/members/:memberId/qr.png
// ======================================================
const downloadStudentVisitorMemberQrPng = async (req, res) => {
    try {
        const requestId = Number(req.params.id);
        const memberId = Number(req.params.memberId);
        if (!Number.isInteger(requestId) || requestId <= 0 || !Number.isInteger(memberId) || memberId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid request or member ID."
            });
        }

        const [rows] = await db.query(
            `SELECT vm.id, vm.pass_code, vm.qr_token_encrypted, vm.visit_status,
                    vr.student_id, vr.rector_status
             FROM visitor_members vm
             INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
             WHERE vm.id = ? AND vr.id = ?
             LIMIT 1`,
            [memberId, requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Visitor pass not found."
            });
        }

        const record = rows[0];
        if (Number(record.student_id) !== Number(req.student.id)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        if (record.rector_status !== "Approved") {
            return res.status(400).json({
                success: false,
                message: "QR pass is available only after Rector approval."
            });
        }

        const payload = buildQrPayloadForMember(record);
        if (!payload) {
            return res.status(404).json({
                success: false,
                message: "QR token is unavailable for this visitor."
            });
        }

        const png = generateQrPngBuffer(payload, { scale: 9, margin: 4 });
        const safeFilename = `${(record.pass_code || `VP-${requestId}`).replace(/[^A-Za-z0-9_-]/g, "")}-qr.png`;
        res.setHeader("Content-Type", "image/png");
        res.setHeader("Content-Disposition", `attachment; filename="${safeFilename}"`);
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).send(png);
    } catch (error) {
        console.error("Download Visitor QR PNG Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to generate QR pass image."
        });
    }
};

// ======================================================
// DOWNLOAD PRINTABLE VISITOR PASS HTML
// GET /api/student/visitors/:id/pass
// ======================================================
const downloadStudentVisitorPass = async (req, res) => {
    try {
        const requestId = Number(req.params.id);
        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid visitor request ID."
            });
        }

        const [rows] = await db.query(
            `SELECT vr.*,
                    ${VISITOR_DATE_SQL("vr.visit_date", "visit_date")},
                    ${VISITOR_TIME_SQL("vr.scheduled_entry_time", "scheduled_entry_time")},
                    ${VISITOR_TIME_SQL("vr.scheduled_exit_time", "scheduled_exit_time")},
                    ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                    s.name AS student_name, s.email AS student_email, s.mobile AS student_mobile,
                    rec.name AS approved_by_rector_name, rec.phone AS approved_by_rector_phone
             FROM visitor_requests vr
             INNER JOIN students s ON vr.student_id = s.id
             LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
             WHERE vr.id = ?
             LIMIT 1`,
            [requestId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        const request = rows[0];
        if (Number(request.student_id) !== Number(req.student.id)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        if (request.rector_status !== "Approved") {
            return res.status(400).json({
                success: false,
                message: "Downloadable pass is available only after Rector approval."
            });
        }

        const membersMap = await getMembersForRequests(db, [requestId]);
        const members = membersMap.get(requestId) || [];

        const esc = (v) =>
            String(v || "")
                .replace(/&/g, "&amp;")
                .replace(/</g, "&lt;")
                .replace(/>/g, "&gt;")
                .replace(/"/g, "&quot;");

        const [photoRows] = await db.query(
            `SELECT visitor_member_id, mime_type, image_data
             FROM visitor_member_photos
             WHERE visitor_member_id IN (${members.map(() => "?").join(", ")})`,
            members.map((m) => m.id)
        );
        const photoMap = new Map(
            photoRows.map((p) => [
                Number(p.visitor_member_id),
                `data:${p.mime_type};base64,${Buffer.from(p.image_data).toString("base64")}`
            ])
        );

        const cardsHtml = members
            .map((m) => {
                const payload = buildQrPayloadForMember(m);
                const qrSvg = payload ? generateQrSvgString(payload, { size: 170, margin: 3 }) : "";
                const photoSrc = photoMap.get(Number(m.id)) || "";
                return `
                <div class="pass-card">
                  <div class="card-top">
                    <div>
                      <div class="eyebrow">INDIVIDUAL VISITOR PASS</div>
                      <h3>${esc(m.full_name)}</h3>
                      <div class="meta">${esc(m.relationship)} · ${esc(m.phone)}</div>
                      <div class="code-badge">${esc(m.pass_code)}</div>
                    </div>
                    ${photoSrc ? `<img class="avatar" src="${photoSrc}" alt="${esc(m.full_name)}" />` : ""}
                  </div>
                  <div class="qr-box">${qrSvg}</div>
                </div>`;
            })
            .join("");

        const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Hostel Visitor Pass - ${esc(request.request_code)}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; background: #f1f5f9; color: #0f172a; margin: 0; padding: 24px; }
  .sheet { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #cbd5e1; border-radius: 16px; overflow: hidden; }
  .banner { background: linear-gradient(135deg, #0f172a, #0f766e); color: #fff; padding: 22px 26px; display: flex; justify-content: space-between; align-items: center; }
  .banner h1 { margin: 4px 0 0; font-size: 22px; }
  .banner small { color: #99f6e4; letter-spacing: 1px; font-weight: 700; text-transform: uppercase; }
  .details { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; padding: 20px 26px; background: #f8fafc; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  .details span { display: block; color: #64748b; font-size: 11px; text-transform: uppercase; }
  .details strong { font-size: 14px; color: #0f172a; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 18px; padding: 22px 26px; }
  .pass-card { border: 1px solid #cbd5e1; border-radius: 14px; padding: 16px; background: #ffffff; }
  .card-top { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin-bottom: 14px; }
  .eyebrow { font-size: 10px; font-weight: 700; letter-spacing: 1px; color: #0f766e; }
  .card-top h3 { margin: 4px 0; font-size: 17px; }
  .meta { font-size: 12px; color: #475569; }
  .code-badge { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 999px; background: #ecfdf5; border: 1px solid #99f6e4; color: #0f766e; font-weight: 700; font-size: 12px; }
  .avatar { width: 64px; height: 64px; border-radius: 10px; object-fit: cover; border: 1px solid #cbd5e1; }
  .qr-box { text-align: center; padding: 12px; background: #f8fafc; border-radius: 10px; border: 1px dashed #cbd5e1; }
  .foot { padding: 14px 26px; background: #fffbeb; border-top: 1px solid #fde68a; font-size: 12px; color: #92400e; }
  @media print { body { background: #fff; padding: 0; } .sheet { border: none; } }
</style>
</head>
<body>
  <div class="sheet">
    <div class="banner">
      <div>
        <small>HOSTEL VISITOR PASS</small>
        <h1>${esc(request.hostel_name)} — ${esc(request.request_code)}</h1>
      </div>
      <div><strong>APPROVED</strong></div>
    </div>
    <div class="details">
      <div><span>Student Name</span><strong>${esc(request.student_name)}</strong></div>
      <div><span>Room &amp; Block</span><strong>${esc(request.room_no || "N/A")}${request.block ? ` (${esc(request.block)})` : ""}</strong></div>
      <div><span>Approved By</span><strong>${esc(request.approved_by_rector_name || "Hostel Rector")}</strong></div>
      <div><span>Visit Date</span><strong>${esc(formatIstDateDisplay(request.visit_date))}</strong></div>
      <div><span>Scheduled Window</span><strong>${esc(formatIstTimeDisplay(request.scheduled_entry_time))} – ${esc(formatIstTimeDisplay(request.scheduled_exit_time))} IST</strong></div>
      <div><span>Purpose</span><strong>${esc(request.purpose)}</strong></div>
    </div>
    <div class="grid">${cardsHtml}</div>
    <div class="foot">Carry an original photo ID. Present each individual QR code to hostel security at entry and exit.</div>
  </div>
</body>
</html>`;

        const safeCode = (request.request_code || `VP-${requestId}`).replace(/[^A-Za-z0-9_-]/g, "");
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="${safeCode}-visitor-pass.html"`);
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).send(html);
    } catch (error) {
        console.error("Download Visitor Pass Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to generate downloadable visitor pass."
        });
    }
};

module.exports = {
    getStudentVisitorEligibility,
    createStudentVisitorRequest,
    getStudentVisitors,
    getStudentVisitorById,
    downloadStudentVisitorMemberQrPng,
    downloadStudentVisitorPass
};
