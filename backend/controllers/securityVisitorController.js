const db = require("../config/database");
const {
    VISITOR_UTC_SQL,
    VISITOR_DATE_SQL,
    VISITOR_TIME_SQL,
    MAX_VISITOR_EXIT_TIME_HMS,
    MAX_VISITOR_EXIT_LABEL,
    normalizeHostelKey,
    getIndiaNowParts,
    getScheduledEntryUtcDate,
    getMaxCeilingUtcDate,
    formatIstDateDisplay,
    formatIstDateTimeDisplay,
    computeMinuteDiff,
    formatLateDurationText,
    extractTokenFromScanInput,
    getScheduledExitUtcDate,
    computeEffectiveMemberStatus,
    syncVisitorRequestStateInExecutor,
    formatMemberForResponse,
    formatRequestSummary,
    insertStudentNotificationSafe
} = require("../utils/visitorHelpers");

const recordVisitorScanLog = async (
    executor,
    {
        visitorRequestId = null,
        visitorMemberId = null,
        passCode = null,
        securityId = null,
        scanAction,
        verificationStatus,
        isLateExit = false,
        lateExitMinutes = null,
        ipAddress = null,
        remarks = null
    }
) => {
    try {
        await executor.query(
            `INSERT INTO visitor_scan_logs (
                visitor_request_id,
                visitor_member_id,
                pass_code,
                security_id,
                scan_action,
                verification_status,
                is_late_exit,
                late_exit_minutes,
                ip_address,
                remarks,
                scanned_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
            [
                visitorRequestId,
                visitorMemberId,
                passCode,
                securityId,
                scanAction,
                String(verificationStatus || scanAction).slice(0, 60),
                isLateExit ? 1 : 0,
                lateExitMinutes,
                ipAddress ? String(ipAddress).slice(0, 64) : null,
                remarks ? String(remarks).slice(0, 255) : null
            ]
        );
    } catch (err) {
        console.warn("Visitor Scan Log Write Warning:", err.message);
    }
};

const fetchMemberWithRequestByTokenHash = async (executor, tokenHash, { forUpdate = false } = {}) => {
    const lockClause = forUpdate ? "FOR UPDATE" : "";
    const [rows] = await executor.query(
        `SELECT vm.id AS member_id,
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
                vm.visit_status AS member_visit_status,
                ${VISITOR_UTC_SQL("vm.actual_entry_time", "actual_entry_time")},
                vm.entry_verified_by,
                ${VISITOR_UTC_SQL("vm.actual_exit_time", "actual_exit_time")},
                vm.exit_verified_by,
                vm.late_exit_minutes,
                vr.id AS request_id,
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
                vr.visit_status AS request_visit_status,
                ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                s.name AS student_name,
                s.email AS student_email,
                s.mobile AS student_mobile,
                s.photo AS student_photo,
                rec.name AS approved_by_rector_name
         FROM visitor_members vm
         INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
         INNER JOIN students s ON vr.student_id = s.id
         LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
         WHERE vm.qr_token_hash = ?
         LIMIT 1
         ${lockClause}`,
        [tokenHash]
    );
    return rows[0] || null;
};

const isSecurityAuthorizedForHostel = (security, requestHostelName) => {
    const secHostel = normalizeHostelKey(security?.hostel_name);
    const reqHostel = normalizeHostelKey(requestHostelName);
    if (!secHostel || !reqHostel) return true;
    return secHostel === reqHostel;
};

const buildSecurityVisitorPayload = (row, now = new Date()) => {
    const requestShape = {
        id: row.request_id,
        request_code: row.request_code,
        student_id: row.student_id,
        hostel_name: row.hostel_name,
        room_no: row.room_no,
        block: row.block,
        total_visitors: row.total_visitors,
        visit_date: row.visit_date,
        scheduled_entry_time: row.scheduled_entry_time,
        scheduled_exit_time: row.scheduled_exit_time,
        purpose: row.purpose,
        rector_status: row.rector_status,
        visit_status: row.request_visit_status,
        qr_valid_until: row.qr_valid_until,
        approved_at: row.approved_at,
        student_name: row.student_name,
        student_email: row.student_email,
        student_mobile: row.student_mobile,
        student_photo: row.student_photo,
        approved_by_rector_name: row.approved_by_rector_name
    };

    const memberShape = {
        id: row.member_id,
        visitor_number: row.visitor_number,
        pass_code: row.pass_code,
        full_name: row.full_name,
        relationship: row.relationship,
        phone: row.phone,
        email: row.email,
        photo_mime: row.photo_mime,
        photo_size: row.photo_size,
        photo_storage: row.photo_storage,
        photo_external_url: row.photo_external_url,
        visit_status: row.member_visit_status,
        actual_entry_time: row.actual_entry_time,
        entry_verified_by: row.entry_verified_by,
        actual_exit_time: row.actual_exit_time,
        exit_verified_by: row.exit_verified_by,
        late_exit_minutes: row.late_exit_minutes
    };

    const formattedMember = formatMemberForResponse(memberShape, requestShape, {
        includeQrPayload: false,
        now
    });

    const formattedRequest = formatRequestSummary(requestShape, [], now);

    return {
        ...formattedMember,
        visitor_request_id: Number(row.request_id),
        request_code: row.request_code,
        total_visitors: Number(row.total_visitors),
        student_id: Number(row.student_id),
        student_name: row.student_name,
        student_mobile: row.student_mobile,
        hostel_name: row.hostel_name,
        room_no: row.room_no,
        block: row.block,
        visit_date: formattedRequest.visit_date,
        visit_date_display: formattedRequest.visit_date_display,
        scheduled_entry_time: formattedRequest.scheduled_entry_time,
        scheduled_entry_display: formattedRequest.scheduled_entry_display,
        scheduled_exit_time: formattedRequest.scheduled_exit_time,
        scheduled_exit_display: formattedRequest.scheduled_exit_display,
        purpose: row.purpose,
        rector_status: row.rector_status,
        approved_by_rector_name: row.approved_by_rector_name
    };
};

// ======================================================
// VERIFY SCANNED VISITOR QR PASS
// POST /api/security/visitors/verify
// ======================================================
const verifyVisitorQr = async (req, res) => {
    try {
        const rawInput = String(req.body?.qr_value || req.body?.qr_code || req.body?.token || "").trim();
        const extracted = extractTokenFromScanInput(rawInput);

        if (!extracted.valid || !extracted.tokenHash) {
            await recordVisitorScanLog(db, {
                securityId: req.security.id,
                scanAction: "INVALID",
                verificationStatus: "Malformed Token",
                ipAddress: req.ip,
                remarks: "Unrecognized QR format scanned."
            });
            return res.status(400).json({
                success: false,
                allowed: false,
                scanState: "INVALID_QR",
                message: "Invalid Visitor QR Pass format."
            });
        }

        const row = await fetchMemberWithRequestByTokenHash(db, extracted.tokenHash);
        if (!row) {
            await recordVisitorScanLog(db, {
                securityId: req.security.id,
                passCode: extracted.passCodeHint,
                scanAction: "INVALID",
                verificationStatus: "Unknown Token",
                ipAddress: req.ip,
                remarks: "No visitor pass matched scanned token hash."
            });
            return res.status(404).json({
                success: false,
                allowed: false,
                scanState: "INVALID_QR",
                message: "Invalid Visitor QR Pass. Pass record does not exist."
            });
        }

        if (extracted.passCodeHint && extracted.passCodeHint !== row.pass_code) {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Pass Code Mismatch",
                ipAddress: req.ip
            });
            return res.status(403).json({
                success: false,
                allowed: false,
                scanState: "INVALID_QR",
                message: "Visitor QR pass code mismatch."
            });
        }

        if (!isSecurityAuthorizedForHostel(req.security, row.hostel_name)) {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Wrong Hostel",
                ipAddress: req.ip
            });
            return res.status(403).json({
                success: false,
                allowed: false,
                scanState: "WRONG_HOSTEL",
                message: `Access denied. This pass belongs to ${row.hostel_name}.`
            });
        }

        const now = new Date();
        const visitorPayload = buildSecurityVisitorPayload(row, now);
        const entryUtc = getScheduledEntryUtcDate(row);
        const exitUtc = getScheduledExitUtcDate(row);
        const maxTodayUtc = getMaxCeilingUtcDate(row.visit_date);
        const indiaNow = getIndiaNowParts(now);

        if (row.rector_status === "Rejected") {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Rejected",
                ipAddress: req.ip
            });
            return res.status(403).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "REJECTED",
                message: "Visitor request was rejected by the Rector.",
                visitor: visitorPayload
            });
        }

        if (row.rector_status !== "Approved") {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Not Approved",
                ipAddress: req.ip
            });
            return res.status(403).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "NOT_APPROVED",
                message: "Visitor pass is awaiting Rector approval.",
                visitor: visitorPayload
            });
        }

        // Case 1: Already Exited (visit finished)
        if (row.actual_exit_time) {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Already Completed",
                ipAddress: req.ip
            });
            return res.status(409).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "COMPLETED",
                message: `Pass already used for both entry and exit (Exited at ${formatIstDateTimeDisplay(row.actual_exit_time)}).`,
                visitor: visitorPayload
            });
        }

        // Case 2: Inside Hostel -> Ready for Exit (even if late exit)
        if (row.actual_entry_time) {
            const isLateExit = exitUtc ? now.getTime() > exitUtc.getTime() : false;
            const lateExitMinutes = isLateExit ? computeMinuteDiff(now, exitUtc) : 0;

            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "VERIFY",
                verificationStatus: isLateExit ? "Inside - Late Exit Due" : "Inside - Ready Exit",
                isLateExit,
                lateExitMinutes: isLateExit ? lateExitMinutes : null,
                ipAddress: req.ip
            });

            return res.status(200).json({
                success: true,
                allowed: true,
                eligibleAction: "EXIT",
                scanState: "READY_FOR_EXIT",
                isLateExit,
                lateExitMinutes,
                lateExitText: lateExitMinutes > 0 ? formatLateDurationText(lateExitMinutes) : null,
                message: isLateExit
                    ? `Visitor is inside hostel (Overdue by ${formatLateDurationText(lateExitMinutes)}). Confirm Exit to mark Late Exit.`
                    : "Visitor is currently inside hostel. Ready to confirm Exit.",
                visitor: visitorPayload
            });
        }

        // Case 3: Not entered yet -> Enforce exact approved visit window & strict 11:30 PM cutoff
        if (indiaNow.date === row.visit_date && indiaNow.time > MAX_VISITOR_EXIT_TIME_HMS) {
            await syncVisitorRequestStateInExecutor(db, row.request_id, now);
            const expiredPayload = buildSecurityVisitorPayload(
                { ...row, member_visit_status: "Expired" },
                now
            );

            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Past 11:30 PM Cutoff",
                ipAddress: req.ip,
                remarks: `New entry disallowed after ${MAX_VISITOR_EXIT_LABEL}.`
            });

            return res.status(400).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "EXPIRED",
                message: `Entry denied — Maximum hostel visiting time (${MAX_VISITOR_EXIT_LABEL}) has passed.`,
                visitor: expiredPayload
            });
        }

        if (
            (exitUtc && now.getTime() > exitUtc.getTime()) ||
            (maxTodayUtc && now.getTime() > maxTodayUtc.getTime())
        ) {
            await syncVisitorRequestStateInExecutor(db, row.request_id, now);
            const expiredPayload = buildSecurityVisitorPayload(
                { ...row, member_visit_status: "Expired" },
                now
            );

            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Expired",
                ipAddress: req.ip,
                remarks: "Scheduled exit time elapsed before visitor entered."
            });

            return res.status(400).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "EXPIRED",
                message: `QR Pass Expired — Scheduled exit time (${visitorPayload.scheduled_exit_display} on ${visitorPayload.visit_date_display}) has passed.`,
                visitor: expiredPayload
            });
        }

        if (row.visit_date !== indiaNow.date) {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Wrong Visit Date",
                ipAddress: req.ip
            });

            return res.status(400).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: row.visit_date > indiaNow.date ? "FUTURE_DATE" : "EXPIRED",
                message:
                    row.visit_date > indiaNow.date
                        ? `Pass is valid only on ${visitorPayload.visit_date_display} (scheduled for a future date).`
                        : `Pass expired — visit date (${visitorPayload.visit_date_display}) has passed.`,
                visitor: visitorPayload
            });
        }

        if (entryUtc && now.getTime() < entryUtc.getTime()) {
            await recordVisitorScanLog(db, {
                visitorRequestId: row.request_id,
                visitorMemberId: row.member_id,
                passCode: row.pass_code,
                securityId: req.security.id,
                scanAction: "DENIED",
                verificationStatus: "Before Approved Entry Window",
                ipAddress: req.ip,
                remarks: `Visitor arrived before ${visitorPayload.scheduled_entry_display}.`
            });

            return res.status(400).json({
                success: false,
                allowed: false,
                eligibleAction: null,
                scanState: "BEFORE_WINDOW",
                message: `Entry allowed only within the approved visit window (${visitorPayload.scheduled_entry_display} – ${visitorPayload.scheduled_exit_display} IST on ${visitorPayload.visit_date_display}).`,
                visitor: visitorPayload
            });
        }

        // Case 4: Valid Today & Before Exit Time -> Ready for Entry
        await recordVisitorScanLog(db, {
            visitorRequestId: row.request_id,
            visitorMemberId: row.member_id,
            passCode: row.pass_code,
            securityId: req.security.id,
            scanAction: "VERIFY",
            verificationStatus: "Ready for Entry",
            ipAddress: req.ip
        });

        return res.status(200).json({
            success: true,
            allowed: true,
            eligibleAction: "ENTRY",
            scanState: "READY_FOR_ENTRY",
            message: "Visitor QR pass verified. Ready to confirm Entry.",
            visitor: visitorPayload
        });
    } catch (error) {
        console.error("Verify Visitor QR Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to verify visitor QR pass."
        });
    }
};

// ======================================================
// CONFIRM VISITOR ENTRY (ATOMIC TRANSACTIONAL CHECK-IN)
// POST /api/security/visitors/entry
// ======================================================
const confirmVisitorEntry = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const rawInput = String(req.body?.qr_value || req.body?.qr_code || req.body?.token || "").trim();
        const extracted = extractTokenFromScanInput(rawInput);

        if (!extracted.valid || !extracted.tokenHash) {
            return res.status(400).json({
                success: false,
                message: "Valid Visitor QR token is required to confirm entry."
            });
        }

        await conn.beginTransaction();

        const row = await fetchMemberWithRequestByTokenHash(conn, extracted.tokenHash, { forUpdate: true });
        if (!row) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Invalid Visitor QR Pass."
            });
        }

        if (extracted.passCodeHint && extracted.passCodeHint !== row.pass_code) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Visitor pass verification mismatch."
            });
        }

        if (!isSecurityAuthorizedForHostel(req.security, row.hostel_name)) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: `Access denied. This pass belongs to ${row.hostel_name}.`
            });
        }

        if (row.rector_status !== "Approved") {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Entry denied. Visitor pass is not approved by Rector."
            });
        }

        if (row.actual_exit_time) {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: "Visitor pass has already completed entry and exit."
            });
        }

        if (row.actual_entry_time) {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: `Duplicate entry blocked. ${row.full_name} already entered at ${formatIstDateTimeDisplay(row.actual_entry_time)}.`
            });
        }

        const now = new Date();
        const indiaNow = getIndiaNowParts(now);
        const entryUtc = getScheduledEntryUtcDate(row);
        const exitUtc = getScheduledExitUtcDate(row);
        const maxTodayUtc = getMaxCeilingUtcDate(row.visit_date);

        if (
            (indiaNow.date === row.visit_date && indiaNow.time > MAX_VISITOR_EXIT_TIME_HMS) ||
            (maxTodayUtc && now.getTime() > maxTodayUtc.getTime())
        ) {
            await syncVisitorRequestStateInExecutor(conn, row.request_id, now);
            await conn.commit();
            return res.status(400).json({
                success: false,
                message: `Entry denied — Maximum hostel visiting time (${MAX_VISITOR_EXIT_LABEL}) has passed.`
            });
        }

        if (exitUtc && now.getTime() > exitUtc.getTime()) {
            await syncVisitorRequestStateInExecutor(conn, row.request_id, now);
            await conn.commit();
            return res.status(400).json({
                success: false,
                message: "QR Pass Expired — Scheduled exit time has passed. Entry cannot be granted."
            });
        }

        if (row.visit_date !== indiaNow.date) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Entry is permitted only on scheduled visit date (${formatIstDateDisplay(row.visit_date)}).`
            });
        }

        if (entryUtc && now.getTime() < entryUtc.getTime()) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Entry allowed only within the approved visit window starting at ${formatIstDateTimeDisplay(entryUtc)}.`
            });
        }

        await conn.query(
            `UPDATE visitor_members
             SET actual_entry_time = UTC_TIMESTAMP(),
                 entry_verified_by = ?,
                 visit_status = 'Inside Hostel'
             WHERE id = ?`,
            [req.security.id, row.member_id]
        );

        await recordVisitorScanLog(conn, {
            visitorRequestId: row.request_id,
            visitorMemberId: row.member_id,
            passCode: row.pass_code,
            securityId: req.security.id,
            scanAction: "ENTRY",
            verificationStatus: "Inside Hostel",
            ipAddress: req.ip,
            remarks: `Visitor checked in by Security ${req.security.name}`
        });

        const synced = await syncVisitorRequestStateInExecutor(conn, row.request_id, now);

        await insertStudentNotificationSafe(conn, {
            studentId: row.student_id,
            title: "Visitor Checked In",
            message: `${row.full_name} (${row.pass_code}) checked into ${row.hostel_name} at ${formatIstDateTimeDisplay(now)}.`
        });

        await conn.commit();

        const updatedRow = await fetchMemberWithRequestByTokenHash(db, extracted.tokenHash);
        const visitorPayload = buildSecurityVisitorPayload(updatedRow, new Date());

        return res.status(200).json({
            success: true,
            message: `Entry confirmed for ${row.full_name} (${row.pass_code}).`,
            request_status: synced?.requestStatus || visitorPayload.visit_status,
            visitor: visitorPayload
        });
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error("Confirm Visitor Entry Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to record visitor entry."
        });
    } finally {
        conn.release();
    }
};

// ======================================================
// CONFIRM VISITOR EXIT (ATOMIC TRANSACTIONAL CHECK-OUT)
// POST /api/security/visitors/exit
// ======================================================
const confirmVisitorExit = async (req, res) => {
    const conn = await db.getConnection();
    try {
        const rawInput = String(req.body?.qr_value || req.body?.qr_code || req.body?.token || "").trim();
        const extracted = extractTokenFromScanInput(rawInput);

        if (!extracted.valid || !extracted.tokenHash) {
            return res.status(400).json({
                success: false,
                message: "Valid Visitor QR token is required to confirm exit."
            });
        }

        await conn.beginTransaction();

        const row = await fetchMemberWithRequestByTokenHash(conn, extracted.tokenHash, { forUpdate: true });
        if (!row) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Invalid Visitor QR Pass."
            });
        }

        if (extracted.passCodeHint && extracted.passCodeHint !== row.pass_code) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Visitor pass verification mismatch."
            });
        }

        if (!isSecurityAuthorizedForHostel(req.security, row.hostel_name)) {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: `Access denied. This pass belongs to ${row.hostel_name}.`
            });
        }

        if (row.rector_status !== "Approved") {
            await conn.rollback();
            return res.status(403).json({
                success: false,
                message: "Exit denied. Visitor pass is not approved by Rector."
            });
        }

        if (!row.actual_entry_time) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Exit denied. Visitor has not recorded entry yet."
            });
        }

        if (row.actual_exit_time) {
            await conn.rollback();
            return res.status(409).json({
                success: false,
                message: `Duplicate exit blocked. ${row.full_name} already exited at ${formatIstDateTimeDisplay(row.actual_exit_time)}.`
            });
        }

        const now = new Date();
        const exitUtc = getScheduledExitUtcDate(row);
        const isLateExit = exitUtc ? now.getTime() > exitUtc.getTime() : false;
        const lateExitMinutes = isLateExit ? computeMinuteDiff(now, exitUtc) : null;
        const nextMemberStatus = isLateExit ? "Late Exit" : "Exited";

        await conn.query(
            `UPDATE visitor_members
             SET actual_exit_time = UTC_TIMESTAMP(),
                 exit_verified_by = ?,
                 visit_status = ?,
                 late_exit_minutes = ?,
                 qr_token_encrypted = NULL
             WHERE id = ?`,
            [req.security.id, nextMemberStatus, lateExitMinutes, row.member_id]
        );

        await recordVisitorScanLog(conn, {
            visitorRequestId: row.request_id,
            visitorMemberId: row.member_id,
            passCode: row.pass_code,
            securityId: req.security.id,
            scanAction: "EXIT",
            verificationStatus: nextMemberStatus,
            isLateExit,
            lateExitMinutes,
            ipAddress: req.ip,
            remarks: isLateExit
                ? `Late exit (${formatLateDurationText(lateExitMinutes)}) verified by Security ${req.security.name}`
                : `Visitor exit verified by Security ${req.security.name}`
        });

        const synced = await syncVisitorRequestStateInExecutor(conn, row.request_id, now);

        await insertStudentNotificationSafe(conn, {
            studentId: row.student_id,
            title: isLateExit ? "Visitor Late Exit Recorded" : "Visitor Checked Out",
            message: isLateExit
                ? `${row.full_name} (${row.pass_code}) exited ${row.hostel_name} late by ${formatLateDurationText(lateExitMinutes)} at ${formatIstDateTimeDisplay(now)}.`
                : `${row.full_name} (${row.pass_code}) exited ${row.hostel_name} at ${formatIstDateTimeDisplay(now)}.`
        });

        await conn.commit();

        const updatedRow = await fetchMemberWithRequestByTokenHash(db, extracted.tokenHash);
        const visitorPayload = buildSecurityVisitorPayload(updatedRow, new Date());

        return res.status(200).json({
            success: true,
            message: isLateExit
                ? `Late Exit recorded for ${row.full_name} (${formatLateDurationText(lateExitMinutes)} past scheduled exit).`
                : `Exit confirmed for ${row.full_name} (${row.pass_code}).`,
            request_status: synced?.requestStatus || visitorPayload.visit_status,
            visitor: visitorPayload
        });
    } catch (error) {
        await conn.rollback().catch(() => {});
        console.error("Confirm Visitor Exit Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to record visitor exit."
        });
    } finally {
        conn.release();
    }
};

// ======================================================
// LIST VISITORS CURRENTLY INSIDE HOSTEL
// GET /api/security/visitors/inside
// ======================================================
const getVisitorsInside = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT vm.id AS member_id,
                    vm.visitor_request_id AS request_id,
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
                    vm.visit_status AS member_visit_status,
                    ${VISITOR_UTC_SQL("vm.actual_entry_time", "actual_entry_time")},
                    vm.entry_verified_by,
                    ${VISITOR_UTC_SQL("vm.actual_exit_time", "actual_exit_time")},
                    vm.exit_verified_by,
                    vm.late_exit_minutes,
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
                    vr.visit_status AS request_visit_status,
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                    ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                    s.name AS student_name,
                    s.email AS student_email,
                    s.mobile AS student_mobile,
                    s.photo AS student_photo,
                    rec.name AS approved_by_rector_name
             FROM visitor_members vm
             INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
             INNER JOIN students s ON vr.student_id = s.id
             LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
             WHERE vm.actual_entry_time IS NOT NULL
               AND vm.actual_exit_time IS NULL
               AND vr.rector_status = 'Approved'
             ORDER BY vm.actual_entry_time ASC, vm.id ASC`
        );

        const now = new Date();
        const visitors = rows
            .filter((row) => isSecurityAuthorizedForHostel(req.security, row.hostel_name))
            .map((row) => buildSecurityVisitorPayload(row, now));

        return res.status(200).json({
            success: true,
            visitors
        });
    } catch (error) {
        console.error("Get Visitors Inside Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch visitors inside hostel."
        });
    }
};

// ======================================================
// LIST VISITOR ENTRY / EXIT HISTORY
// GET /api/security/visitors/history
// ======================================================
const getVisitorHistory = async (req, res) => {
    try {
        const limitRaw = Number(req.query?.limit || 150);
        const limit = Number.isInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 500) : 150;

        const [rows] = await db.query(
            `SELECT vm.id AS member_id,
                    vm.visitor_request_id AS request_id,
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
                    vm.visit_status AS member_visit_status,
                    ${VISITOR_UTC_SQL("vm.actual_entry_time", "actual_entry_time")},
                    vm.entry_verified_by,
                    se_in.name AS entry_security_name,
                    ${VISITOR_UTC_SQL("vm.actual_exit_time", "actual_exit_time")},
                    vm.exit_verified_by,
                    se_out.name AS exit_security_name,
                    vm.late_exit_minutes,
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
                    vr.visit_status AS request_visit_status,
                    ${VISITOR_UTC_SQL("vr.qr_valid_until", "qr_valid_until")},
                    ${VISITOR_UTC_SQL("vr.approved_at", "approved_at")},
                    s.name AS student_name,
                    s.email AS student_email,
                    s.mobile AS student_mobile,
                    s.photo AS student_photo,
                    rec.name AS approved_by_rector_name
             FROM visitor_members vm
             INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
             INNER JOIN students s ON vr.student_id = s.id
             LEFT JOIN rectors rec ON vr.approved_by_rector_id = rec.id
             LEFT JOIN security se_in ON vm.entry_verified_by = se_in.id
             LEFT JOIN security se_out ON vm.exit_verified_by = se_out.id
             WHERE vr.rector_status = 'Approved'
               AND (
                   vm.actual_entry_time IS NOT NULL
                   OR vm.actual_exit_time IS NOT NULL
                   OR vm.visit_status = 'Expired'
                   OR (vr.qr_valid_until IS NOT NULL AND vr.qr_valid_until < UTC_TIMESTAMP())
               )
             ORDER BY COALESCE(vm.actual_exit_time, vm.actual_entry_time, vr.qr_valid_until) DESC, vm.id DESC
             LIMIT ?`,
            [limit]
        );

        const now = new Date();
        const history = rows
            .filter((row) => isSecurityAuthorizedForHostel(req.security, row.hostel_name))
            .map((row) => {
                const payload = buildSecurityVisitorPayload(row, now);
                payload.entry_security_name = row.entry_security_name || null;
                payload.exit_security_name = row.exit_security_name || null;
                payload.effective_member_status = computeEffectiveMemberStatus(
                    {
                        visit_status: row.member_visit_status,
                        actual_entry_time: row.actual_entry_time,
                        actual_exit_time: row.actual_exit_time,
                        late_exit_minutes: row.late_exit_minutes
                    },
                    row.rector_status,
                    getScheduledExitUtcDate(row),
                    now
                );
                return payload;
            });

        return res.status(200).json({
            success: true,
            history
        });
    } catch (error) {
        console.error("Get Visitor History Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load visitor entry/exit history."
        });
    }
};

module.exports = {
    verifyVisitorQr,
    confirmVisitorEntry,
    confirmVisitorExit,
    getVisitorsInside,
    getVisitorHistory
};
