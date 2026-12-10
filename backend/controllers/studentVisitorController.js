const db = require("../config/database");
const { saveVisitorMemberPhoto } = require("../services/visitorPhotoStorageService");
const {
    ACTIVE_REQUEST_STATUSES,
    VISITOR_UTC_SQL,
    VISITOR_DATE_SQL,
    VISITOR_TIME_SQL,
    MAX_VISITOR_EXIT_TIME,
    MAX_VISITOR_EXIT_LABEL,
    getVisitingHoursConfig,
    validateVisitorScheduleWindow,
    toMysqlUtcDatetime,
    formatIstDateDisplay,
    formatIstTimeDisplay,
    sanitizeText,
    isValidEmail,
    normalizePhone,
    isValidPhone,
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
                max_exit_time: MAX_VISITOR_EXIT_TIME,
                max_exit_display: MAX_VISITOR_EXIT_LABEL,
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

        const entryDateInput = req.body?.entry_date || req.body?.visit_date || "";
        const exitDateInput = req.body?.exit_date;
        const entryTimeRaw = req.body?.scheduled_entry_time || "";
        const exitTimeRaw = req.body?.scheduled_exit_time || "";

        const scheduleCheck = validateVisitorScheduleWindow({
            entryDate: entryDateInput,
            exitDate: exitDateInput,
            entryTime: entryTimeRaw,
            exitTime: exitTimeRaw,
            now: new Date(),
            checkNotPastToday: true
        });

        if (!scheduleCheck.valid) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: scheduleCheck.message
            });
        }

        const { visitDate, entryHms, exitHms, exitUtc } = scheduleCheck;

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
        // Student portal never receives QR tokens, images, or reusable QR credentials
        summary.visitors = members.map((m) =>
            formatMemberForResponse(m, rows[0], { includeQrPayload: false, now })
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

module.exports = {
    getStudentVisitorEligibility,
    createStudentVisitorRequest,
    getStudentVisitors,
    getStudentVisitorById
};
