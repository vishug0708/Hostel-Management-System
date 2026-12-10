const db = require("../config/database");
const {
    GATE_PASS_DATE_SQL,
    GATE_PASS_TIME_SQL,
    GATE_PASS_EXIT_DATETIME_SQL,
    GATE_PASS_ENTRY_DATETIME_SQL,
    GATE_PASS_UTC_DATETIME_SQL,
    getIndiaNowParts,
    normalizeDateYmd,
    normalizeTimeHms,
    buildIstDate,
    computeMinuteDiff,
    formatDurationText,
    enrichGatePassRecord,
    getGatePassSchemaCapabilities,
    recordSecurityAuditLog
} = require("../utils/gatePassHelpers");
const {
    createReturnEntryToken,
    verifyReturnEntryToken
} = require("../utils/gatePassToken");

const buildGatePassSelectFields = (caps) => `
    gp.id,
    gp.student_id,
    gp.purpose,
    gp.destination,
    ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
    ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
    ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
    ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
    ${GATE_PASS_EXIT_DATETIME_SQL("exit_datetime")},
    ${GATE_PASS_EXIT_DATETIME_SQL("security_exit_time")},
    ${GATE_PASS_ENTRY_DATETIME_SQL("entry_datetime")},
    ${GATE_PASS_ENTRY_DATETIME_SQL("security_entry_time")},
    ${GATE_PASS_UTC_DATETIME_SQL("gp.created_at", "created_at")},
    ${GATE_PASS_UTC_DATETIME_SQL("gp.otp_verified_at", "otp_verified_at")},
    gp.rector,
    gp.approved_by_rector_id,
    gp.parent_decision,
    gp.verification_code,
    gp.qr_code,
    gp.otp_verified,
    gp.security_exit,
    gp.security_entry,
    ${caps.hasLateColumns ? "gp.is_late_return, gp.late_duration_minutes, gp.late_duration_text," : ""}
    ${caps.hasVerifiedByColumns ? "gp.exit_verified_by, gp.entry_verified_by," : ""}
    s.name,
    s.email,
    s.mobile,
    s.parent_email,
    s.college,
    s.course,
    s.hostel,
    s.photo,
    rm.room_no,
    rm.block,
    rec.name AS rector_name,
    rec.phone AS rector_mobile
`;

const GATE_PASS_JOINS = `
    FROM gate_pass gp
    INNER JOIN students s ON gp.student_id = s.id
    LEFT JOIN room_allocation ra ON ra.id = (
        SELECT MAX(ra2.id)
        FROM room_allocation ra2
        WHERE ra2.student_id = s.id
          AND ra2.status = 'Allocated'
    )
    LEFT JOIN rooms rm ON ra.room_id = rm.id
    LEFT JOIN rectors rec ON gp.approved_by_rector_id = rec.id
`;

const getGatePassForScan = async (qrValue, executor = db) => {
    const caps = await getGatePassSchemaCapabilities(executor);
    const [rows] = await executor.query(
        `
        SELECT ${buildGatePassSelectFields(caps)}
        ${GATE_PASS_JOINS}
        WHERE gp.verification_code = ?
           OR gp.qr_code = ?
        ORDER BY gp.id DESC
        LIMIT 1
        `,
        [qrValue, qrValue]
    );

    return rows.length > 0 ? rows[0] : null;
};

const getGatePassByIdInternal = async (id, executor = db) => {
    const caps = await getGatePassSchemaCapabilities(executor);
    const [rows] = await executor.query(
        `
        SELECT ${buildGatePassSelectFields(caps)}
        ${GATE_PASS_JOINS}
        WHERE gp.id = ?
        LIMIT 1
        `,
        [id]
    );

    return rows.length > 0 ? rows[0] : null;
};

const buildGatePassResponse = (enrichedPass, extra = {}) => {
    return {
        ...enrichedPass,
        student_name: enrichedPass.name,
        action: extra.action ?? null,
        ...extra
    };
};

// ======================================================
// SCAN / VERIFY QR GATE PASS
// POST /api/security/gatepass/scan
// ======================================================

const scanGatePass = async (req, res) => {
    try {
        const { verification_code, qr_code } = req.body || {};
        const securityId = req.user?.id || req.body?.security_id || null;

        const qrValue = String(verification_code || qr_code || "").trim();
        if (!qrValue) {
            return res.status(400).json({
                success: false,
                message: "Verification code is required"
            });
        }

        const rawGatePass = await getGatePassForScan(qrValue);
        if (!rawGatePass) {
            return res.status(404).json({
                success: false,
                message: "Invalid Gate Pass QR Code"
            });
        }

        const enriched = enrichGatePassRecord(rawGatePass);

        if (enriched.parent_decision !== "Approved") {
            const msg =
                enriched.parent_decision === "Rejected"
                    ? "Gate Pass has been rejected by the parent."
                    : "Parent approval is required before security can process this gate pass.";
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "PARENT_NOT_APPROVED",
                remarks: msg
            });
            return res.status(403).json({
                success: false,
                action: "PARENT_NOT_APPROVED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "PARENT_NOT_APPROVED" })
            });
        }

        if (enriched.otp_verified !== "Yes") {
            const msg = "Parent OTP verification is incomplete.";
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "PARENT_OTP_NOT_VERIFIED",
                remarks: msg
            });
            return res.status(403).json({
                success: false,
                action: "PARENT_OTP_NOT_VERIFIED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "PARENT_OTP_NOT_VERIFIED" })
            });
        }

        if (enriched.rector !== "Approved") {
            const msg =
                enriched.rector === "Rejected"
                    ? "Gate Pass has been rejected by the Rector."
                    : "Gate Pass is not approved by Rector.";
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "RECTOR_NOT_APPROVED",
                remarks: msg
            });
            return res.status(403).json({
                success: false,
                action: "DENIED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "DENIED" })
            });
        }

        // Completed gate pass cannot be reused for exit or entry
        if (enriched.security_exit === "Yes" && enriched.security_entry === "Yes") {
            const msg = "Gate Pass is already completed. No further entry or exit is allowed.";
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "ALREADY_COMPLETED",
                remarks: msg
            });
            return res.status(409).json({
                success: false,
                completed: true,
                action: "DENIED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "DENIED" })
            });
        }

        // ENTRY / RETURN SCAN:
        // If student already exited and has not returned yet, ALWAYS allow return verification
        // even after the scheduled return date/time has expired (late return supported).
        if (enriched.security_exit === "Yes" && enriched.security_entry !== "Yes") {
            const now = new Date();
            const scheduledReturn = buildIstDate(
                enriched.return_date,
                enriched.return_time,
                "23:59:59"
            );
            const lateMinutes = scheduledReturn ? computeMinuteDiff(now, scheduledReturn) : 0;
            const isLateReturn = lateMinutes > 0;
            const lateDurationText = isLateReturn ? formatDurationText(lateMinutes) : null;

            const entryToken = createReturnEntryToken({
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                verificationCode: enriched.verification_code,
                exitTimestamp: enriched.exit_datetime
            });

            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "SCAN",
                verificationStatus: isLateReturn ? "ENTRY_READY_LATE" : "ENTRY_READY",
                isLateReturn,
                lateDurationMinutes: isLateReturn ? lateMinutes : null,
                remarks: isLateReturn
                    ? `Overdue return-only verification (${lateDurationText})`
                    : "Verified for hostel entry"
            });

            return res.status(200).json({
                success: true,
                action: "ENTRY",
                return_only: true,
                entry_allowed: true,
                exit_allowed: false,
                entry_token: entryToken,
                is_overdue: isLateReturn,
                is_late_return: isLateReturn,
                late_duration_minutes: lateMinutes,
                late_duration_text: lateDurationText,
                message: isLateReturn
                    ? `Overdue gate pass verified for return-only entry (${lateDurationText} late).`
                    : "Gate Pass verified. Student is allowed to enter.",
                gatePass: buildGatePassResponse(enriched, {
                    action: "ENTRY",
                    return_only: true,
                    entry_token: entryToken,
                    is_late_return: isLateReturn,
                    late_duration_minutes: lateMinutes,
                    late_duration_text: lateDurationText
                })
            });
        }

        // EXIT SCAN:
        // Enforce strict exit date and scheduled return deadline; never extend exit authorization.
        const now = new Date();
        const indiaNow = getIndiaNowParts(now);
        const exitDate = normalizeDateYmd(enriched.out_date);
        const scheduledReturn = buildIstDate(
            enriched.return_date,
            enriched.return_time,
            "23:59:59"
        );
        const nowMinute = Math.floor(now.getTime() / 60000);
        const returnMinute = scheduledReturn ? Math.floor(scheduledReturn.getTime() / 60000) : null;

        if (exitDate && indiaNow.date < exitDate) {
            const msg = `Gate Pass exit is available on ${exitDate}.`;
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "EXIT_NOT_STARTED",
                remarks: msg
            });
            return res.status(403).json({
                success: false,
                action: "EXIT_NOT_STARTED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "EXIT_NOT_STARTED" })
            });
        }

        if ((exitDate && indiaNow.date > exitDate) || (returnMinute !== null && nowMinute > returnMinute)) {
            const msg = "Gate Pass has expired. Exit is not allowed after the scheduled window.";
            await recordSecurityAuditLog(db, {
                gatePassId: enriched.id,
                studentId: enriched.student_id,
                securityId,
                scanAction: "DENIED",
                verificationStatus: "EXPIRED_EXIT_BLOCKED",
                remarks: msg
            });
            return res.status(403).json({
                success: false,
                expired: true,
                action: "DENIED",
                message: msg,
                gatePass: buildGatePassResponse(enriched, { action: "DENIED" })
            });
        }

        await recordSecurityAuditLog(db, {
            gatePassId: enriched.id,
            studentId: enriched.student_id,
            securityId,
            scanAction: "SCAN",
            verificationStatus: "EXIT_READY",
            remarks: "Verified for hostel exit"
        });

        return res.status(200).json({
            success: true,
            action: "EXIT",
            exit_allowed: true,
            entry_allowed: false,
            message: "Gate Pass verified. Student is allowed to exit.",
            gatePass: buildGatePassResponse(enriched, { action: "EXIT" })
        });
    } catch (error) {
        console.error("Scan Gate Pass Error:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while scanning gate pass",
            error: error.message
        });
    }
};

// ======================================================
// RECORD STUDENT EXIT (ATOMIC TRANSACTION)
// PUT /api/security/gatepass/:id/exit
// ======================================================

const recordExit = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const securityId = req.user?.id || req.body?.security_id || null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT
                gp.id,
                gp.student_id,
                ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
                ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
                ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
                ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
                gp.rector,
                gp.parent_decision,
                gp.otp_verified,
                gp.security_exit,
                gp.security_entry,
                gp.verification_code,
                gp.qr_code
             FROM gate_pass gp
             INNER JOIN students s ON gp.student_id = s.id
             WHERE gp.id = ?
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Gate Pass not found"
            });
        }

        const gatePass = rows[0];

        if (req.body?.verification_code || req.body?.qr_code) {
            const code = String(req.body.verification_code || req.body.qr_code).trim();
            if (code !== gatePass.verification_code && code !== gatePass.qr_code) {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    message: "QR identity verification mismatch."
                });
            }
        }

        if (gatePass.parent_decision !== "Approved") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Parent approval is required before student exit."
            });
        }

        if (gatePass.otp_verified !== "Yes") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Parent OTP verification is incomplete."
            });
        }

        if (gatePass.rector !== "Approved") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Gate Pass is not approved by Rector"
            });
        }

        if (gatePass.security_entry === "Yes") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Gate Pass is already completed"
            });
        }

        if (gatePass.security_exit === "Yes") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Student has already exited"
            });
        }

        const now = new Date();
        const indiaNow = getIndiaNowParts(now);
        const exitDate = normalizeDateYmd(gatePass.out_date);
        const scheduledReturn = buildIstDate(
            gatePass.return_date,
            gatePass.return_time,
            "23:59:59"
        );
        const nowMinute = Math.floor(now.getTime() / 60000);
        const returnMinute = scheduledReturn ? Math.floor(scheduledReturn.getTime() / 60000) : null;

        if (exitDate && indiaNow.date < exitDate) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: `Gate Pass exit is available on ${exitDate}.`
            });
        }

        if ((exitDate && indiaNow.date > exitDate) || (returnMinute !== null && nowMinute > returnMinute)) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                expired: true,
                message: "Gate Pass has expired. Exit is not allowed after the scheduled window."
            });
        }

        const caps = await getGatePassSchemaCapabilities(connection);
        const updateSql = caps.hasVerifiedByColumns
            ? `UPDATE gate_pass
               SET security_exit = 'Yes',
                   exit_datetime = UTC_TIMESTAMP(),
                   security_exit_time = UTC_TIMESTAMP(),
                   exit_verified_by = ?
               WHERE id = ?
                 AND security_exit = 'No'
                 AND security_entry = 'No'`
            : `UPDATE gate_pass
               SET security_exit = 'Yes',
                   exit_datetime = UTC_TIMESTAMP(),
                   security_exit_time = UTC_TIMESTAMP()
               WHERE id = ?
                 AND security_exit = 'No'
                 AND security_entry = 'No'`;

        const updateParams = caps.hasVerifiedByColumns ? [securityId, id] : [id];
        const [result] = await connection.query(updateSql, updateParams);

        if (result.affectedRows === 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Exit was already recorded or gate pass was completed."
            });
        }

        const freshRaw = await getGatePassByIdInternal(id, connection);
        const enriched = enrichGatePassRecord(freshRaw);

        await recordSecurityAuditLog(connection, {
            gatePassId: id,
            studentId: gatePass.student_id,
            securityId,
            scanAction: "EXIT",
            verificationStatus: "EXIT_RECORDED",
            remarks: "Student hostel exit verified and recorded"
        });

        await connection.commit();

        return res.status(200).json({
            success: true,
            action: "EXIT",
            message: "Student exit recorded successfully",
            exit_time: enriched.exit_datetime,
            gatePass: buildGatePassResponse(enriched, { action: "EXIT" })
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }
        console.error("Record Exit Error:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while recording student exit",
            error: error.message
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// ======================================================
// RECORD STUDENT ENTRY (ATOMIC TRANSACTION + LATE RETURN SUPPORT)
// PUT /api/security/gatepass/:id/entry
// ======================================================

const recordEntry = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;
        const securityId = req.user?.id || req.body?.security_id || null;
        const entryToken = req.body?.entry_token ? String(req.body.entry_token).trim() : null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT
                gp.id,
                gp.student_id,
                ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
                ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
                ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
                ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
                ${GATE_PASS_EXIT_DATETIME_SQL("exit_datetime")},
                gp.rector,
                gp.parent_decision,
                gp.otp_verified,
                gp.security_exit,
                gp.security_entry,
                gp.verification_code,
                gp.qr_code
             FROM gate_pass gp
             INNER JOIN students s ON gp.student_id = s.id
             WHERE gp.id = ?
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Gate Pass not found"
            });
        }

        const gatePass = rows[0];

        if (entryToken) {
            const payload = verifyReturnEntryToken(entryToken);
            if (
                !payload ||
                Number(payload.gatePassId) !== Number(gatePass.id) ||
                Number(payload.studentId) !== Number(gatePass.student_id) ||
                String(payload.verificationCode) !== String(gatePass.verification_code)
            ) {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    message: "Invalid or expired return verification token. Please rescan the QR code."
                });
            }
        }

        if (req.body?.verification_code || req.body?.qr_code) {
            const code = String(req.body.verification_code || req.body.qr_code).trim();
            if (code !== gatePass.verification_code && code !== gatePass.qr_code) {
                await connection.rollback();
                return res.status(403).json({
                    success: false,
                    message: "QR identity verification mismatch."
                });
            }
        }

        if (gatePass.parent_decision !== "Approved") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Parent approval is required before student entry."
            });
        }

        if (gatePass.otp_verified !== "Yes") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Parent OTP verification is incomplete."
            });
        }

        if (gatePass.rector !== "Approved") {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Gate Pass is not approved by Rector"
            });
        }

        if (gatePass.security_exit !== "Yes") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Student exit has not been recorded yet"
            });
        }

        if (gatePass.security_entry === "Yes") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Student has already entered. Gate Pass is completed."
            });
        }

        const [[nowRow]] = await connection.query(
            `SELECT DATE_FORMAT(UTC_TIMESTAMP(), '%Y-%m-%dT%H:%i:%sZ') AS utc_iso`
        );
        const serverNow = new Date(nowRow.utc_iso);
        const scheduledReturn = buildIstDate(
            gatePass.return_date,
            gatePass.return_time,
            "23:59:59"
        );
        const lateMinutes = scheduledReturn ? computeMinuteDiff(serverNow, scheduledReturn) : 0;
        const isLateReturn = lateMinutes > 0;
        const lateDurationText = isLateReturn ? formatDurationText(lateMinutes) : null;

        const caps = await getGatePassSchemaCapabilities(connection);

        const setClauses = [
            "security_entry = 'Yes'",
            "entry_datetime = UTC_TIMESTAMP()",
            "security_entry_time = UTC_TIMESTAMP()"
        ];
        const params = [];

        if (caps.hasLateColumns) {
            setClauses.push("is_late_return = ?");
            setClauses.push("late_duration_minutes = ?");
            setClauses.push("late_duration_text = ?");
            params.push(isLateReturn ? 1 : 0, isLateReturn ? lateMinutes : null, lateDurationText);
        }

        if (caps.hasVerifiedByColumns) {
            setClauses.push("entry_verified_by = ?");
            params.push(securityId);
        }

        params.push(id);

        const [result] = await connection.query(
            `UPDATE gate_pass
             SET ${setClauses.join(", ")}
             WHERE id = ?
               AND security_exit = 'Yes'
               AND security_entry = 'No'`,
            params
        );

        if (result.affectedRows === 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Entry was already recorded or gate pass state changed."
            });
        }

        const freshRaw = await getGatePassByIdInternal(id, connection);
        const enriched = enrichGatePassRecord(freshRaw);

        await recordSecurityAuditLog(connection, {
            gatePassId: id,
            studentId: gatePass.student_id,
            securityId,
            scanAction: "ENTRY",
            verificationStatus: isLateReturn ? "LATE_RETURN" : "SUCCESSFUL",
            isLateReturn,
            lateDurationMinutes: isLateReturn ? lateMinutes : null,
            remarks: isLateReturn
                ? `Late return recorded (${lateDurationText} after scheduled return)`
                : "On-time hostel entry recorded"
        });

        await connection.commit();

        return res.status(200).json({
            success: true,
            action: "ENTRY",
            message: isLateReturn
                ? `Student entry recorded successfully (Late Return: ${lateDurationText}).`
                : "Student entry recorded successfully",
            entry_time: enriched.entry_datetime,
            is_late_return: isLateReturn,
            late_duration_minutes: lateMinutes,
            late_duration_text: lateDurationText,
            gatePass: buildGatePassResponse(enriched, { action: "ENTRY" })
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }
        console.error("Record Entry Error:", error);
        return res.status(500).json({
            success: false,
            message: "Server error while recording student entry",
            error: error.message
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// ======================================================
// GET EXIT RECORDS
// ======================================================

const getExitRecords = async (req, res) => {
    try {
        const caps = await getGatePassSchemaCapabilities(db);
        const [rows] = await db.query(
            `
            SELECT
                gp.id,
                gp.student_id,
                gp.destination,
                gp.purpose,
                ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
                ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
                ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
                ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
                ${GATE_PASS_EXIT_DATETIME_SQL("exit_datetime")},
                ${GATE_PASS_ENTRY_DATETIME_SQL("entry_datetime")},
                gp.security_exit,
                gp.security_entry,
                gp.rector,
                gp.parent_decision,
                gp.otp_verified,
                ${caps.hasLateColumns ? "gp.is_late_return, gp.late_duration_minutes, gp.late_duration_text," : ""}
                s.name,
                s.mobile,
                s.hostel,
                s.photo,
                rm.room_no,
                rm.block
            FROM gate_pass gp
            INNER JOIN students s ON gp.student_id = s.id
            LEFT JOIN room_allocation ra ON ra.id = (
                SELECT MAX(ra2.id)
                FROM room_allocation ra2
                WHERE ra2.student_id = s.id
                  AND ra2.status = 'Allocated'
            )
            LEFT JOIN rooms rm ON ra.room_id = rm.id
            WHERE gp.security_exit = 'Yes'
            ORDER BY COALESCE(gp.exit_datetime, gp.security_exit_time) DESC, gp.id DESC
            `
        );

        return res.status(200).json({
            success: true,
            records: rows.map((r) => enrichGatePassRecord(r))
        });
    } catch (error) {
        console.error("Get Exit Records Error:", error);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};

// ======================================================
// GET ENTRY RECORDS
// ======================================================

const getEntryRecords = async (req, res) => {
    try {
        const caps = await getGatePassSchemaCapabilities(db);
        const [rows] = await db.query(
            `
            SELECT
                gp.id,
                gp.student_id,
                gp.destination,
                gp.purpose,
                ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
                ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
                ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
                ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
                ${GATE_PASS_EXIT_DATETIME_SQL("exit_datetime")},
                ${GATE_PASS_ENTRY_DATETIME_SQL("entry_datetime")},
                gp.security_exit,
                gp.security_entry,
                gp.rector,
                gp.parent_decision,
                gp.otp_verified,
                ${caps.hasLateColumns ? "gp.is_late_return, gp.late_duration_minutes, gp.late_duration_text," : ""}
                s.name,
                s.mobile,
                s.hostel,
                s.photo,
                rm.room_no,
                rm.block
            FROM gate_pass gp
            INNER JOIN students s ON gp.student_id = s.id
            LEFT JOIN room_allocation ra ON ra.id = (
                SELECT MAX(ra2.id)
                FROM room_allocation ra2
                WHERE ra2.student_id = s.id
                  AND ra2.status = 'Allocated'
            )
            LEFT JOIN rooms rm ON ra.room_id = rm.id
            WHERE gp.security_entry = 'Yes'
            ORDER BY COALESCE(gp.entry_datetime, gp.security_entry_time) DESC, gp.id DESC
            `
        );

        return res.status(200).json({
            success: true,
            records: rows.map((r) => enrichGatePassRecord(r))
        });
    } catch (error) {
        console.error("Get Entry Records Error:", error);
        return res.status(500).json({
            success: false,
            message: "Server error",
            error: error.message
        });
    }
};

module.exports = {
    scanGatePass,
    recordExit,
    recordEntry,
    getExitRecords,
    getEntryRecords
};
