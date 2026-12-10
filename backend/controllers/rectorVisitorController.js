const db = require("../config/database");
const { sendIndividualVisitorApprovalEmail } = require("../services/visitorEmailService");
const {
    VISITOR_UTC_SQL,
    VISITOR_DATE_SQL,
    VISITOR_TIME_SQL,
    MAX_VISITOR_EXIT_TIME_HMS,
    MAX_VISITOR_EXIT_LABEL,
    normalizeHostelKey,
    normalizeTimeHms,
    istDateTimeToUtcDate,
    formatIstDateDisplay,
    formatIstTimeDisplay,
    sanitizeText,
    generateQrTokenBundle,
    getScheduledExitUtcDate,
    toMysqlUtcDatetime,
    syncVisitorRequestStateInExecutor,
    formatRequestSummary,
    insertStudentNotificationSafe
} = require("../utils/visitorHelpers");

const isRectorAllowedForRequest = (rector, requestRow) => {
    if (!rector?.hostel || !requestRow?.hostel_name) return true;
    return normalizeHostelKey(rector.hostel) === normalizeHostelKey(requestRow.hostel_name);
};

const fetchMembersMapForRector = async (executor, requestIds) => {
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

const loadFullRequestForRector = async (executor, requestId) => {
    const [rows] = await executor.query(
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
                s.hostel AS student_hostel,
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
    return rows[0] || null;
};

// ======================================================
// LIST ALL VISITOR REQUESTS FOR RECTOR
// GET /api/rector/visitors
// ======================================================
const getRectorVisitors = async (req, res) => {
    try {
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
             ORDER BY vr.created_at DESC, vr.id DESC`
        );

        const scopedRows = rows.filter((r) => isRectorAllowedForRequest(req.rector, r));
        const now = new Date();

        // Reconcile any expired passes safely
        for (const r of scopedRows) {
            if (r.rector_status === "Approved" && r.visit_status !== "Completed" && r.visit_status !== "Expired") {
                const synced = await syncVisitorRequestStateInExecutor(db, r.id, now);
                if (synced) r.visit_status = synced.requestStatus;
            }
        }

        const ids = scopedRows.map((r) => Number(r.id));
        const membersMap = await fetchMembersMapForRector(db, ids);

        const requests = scopedRows.map((row) =>
            formatRequestSummary(row, membersMap.get(Number(row.id)) || [], now)
        );

        return res.status(200).json({
            success: true,
            requests
        });
    } catch (error) {
        console.error("Get Rector Visitors Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load visitor requests."
        });
    }
};

// ======================================================
// VIEW SINGLE VISITOR REQUEST FOR RECTOR
// GET /api/rector/visitors/:id
// ======================================================
const getRectorVisitorById = async (req, res) => {
    try {
        const requestId = Number(req.params.id);
        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid visitor request ID."
            });
        }

        const row = await loadFullRequestForRector(db, requestId);
        if (!row) {
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        if (!isRectorAllowedForRequest(req.rector, row)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. This request belongs to another hostel."
            });
        }

        await syncVisitorRequestStateInExecutor(db, requestId);

        const membersMap = await fetchMembersMapForRector(db, [requestId]);
        const members = membersMap.get(requestId) || [];
        const summary = formatRequestSummary(row, members, new Date());

        const [logs] = await db.query(
            `SELECT l.id,
                    l.pass_code,
                    l.scan_action,
                    l.verification_status,
                    l.is_late_exit,
                    l.late_exit_minutes,
                    l.remarks,
                    ${VISITOR_UTC_SQL("l.scanned_at", "scanned_at")},
                    s.name AS security_name
             FROM visitor_scan_logs l
             LEFT JOIN security s ON l.security_id = s.id
             WHERE l.visitor_request_id = ?
             ORDER BY l.scanned_at DESC, l.id DESC
             LIMIT 30`,
            [requestId]
        );

        summary.scan_logs = logs;

        return res.status(200).json({
            success: true,
            request: summary
        });
    } catch (error) {
        console.error("Get Rector Visitor Detail Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch visitor request details."
        });
    }
};

const dispatchVisitorEmails = async ({ request, members, student, filterFn = null }) => {
    const targets = typeof filterFn === "function" ? members.filter(filterFn) : members;
    const results = [];

    for (const member of targets) {
        try {
            await sendIndividualVisitorApprovalEmail({ request, member, student });
            await db.query(
                `UPDATE visitor_members
                 SET email_status = 'Sent',
                     email_attempts = email_attempts + 1,
                     email_sent_at = UTC_TIMESTAMP(),
                     email_error = NULL
                 WHERE id = ?`,
                [member.id]
            );
            results.push({ memberId: Number(member.id), pass_code: member.pass_code, status: "Sent" });
        } catch (err) {
            const errMsg = String(err?.message || "Email delivery failed").slice(0, 480);
            await db.query(
                `UPDATE visitor_members
                 SET email_status = 'Failed',
                     email_attempts = email_attempts + 1,
                     email_error = ?
                 WHERE id = ?`,
                [errMsg, member.id]
            );
            results.push({
                memberId: Number(member.id),
                pass_code: member.pass_code,
                status: "Failed",
                error: errMsg
            });
        }
    }

    return {
        total: results.length,
        sent: results.filter((r) => r.status === "Sent").length,
        failed: results.filter((r) => r.status === "Failed").length,
        details: results
    };
};

// ======================================================
// APPROVE VISITOR REQUEST (GENERATE UNIQUE QR PASSES + SEND EMAILS)
// POST /api/rector/visitors/:id/approve
// ======================================================
const approveRectorVisitorRequest = async (req, res) => {
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid visitor request ID."
        });
    }

    const conn = await db.getConnection();
    let committedRequest = null;
    let committedMembers = [];
    let committedStudent = null;

    try {
        await conn.beginTransaction();

        const [reqRows] = await conn.query(
            `SELECT vr.*,
                    ${VISITOR_DATE_SQL("vr.visit_date", "visit_date")},
                    ${VISITOR_TIME_SQL("vr.scheduled_entry_time", "scheduled_entry_time")},
                    ${VISITOR_TIME_SQL("vr.scheduled_exit_time", "scheduled_exit_time")},
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")}
             FROM visitor_requests vr
             WHERE vr.id = ?
             FOR UPDATE`,
            [requestId]
        );

        if (reqRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        const requestRow = reqRows[0];
        if (!isRectorAllowedForRequest(req.rector, requestRow)) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Access denied. This request belongs to another hostel."
            });
        }

        if (requestRow.rector_status === "Approved") {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: "Visitor request has already been approved."
            });
        }

        if (requestRow.rector_status === "Rejected") {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Rejected visitor request cannot be approved."
            });
        }

        const entryHms = normalizeTimeHms(requestRow.scheduled_entry_time);
        const exitHms = normalizeTimeHms(requestRow.scheduled_exit_time);
        if (!entryHms || !exitHms || exitHms > MAX_VISITOR_EXIT_TIME_HMS) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Cannot approve request: Visitor exit time cannot be later than ${MAX_VISITOR_EXIT_LABEL}.`
            });
        }

        if (exitHms <= entryHms) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Cannot approve request: Scheduled exit time must be after scheduled entry time."
            });
        }

        const now = new Date();
        // Keep exact student-selected scheduled exit date/time (do not inflate earlier exit times to 11:30 PM)
        const scheduledExitUtc = istDateTimeToUtcDate(requestRow.visit_date, exitHms) || getScheduledExitUtcDate(requestRow);
        if (scheduledExitUtc && now.getTime() > scheduledExitUtc.getTime()) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "This visit's scheduled exit time has already passed and cannot be approved."
            });
        }

        const [memberRows] = await conn.query(
            `SELECT *
             FROM visitor_members
             WHERE visitor_request_id = ?
             ORDER BY visitor_number ASC
             FOR UPDATE`,
            [requestId]
        );

        if (memberRows.length === 0) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "No visitor member records found for this request."
            });
        }

        const qrValidUntilSql = scheduledExitUtc ? toMysqlUtcDatetime(scheduledExitUtc) : null;

        await conn.query(
            `UPDATE visitor_requests
             SET rector_status = 'Approved',
                 visit_status = 'Awaiting Entry',
                 approved_by_rector_id = ?,
                 approved_at = UTC_TIMESTAMP(),
                 qr_valid_until = ?
             WHERE id = ?`,
            [req.rector.id, qrValidUntilSql, requestId]
        );

        for (const member of memberRows) {
            const passCode = `${requestRow.request_code}-${String(member.visitor_number).padStart(2, "0")}`;
            const bundle = generateQrTokenBundle(passCode);

            await conn.query(
                `UPDATE visitor_members
                 SET pass_code = ?,
                     qr_token_hash = ?,
                     qr_token_encrypted = ?,
                     visit_status = 'Awaiting Entry',
                     email_status = 'Pending',
                     email_error = NULL
                 WHERE id = ?`,
                [passCode, bundle.tokenHash, bundle.tokenEncrypted, member.id]
            );
        }

        await insertStudentNotificationSafe(conn, {
            studentId: requestRow.student_id,
            title: "Visitor Request Approved",
            message: `Your visitor request ${requestRow.request_code} for ${formatIstDateDisplay(requestRow.visit_date)} (${formatIstTimeDisplay(requestRow.scheduled_entry_time)} – ${formatIstTimeDisplay(requestRow.scheduled_exit_time)}) has been approved by Rector ${req.rector.name}. Individual QR passes have been generated.`
        });

        await conn.commit();

        const refreshed = await loadFullRequestForRector(db, requestId);
        const membersMap = await fetchMembersMapForRector(db, [requestId]);
        committedRequest = refreshed;
        committedMembers = membersMap.get(requestId) || [];
        committedStudent = {
            id: refreshed.student_id,
            name: refreshed.student_name,
            email: refreshed.student_email,
            hostel: refreshed.hostel_name
        };
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error("Approve Visitor Request Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to approve visitor request."
        });
    } finally {
        conn.release();
    }

    // Dispatch individual QR pass emails asynchronously/sequentially AFTER transaction commit
    const emailSummary = await dispatchVisitorEmails({
        request: committedRequest,
        members: committedMembers,
        student: committedStudent
    });

    const finalMembersMap = await fetchMembersMapForRector(db, [requestId]);
    const finalRequest = formatRequestSummary(
        committedRequest,
        finalMembersMap.get(requestId) || [],
        new Date()
    );

    const statusMsg =
        emailSummary.failed > 0
            ? `Visitor request ${finalRequest.request_code} approved (${emailSummary.sent}/${emailSummary.total} email(s) sent; retry failed emails from details).`
            : `Visitor request ${finalRequest.request_code} approved and individual QR passes emailed.`;

    return res.status(200).json({
        success: true,
        message: statusMsg,
        request: finalRequest,
        emailSummary
    });
};

// ======================================================
// REJECT VISITOR REQUEST WITH MANDATORY REASON
// POST /api/rector/visitors/:id/reject
// ======================================================
const rejectRectorVisitorRequest = async (req, res) => {
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId) || requestId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid visitor request ID."
        });
    }

    const reason = sanitizeText(req.body?.rejection_reason || req.body?.reason, 500);
    if (reason.length < 5) {
        return res.status(400).json({
            success: false,
            message: "Please provide a clear rejection reason (at least 5 characters)."
        });
    }

    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();

        const [reqRows] = await conn.query(
            `SELECT id, request_code, student_id, hostel_name, rector_status
             FROM visitor_requests
             WHERE id = ?
             FOR UPDATE`,
            [requestId]
        );

        if (reqRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        const requestRow = reqRows[0];
        if (!isRectorAllowedForRequest(req.rector, requestRow)) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Access denied. This request belongs to another hostel."
            });
        }

        if (requestRow.rector_status === "Approved") {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Approved visitor request cannot be rejected."
            });
        }

        if (requestRow.rector_status === "Rejected") {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: "Visitor request has already been rejected."
            });
        }

        await conn.query(
            `UPDATE visitor_requests
             SET rector_status = 'Rejected',
                 visit_status = 'Rejected',
                 rejected_by_rector_id = ?,
                 rejected_at = UTC_TIMESTAMP(),
                 rejection_reason = ?
             WHERE id = ?`,
            [req.rector.id, reason, requestId]
        );

        await conn.query(
            `UPDATE visitor_members
             SET visit_status = 'Rejected'
             WHERE visitor_request_id = ?`,
            [requestId]
        );

        await insertStudentNotificationSafe(conn, {
            studentId: requestRow.student_id,
            title: "Visitor Request Rejected",
            message: `Your visitor request ${requestRow.request_code} was rejected by Rector ${req.rector.name}. Reason: ${reason}`
        });

        await conn.commit();

        const refreshed = await loadFullRequestForRector(db, requestId);
        const membersMap = await fetchMembersMapForRector(db, [requestId]);

        return res.status(200).json({
            success: true,
            message: `Visitor request ${requestRow.request_code} rejected.`,
            request: formatRequestSummary(refreshed, membersMap.get(requestId) || [], new Date())
        });
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error("Reject Visitor Request Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to reject visitor request."
        });
    } finally {
        conn.release();
    }
};

// ======================================================
// RESEND FAILED / SELECTED VISITOR APPROVAL EMAILS
// POST /api/rector/visitors/:id/resend-emails
// ======================================================
const resendRectorVisitorEmails = async (req, res) => {
    try {
        const requestId = Number(req.params.id);
        if (!Number.isInteger(requestId) || requestId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid visitor request ID."
            });
        }

        const requestRow = await loadFullRequestForRector(db, requestId);
        if (!requestRow) {
            return res.status(404).json({
                success: false,
                message: "Visitor request not found."
            });
        }

        if (!isRectorAllowedForRequest(req.rector, requestRow)) {
            return res.status(403).json({
                success: false,
                message: "Access denied."
            });
        }

        if (requestRow.rector_status !== "Approved") {
            return res.status(400).json({
                success: false,
                message: "Emails can only be sent for approved visitor requests."
            });
        }

        const membersMap = await fetchMembersMapForRector(db, [requestId]);
        const members = membersMap.get(requestId) || [];
        const targetMemberId = req.body?.member_id ? Number(req.body.member_id) : null;

        const filterFn = targetMemberId
            ? (m) => Number(m.id) === targetMemberId
            : (m) => m.email_status !== "Sent";

        const targets = members.filter(filterFn);
        if (targets.length === 0) {
            return res.status(400).json({
                success: false,
                message: targetMemberId
                    ? "Selected visitor member not found."
                    : "All visitor emails have already been sent."
            });
        }

        const emailSummary = await dispatchVisitorEmails({
            request: requestRow,
            members: targets,
            student: {
                id: requestRow.student_id,
                name: requestRow.student_name,
                email: requestRow.student_email,
                hostel: requestRow.hostel_name
            }
        });

        const updatedMembersMap = await fetchMembersMapForRector(db, [requestId]);

        return res.status(200).json({
            success: true,
            message: `Email retry finished (${emailSummary.sent} sent, ${emailSummary.failed} failed).`,
            emailSummary,
            request: formatRequestSummary(requestRow, updatedMembersMap.get(requestId) || [], new Date())
        });
    } catch (error) {
        console.error("Resend Visitor Emails Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to resend visitor emails."
        });
    }
};

module.exports = {
    getRectorVisitors,
    getRectorVisitorById,
    approveRectorVisitorRequest,
    rejectRectorVisitorRequest,
    resendRectorVisitorEmails
};
