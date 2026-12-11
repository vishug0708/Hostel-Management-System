const db = require("../config/database");
const {
    recordCancellationActivity,
    insertStudentCancellationNotification
} = require("../services/cancellationService");
const {
    HC_UTC_SQL,
    HC_DATE_SQL,
    doesHostelMatch,
    extractCheckoutTokenFromInput,
    hashQrToken,
    sanitizeText
} = require("../utils/cancellationHelpers");

const lookupCheckoutByTokenHash = async (executor, tokenHash, { forUpdate = false } = {}) => {
    const lockSql = forUpdate ? "FOR UPDATE" : "";
    const [rows] = await executor.query(
        `SELECT chk.id AS checkout_id,
                chk.cancellation_id,
                chk.pass_code,
                chk.qr_status,
                ${HC_UTC_SQL("chk.generated_at", "generated_at")},
                ${HC_UTC_SQL("chk.actual_checkout_at", "actual_checkout_at")},
                chk.verified_by_security_id,
                chk.verified_by_security_name,
                chk.identity_verified,
                chk.security_remarks,
                hc.cancellation_code,
                hc.student_id,
                hc.hostel_name,
                hc.room_no,
                hc.block,
                hc.bed_no,
                ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                hc.rector_approval_status,
                hc.room_inspection_status,
                hc.key_submission_status,
                hc.admin_approval_status,
                hc.financial_clearance_status,
                hc.security_checkout_status,
                hc.refund_status,
                hc.approved_refund_amount,
                hc.overall_status,
                hc.final_cancellation_status,
                s.name AS student_name,
                s.mobile AS student_mobile,
                s.photo AS student_photo
         FROM hostel_cancellation_checkout chk
         INNER JOIN hostel_cancellation_requests hc ON hc.id = chk.cancellation_id
         INNER JOIN students s ON s.id = hc.student_id
         WHERE chk.qr_token_hash = ?
         LIMIT 1
         ${lockSql}`,
        [tokenHash]
    );
    return rows[0] || null;
};

// POST /api/security/hostel-checkout/verify
const verifyCheckoutQr = async (req, res) => {
    try {
        const rawInput = req.body?.qr_value || req.body?.qr_token || req.body?.token;
        const cleanToken = extractCheckoutTokenFromInput(rawInput);

        if (!cleanToken) {
            return res.status(400).json({
                success: false,
                allowed: false,
                message: "Scan a Final Checkout QR code or enter the token manually."
            });
        }

        const tokenHash = hashQrToken(cleanToken);
        const record = await lookupCheckoutByTokenHash(db, tokenHash);

        if (!record) {
            return res.status(404).json({
                success: false,
                allowed: false,
                message: "Invalid Final Checkout QR code. Pass not found."
            });
        }

        if (!doesHostelMatch(req.security?.hostel_name, record.hostel_name)) {
            return res.status(403).json({
                success: false,
                allowed: false,
                message: `Access denied. This checkout pass belongs to ${record.hostel_name}.`
            });
        }

        const formatted = {
            ...record,
            student_identifier: `STU-${String(record.student_id).padStart(4, "0")}`,
            verified_token: cleanToken
        };

        if (record.qr_status === "Revoked" || record.final_cancellation_status === "Rejected") {
            return res.status(400).json({
                success: false,
                allowed: false,
                message: "This Final Checkout QR pass has been revoked.",
                checkout: formatted
            });
        }

        if (record.qr_status === "Used" || record.security_checkout_status === "Completed") {
            return res.status(409).json({
                success: false,
                allowed: false,
                message: "Duplicate scan rejected: Final Hostel Checkout is already completed.",
                checkout: formatted
            });
        }

        if (record.admin_approval_status !== "Approved" || record.financial_clearance_status !== "Verified") {
            return res.status(400).json({
                success: false,
                allowed: false,
                message: "Cancellation request has not completed Admin final approval.",
                checkout: formatted
            });
        }

        return res.json({
            success: true,
            allowed: true,
            message: "Final Checkout QR verified. Confirm student identity before completing checkout.",
            checkout: formatted
        });
    } catch (err) {
        console.error("Verify Checkout QR Error:", err);
        return res.status(500).json({
            success: false,
            allowed: false,
            message: "Unable to verify Final Checkout QR pass.",
            error: err.message
        });
    }
};

// POST /api/security/hostel-checkout/confirm
const confirmFinalCheckout = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const rawInput = req.body?.qr_value || req.body?.qr_token || req.body?.token;
        const cleanToken = extractCheckoutTokenFromInput(rawInput);
        const identityVerified = Boolean(req.body?.identity_verified);
        const securityRemarks = sanitizeText(req.body?.security_remarks, 500);

        if (!cleanToken) {
            return res.status(400).json({ success: false, message: "Checkout QR token is required." });
        }
        if (!identityVerified) {
            return res.status(400).json({
                success: false,
                message: "Please verify student photo and identity before confirming final checkout."
            });
        }

        const tokenHash = hashQrToken(cleanToken);
        await connection.beginTransaction();

        const record = await lookupCheckoutByTokenHash(connection, tokenHash, { forUpdate: true });
        if (!record) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Checkout pass not found." });
        }

        if (!doesHostelMatch(req.security?.hostel_name, record.hostel_name)) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Access denied. This checkout pass belongs to another hostel."
            });
        }

        if (record.qr_status === "Revoked" || record.final_cancellation_status === "Rejected") {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "This checkout QR pass has been revoked." });
        }

        if (record.qr_status === "Used" || record.security_checkout_status === "Completed") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Final checkout has already been completed for this pass."
            });
        }

        if (record.admin_approval_status !== "Approved" || record.financial_clearance_status !== "Verified") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Required Admin & financial approvals are incomplete."
            });
        }

        // Single-use QR invalidation + server-generated timestamp
        await connection.query(
            `UPDATE hostel_cancellation_checkout
             SET qr_status = 'Used',
                 actual_checkout_at = UTC_TIMESTAMP(),
                 verified_by_security_id = ?,
                 verified_by_security_name = ?,
                 identity_verified = 1,
                 security_remarks = ?
             WHERE id = ? AND qr_status = 'Active'`,
            [req.security.id, req.security.name, securityRemarks || null, record.checkout_id]
        );

        const nextOverallStatus =
            Number(record.approved_refund_amount || 0) > 0 ? "Refund Pending" : "Checkout Completed";

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET security_checkout_status = 'Completed',
                 overall_status = ?
             WHERE id = ?`,
            [nextOverallStatus, record.cancellation_id]
        );

        await recordCancellationActivity(connection, {
            cancellationId: record.cancellation_id,
            actorRole: "security",
            actorId: req.security.id,
            actorName: req.security.name,
            eventKey: "security_checkout_completed",
            title: "Final Hostel Checkout Completed",
            description: `Security officer ${req.security.name} verified student identity & completed final exit (${record.pass_code}).`,
            statusBadge: "Checkout Completed"
        });

        await insertStudentCancellationNotification(
            connection,
            record.student_id,
            `Final Hostel Checkout Completed (${record.cancellation_code})`,
            `Security completed your final hostel exit on pass ${record.pass_code}. Admin can now process your final refund settlement.`
        );

        await connection.commit();

        return res.json({
            success: true,
            message: `Final hostel checkout confirmed for ${record.student_name} (${record.cancellation_code}).`,
            checkout_at: new Date().toISOString(),
            cancellation_code: record.cancellation_code
        });
    } catch (err) {
        await connection.rollback();
        console.error("Confirm Final Checkout Error:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to confirm final hostel checkout.",
            error: err.message
        });
    } finally {
        connection.release();
    }
};

// GET /api/security/hostel-checkout/history
const getSecurityCheckoutHistory = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT chk.id,
                    chk.cancellation_id,
                    chk.pass_code,
                    chk.qr_status,
                    ${HC_UTC_SQL("chk.generated_at", "generated_at")},
                    ${HC_UTC_SQL("chk.actual_checkout_at", "actual_checkout_at")},
                    chk.verified_by_security_name,
                    hc.cancellation_code,
                    hc.student_id,
                    hc.hostel_name,
                    hc.room_no,
                    hc.block,
                    hc.bed_no,
                    ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                    hc.security_checkout_status,
                    hc.overall_status,
                    s.name AS student_name,
                    s.mobile AS student_mobile,
                    s.photo AS student_photo
             FROM hostel_cancellation_checkout chk
             INNER JOIN hostel_cancellation_requests hc ON hc.id = chk.cancellation_id
             INNER JOIN students s ON s.id = hc.student_id
             ORDER BY COALESCE(chk.actual_checkout_at, chk.generated_at) DESC, chk.id DESC`
        );

        const filtered = rows
            .filter((row) => doesHostelMatch(req.security?.hostel_name, row.hostel_name))
            .map((r) => ({
                ...r,
                student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`
            }));

        return res.json({
            success: true,
            records: filtered
        });
    } catch (err) {
        console.error("Security Checkout History Error:", err);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch final hostel checkout history."
        });
    }
};

module.exports = {
    verifyCheckoutQr,
    confirmFinalCheckout,
    getSecurityCheckoutHistory
};
