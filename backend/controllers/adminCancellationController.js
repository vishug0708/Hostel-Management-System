const db = require("../config/database");
const { sendFinalApprovalCheckoutEmail } = require("../services/cancellationEmailService");
const {
    recordCancellationActivity,
    insertStudentCancellationNotification,
    executeRazorpayTestRefund,
    reconcileCancellationRefunds,
    dispatchCompletionEmailOnce
} = require("../services/cancellationService");
const {
    HC_UTC_SQL,
    HC_DATE_SQL,
    sanitizeText,
    maskEmail,
    generateCheckoutQrBundle,
    toMoney,
    buildFinancialComputation,
    buildCancellationTimeline
} = require("../utils/cancellationHelpers");

const loadFullRequestForAdmin = async (id) => {
    const [rows] = await db.query(
        `SELECT hc.*,
                ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                ${HC_UTC_SQL("hc.parent_verified_at", "parent_verified_at")},
                ${HC_UTC_SQL("hc.rector_action_at", "rector_action_at")},
                ${HC_UTC_SQL("hc.rejected_at", "rejected_at")},
                ${HC_UTC_SQL("hc.admin_approved_at", "admin_approved_at")},
                ${HC_UTC_SQL("hc.portal_restricted_at", "portal_restricted_at")},
                ${HC_UTC_SQL("hc.finalized_at", "finalized_at")},
                ${HC_UTC_SQL("hc.created_at", "created_at")},
                s.name AS student_name,
                s.email AS student_email,
                s.mobile AS student_mobile,
                s.photo AS student_photo,
                s.college AS student_institute,
                s.course AS student_course,
                s.hostel AS student_hostel,
                s.status AS student_account_status,
                s.admission_status AS student_admission_status,
                rec.name AS rector_name,
                adm.name AS admin_name
         FROM hostel_cancellation_requests hc
         INNER JOIN students s ON s.id = hc.student_id
         LEFT JOIN rectors rec ON rec.id = hc.rector_id
         LEFT JOIN admins adm ON adm.id = hc.admin_id
         WHERE hc.id = ?
         LIMIT 1`,
        [id]
    );
    return rows[0] || null;
};

// GET /api/admin/hostel-cancellation
const getAdminCancellations = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT hc.id,
                    hc.cancellation_code,
                    hc.student_id,
                    hc.hostel_name,
                    hc.room_no,
                    hc.block,
                    hc.bed_no,
                    hc.rector_approval_status,
                    hc.financial_clearance_status,
                    hc.admin_approval_status,
                    hc.security_checkout_status,
                    hc.refund_status,
                    hc.overall_status,
                    hc.final_cancellation_status,
                    hc.approved_refund_amount,
                    ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                    ${HC_UTC_SQL("hc.created_at", "created_at")},
                    s.name AS student_name,
                    s.photo AS student_photo
             FROM hostel_cancellation_requests hc
             INNER JOIN students s ON s.id = hc.student_id
             ORDER BY hc.id DESC`
        );

        return res.json({
            success: true,
            requests: rows.map((r, idx) => ({
                ...r,
                serial_no: idx + 1,
                student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`,
                approved_refund_amount:
                    r.approved_refund_amount !== null ? Number(r.approved_refund_amount) : null
            }))
        });
    } catch (err) {
        console.error("Admin Get Cancellations Error:", err);
        return res.status(500).json({ success: false, message: "Failed to fetch cancellation requests." });
    }
};

// GET /api/admin/hostel-cancellation/:id
const getAdminCancellationById = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
        }

        const reqRow = await loadFullRequestForAdmin(id);
        if (!reqRow) {
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const [[inspRows], [finRows], [chkRows], [refundRows], [logRows]] = await Promise.all([
            db.query(
                `SELECT *,
                        ${HC_UTC_SQL("actual_inspection_at", "actual_inspection_at")},
                        ${HC_UTC_SQL("key_submission_at", "key_submission_at")},
                        ${HC_UTC_SQL("inspection_completed_at", "inspection_completed_at")}
                 FROM hostel_cancellation_inspections
                 WHERE cancellation_id = ?
                 LIMIT 1`,
                [id]
            ),
            db.query(
                `SELECT *, ${HC_UTC_SQL("verified_at", "verified_at")}
                 FROM hostel_cancellation_financials
                 WHERE cancellation_id = ?
                 LIMIT 1`,
                [id]
            ),
            db.query(
                `SELECT id, pass_code, qr_status,
                        ${HC_UTC_SQL("generated_at", "generated_at")},
                        ${HC_UTC_SQL("actual_checkout_at", "actual_checkout_at")},
                        verified_by_security_id, verified_by_security_name,
                        identity_verified, security_remarks
                 FROM hostel_cancellation_checkout
                 WHERE cancellation_id = ?
                 LIMIT 1`,
                [id]
            ),
            db.query(
                `SELECT id, original_payment_id, razorpay_payment_id, razorpay_refund_id,
                        refund_amount_paise, refund_amount, currency, is_test_mode,
                        refund_status, initiated_by_admin_id, failure_reason, attempt_number,
                        ${HC_UTC_SQL("initiated_at", "initiated_at")},
                        ${HC_UTC_SQL("completed_at", "completed_at")}
                 FROM hostel_cancellation_refunds
                 WHERE cancellation_id = ?
                 ORDER BY id DESC`,
                [id]
            ),
            db.query(
                `SELECT id, actor_role, actor_name, event_key, title, description, status_badge, metadata,
                        ${HC_UTC_SQL("created_at", "created_at")}
                 FROM hostel_cancellation_activity_logs
                 WHERE cancellation_id = ?
                 ORDER BY id ASC`,
                [id]
            )
        ]);

        const insp = inspRows[0] || null;
        const savedFinancial = finRows[0] || null;
        const computation = await buildFinancialComputation(db, reqRow.student_id, {
            recommendedDamageCharges: Number(insp?.recommended_damage_charges || 0),
            savedFinancial: savedFinancial || null,
            existingRefundRows: refundRows
        });

        return res.json({
            success: true,
            request: {
                ...reqRow,
                student_identifier: `STU-${String(reqRow.student_id).padStart(4, "0")}`,
                masked_parent_email: maskEmail(reqRow.parent_email),
                inspection: insp
                    ? {
                          room_inspected: Boolean(insp.room_inspected),
                          bed_mattress_inspected: Boolean(insp.bed_mattress_inspected),
                          furniture_inspected: Boolean(insp.furniture_inspected),
                          electrical_inspected: Boolean(insp.electrical_inspected),
                          hostel_property_inspected: Boolean(insp.hostel_property_inspected),
                          belongings_removed: Boolean(insp.belongings_removed),
                          room_condition_verified: Boolean(insp.room_condition_verified),
                          inspection_remarks: insp.inspection_remarks || "",
                          damage_details: insp.damage_details || "",
                          recommended_damage_charges: Number(insp.recommended_damage_charges || 0),
                          actual_inspection_at: insp.actual_inspection_at,
                          key_returned: insp.key_returned === null ? null : Boolean(insp.key_returned),
                          key_submission_at: insp.key_submission_at,
                          key_remarks: insp.key_remarks || "",
                          inspection_completed_at: insp.inspection_completed_at
                      }
                    : null,
                financial: {
                    ...computation,
                    clearance_status: savedFinancial?.clearance_status || reqRow.financial_clearance_status,
                    waiver_remarks: savedFinancial?.waiver_remarks || "",
                    adjustment_remarks: savedFinancial?.adjustment_remarks || "",
                    verified_at: savedFinancial?.verified_at || null
                },
                checkout: chkRows[0] || null,
                refunds: refundRows.map((r) => ({
                    ...r,
                    refund_amount: Number(r.refund_amount || 0),
                    is_test_mode: Boolean(r.is_test_mode)
                })),
                timeline: buildCancellationTimeline(reqRow, insp, savedFinancial, chkRows[0] || null, refundRows),
                activity_logs: logRows
            }
        });
    } catch (err) {
        console.error("Admin Get Cancellation Detail Error:", err);
        return res.status(500).json({ success: false, message: "Failed to load cancellation details." });
    }
};

// POST /api/admin/hostel-cancellation/:id/financial-clearance
const verifyAdminFinancialClearance = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const id = Number(req.params.id || 0);

        await connection.beginTransaction();

        const [reqRows] = await connection.query(
            `SELECT hc.*, insp.recommended_damage_charges
             FROM hostel_cancellation_requests hc
             LEFT JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = hc.id
             WHERE hc.id = ?
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        if (reqRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const reqRow = reqRows[0];
        if (reqRow.rector_approval_status !== "Approved") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Rector approval is required before verifying financial clearance."
            });
        }
        if (reqRow.admin_approval_status === "Approved") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Financial clearance cannot be changed after Admin Final Approval."
            });
        }
        if (reqRow.final_cancellation_status === "Rejected") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Rejected requests cannot undergo financial clearance."
            });
        }

        // Compute real server-side financials directly from MySQL invoices & captured Razorpay payments
        const liveFin = await buildFinancialComputation(connection, reqRow.student_id, {
            recommendedDamageCharges: Number(reqRow.recommended_damage_charges || 0)
        });

        const refundEligiblePayments =
            req.body?.refund_eligible_payments !== undefined
                ? toMoney(req.body.refund_eligible_payments)
                : liveFin.refund_eligible_payments;
        const securityDeposit =
            req.body?.security_deposit !== undefined
                ? toMoney(req.body.security_deposit)
                : liveFin.security_deposit;
        const pendingElectricityCharges =
            req.body?.pending_electricity_charges !== undefined
                ? toMoney(req.body.pending_electricity_charges)
                : liveFin.pending_electricity_charges;
        const damageCharges =
            req.body?.damage_charges !== undefined
                ? toMoney(req.body.damage_charges)
                : Number(reqRow.recommended_damage_charges || 0);
        const otherDeductions =
            req.body?.other_deductions !== undefined ? toMoney(req.body.other_deductions) : 0;

        const duesWaived = Boolean(req.body?.dues_waived);
        const adjustmentRemarks = sanitizeText(req.body?.adjustment_remarks, 500);
        const waiverRemarks = sanitizeText(req.body?.waiver_remarks, 500);

        if (
            refundEligiblePayments < 0 ||
            securityDeposit < 0 ||
            pendingElectricityCharges < 0 ||
            damageCharges < 0 ||
            otherDeductions < 0
        ) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Financial figures and deductions cannot be negative."
            });
        }

        if (refundEligiblePayments > liveFin.max_razorpay_refundable) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: `Refund-eligible pool (₹${refundEligiblePayments.toLocaleString(
                    "en-IN"
                )}) cannot exceed remaining Razorpay refundable balance (₹${liveFin.max_razorpay_refundable.toLocaleString(
                    "en-IN"
                )}).`
            });
        }

        if ((otherDeductions > 0 || duesWaived) && (!adjustmentRemarks && !waiverRemarks)) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Mandatory remarks are required for deductions adjustments or dues waiver."
            });
        }

        const effectiveDues = duesWaived
            ? 0
            : toMoney(liveFin.pending_hostel_fees + pendingElectricityCharges);
        const totalDeductions = toMoney(effectiveDues + damageCharges + otherDeductions);

        const calculatedRefundable = toMoney(
            Math.max(0, Math.min(liveFin.max_razorpay_refundable, refundEligiblePayments - totalDeductions))
        );

        let finalRefundable = calculatedRefundable;
        if (req.body?.final_refundable_amount !== undefined) {
            const requestedFinal = toMoney(req.body.final_refundable_amount);
            if (requestedFinal < 0) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Final refundable amount cannot be negative."
                });
            }
            if (requestedFinal > liveFin.max_razorpay_refundable) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: `Refund amount cannot exceed remaining Razorpay payment balance (₹${liveFin.max_razorpay_refundable}).`
                });
            }
            if (requestedFinal !== calculatedRefundable && !adjustmentRemarks) {
                await connection.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Mandatory remarks are required when overriding calculated refundable amount."
                });
            }
            finalRefundable = requestedFinal;
        }

        const unwaivedDuesRemain = !duesWaived && toMoney(liveFin.pending_hostel_fees + pendingElectricityCharges) > 0;
        const clearanceStatus = unwaivedDuesRemain ? "Pending Dues" : "Verified";

        await connection.query(
            `INSERT INTO hostel_cancellation_financials (
                cancellation_id,
                verified_by_admin_id,
                total_hostel_fees,
                total_fees_paid,
                refund_eligible_payments,
                security_deposit,
                pending_hostel_fees,
                pending_electricity_charges,
                damage_charges,
                other_deductions,
                total_deductions,
                max_razorpay_refundable,
                calculated_refundable_amount,
                final_refundable_amount,
                dues_waived,
                waiver_remarks,
                adjustment_remarks,
                clearance_status,
                verified_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                verified_by_admin_id = VALUES(verified_by_admin_id),
                total_hostel_fees = VALUES(total_hostel_fees),
                total_fees_paid = VALUES(total_fees_paid),
                refund_eligible_payments = VALUES(refund_eligible_payments),
                security_deposit = VALUES(security_deposit),
                pending_hostel_fees = VALUES(pending_hostel_fees),
                pending_electricity_charges = VALUES(pending_electricity_charges),
                damage_charges = VALUES(damage_charges),
                other_deductions = VALUES(other_deductions),
                total_deductions = VALUES(total_deductions),
                max_razorpay_refundable = VALUES(max_razorpay_refundable),
                calculated_refundable_amount = VALUES(calculated_refundable_amount),
                final_refundable_amount = VALUES(final_refundable_amount),
                dues_waived = VALUES(dues_waived),
                waiver_remarks = VALUES(waiver_remarks),
                adjustment_remarks = VALUES(adjustment_remarks),
                clearance_status = VALUES(clearance_status),
                verified_at = VALUES(verified_at)`,
            [
                id,
                req.admin.id,
                liveFin.total_hostel_fees,
                liveFin.total_fees_paid,
                refundEligiblePayments,
                securityDeposit,
                liveFin.pending_hostel_fees,
                pendingElectricityCharges,
                damageCharges,
                otherDeductions,
                totalDeductions,
                liveFin.max_razorpay_refundable,
                calculatedRefundable,
                finalRefundable,
                duesWaived ? 1 : 0,
                waiverRemarks || null,
                adjustmentRemarks || null,
                clearanceStatus,
                clearanceStatus === "Verified" ? new Date() : null
            ]
        );

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET financial_clearance_status = ?,
                 approved_refund_amount = ?
             WHERE id = ?`,
            [clearanceStatus, finalRefundable, id]
        );

        // Mirror audit record into fee_audit_logs for accounting traceability
        await connection.query(
            `INSERT INTO fee_audit_logs (action, entity_type, entity_id, performed_by, admin_id, details)
             VALUES (?, 'hostel_cancellation', ?, ?, ?, ?)`,
            [
                `CANCELLATION_FINANCIAL_${clearanceStatus.toUpperCase().replace(/\s+/g, "_")}`,
                id,
                req.admin.name,
                req.admin.id,
                JSON.stringify({
                    cancellation_code: reqRow.cancellation_code,
                    final_refundable_amount: finalRefundable,
                    total_deductions: totalDeductions,
                    dues_waived: duesWaived,
                    remarks: adjustmentRemarks || waiverRemarks || null
                })
            ]
        ).catch(() => {});

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "admin",
            actorId: req.admin.id,
            actorName: req.admin.name,
            eventKey: `financial_clearance_${Date.now()}`,
            title:
                clearanceStatus === "Verified"
                    ? "Financial Clearance Verified"
                    : "Pending Dues Detected",
            description:
                clearanceStatus === "Verified"
                    ? `Approved refundable settlement: ₹${finalRefundable.toLocaleString(
                          "en-IN"
                      )} (Total deductions: ₹${totalDeductions.toLocaleString("en-IN")}).`
                    : `Pending dues of ₹${toMoney(
                          liveFin.pending_hostel_fees + pendingElectricityCharges
                      ).toLocaleString("en-IN")} must be paid or waived with remarks before approval.`,
            statusBadge: clearanceStatus,
            deduplicate: false
        });

        await connection.commit();

        return res.json({
            success: true,
            clearance_status: clearanceStatus,
            final_refundable_amount: finalRefundable,
            message:
                clearanceStatus === "Verified"
                    ? "Financial clearance verified. You may now approve final hostel checkout."
                    : "Outstanding dues remain. Settle dues or record an authorized waiver before final approval."
        });
    } catch (err) {
        await connection.rollback();
        console.error("Verify Financial Clearance Error:", err);
        return res.status(500).json({ success: false, message: "Failed to save financial verification." });
    } finally {
        connection.release();
    }
};

// POST /api/admin/hostel-cancellation/:id/approve
const approveAdminFinalCheckout = async (req, res) => {
    const connection = await db.getConnection();
    let emailPayload = null;

    try {
        const id = Number(req.params.id || 0);
        const adminRemarks = sanitizeText(req.body?.admin_remarks, 500);

        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT hc.*, s.name AS student_name, s.email AS student_email, fin.final_refundable_amount
             FROM hostel_cancellation_requests hc
             INNER JOIN students s ON s.id = hc.student_id
             LEFT JOIN hostel_cancellation_financials fin ON fin.cancellation_id = hc.id
             WHERE hc.id = ?
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const reqRow = rows[0];
        if (reqRow.final_cancellation_status !== "In Progress") {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "This cancellation request is already closed." });
        }
        if (reqRow.rector_approval_status !== "Approved" || reqRow.room_inspection_status !== "Completed" || reqRow.key_submission_status !== "Submitted") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Rector approval, room inspection, and key submission must be completed first."
            });
        }
        if (reqRow.financial_clearance_status !== "Verified") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Verify Financial Clearance (with no unwaived pending dues) before final approval."
            });
        }
        if (reqRow.admin_approval_status === "Approved") {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Final checkout has already been approved for this request."
            });
        }

        const qrBundle = generateCheckoutQrBundle(id, reqRow.cancellation_code);
        const approvedRefundAmount = toMoney(
            reqRow.final_refundable_amount !== null
                ? reqRow.final_refundable_amount
                : reqRow.approved_refund_amount || 0
        );

        await connection.query(
            `INSERT INTO hostel_cancellation_checkout (
                cancellation_id,
                pass_code,
                qr_token_hash,
                qr_token_encrypted,
                qr_status,
                generated_at
             ) VALUES (?, ?, ?, ?, 'Active', UTC_TIMESTAMP())
             ON DUPLICATE KEY UPDATE
                pass_code = VALUES(pass_code),
                qr_token_hash = VALUES(qr_token_hash),
                qr_token_encrypted = VALUES(qr_token_encrypted),
                qr_status = 'Active',
                generated_at = UTC_TIMESTAMP()`,
            [id, qrBundle.passCode, qrBundle.tokenHash, qrBundle.tokenEncrypted]
        );

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET admin_approval_status = 'Approved',
                 overall_status = 'Awaiting Final Checkout',
                 security_checkout_status = 'Awaiting Checkout',
                 refund_status = CASE WHEN ? <= 0 THEN 'Not Required' ELSE 'Not Initiated' END,
                 admin_id = ?,
                 admin_approved_at = UTC_TIMESTAMP(),
                 admin_remarks = ?,
                 approved_refund_amount = ?,
                 portal_restricted_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [approvedRefundAmount, req.admin.id, adminRemarks || null, approvedRefundAmount, id]
        );

        // Restrict student portal ONLY (do NOT deactivate login until checkout + refund finish)
        await connection.query(
            `UPDATE students
             SET portal_restricted = 1,
                 admission_status = 'Pending Cancellation'
             WHERE id = ?`,
            [reqRow.student_id]
        );

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "admin",
            actorId: req.admin.id,
            actorName: req.admin.name,
            eventKey: "admin_approved",
            title: "Admin Final Approval Granted",
            description: `Approved final checkout pass ${qrBundle.passCode} (Refund settlement: ₹${approvedRefundAmount.toLocaleString(
                "en-IN"
            )}). Student portal restricted to Hostel Cancellation.`,
            statusBadge: "Awaiting Final Checkout"
        });

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "system",
            eventKey: "checkout_qr_generated",
            title: "Final Checkout QR Pass Generated",
            description: `Single-use checkout QR (${qrBundle.passCode}) issued for Security gate verification.`,
            statusBadge: "Active"
        });

        await insertStudentCancellationNotification(
            connection,
            reqRow.student_id,
            `Final Checkout Approved (${reqRow.cancellation_code})`,
            `Your final checkout QR pass (${qrBundle.passCode}) is ready on the Hostel Cancellation page. Present it to Security when exiting.`
        );

        await connection.commit();

        emailPayload = {
            studentName: reqRow.student_name,
            studentEmail: reqRow.student_email,
            cancellationCode: reqRow.cancellation_code,
            hostelName: reqRow.hostel_name,
            roomNo: reqRow.room_no,
            expectedLeavingDate: reqRow.expected_leaving_date,
            passCode: qrBundle.passCode,
            approvedRefundAmount
        };
    } catch (err) {
        await connection.rollback();
        console.error("Approve Admin Final Checkout Error:", err);
        return res.status(500).json({ success: false, message: "Failed to approve final checkout." });
    } finally {
        connection.release();
    }

    if (emailPayload) {
        await sendFinalApprovalCheckoutEmail(emailPayload).catch((e) =>
            console.warn("Final approval email warning:", e.message)
        );
    }

    return res.json({
        success: true,
        message: "Final checkout approved, QR pass generated, and student portal restricted."
    });
};

// POST /api/admin/hostel-cancellation/:id/reject
const rejectAdminCancellation = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const id = Number(req.params.id || 0);
        const rejectionReason = sanitizeText(req.body?.rejection_reason, 500);
        if (!rejectionReason || rejectionReason.length < 5) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is mandatory (at least 5 characters)."
            });
        }

        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1 FOR UPDATE`,
            [id]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const reqRow = rows[0];
        if (reqRow.final_cancellation_status !== "In Progress") {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "Completed or already rejected requests cannot be rejected." });
        }
        if (reqRow.security_checkout_status === "Completed") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Cannot reject after Security final hostel checkout is already completed."
            });
        }

        await connection.query(
            `UPDATE hostel_cancellation_checkout
             SET qr_status = 'Revoked'
             WHERE cancellation_id = ? AND qr_status = 'Active'`,
            [id]
        );

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET admin_approval_status = 'Rejected',
                 overall_status = 'Admin Rejected',
                 final_cancellation_status = 'Rejected',
                 admin_id = ?,
                 rejection_reason = ?,
                 rejected_by_role = 'admin',
                 rejected_by_id = ?,
                 rejected_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [req.admin.id, rejectionReason, req.admin.id, id]
        );

        await connection.query(
            `UPDATE students
             SET admission_status = 'Active',
                 portal_restricted = 0
             WHERE id = ?`,
            [reqRow.student_id]
        );

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "admin",
            actorId: req.admin.id,
            actorName: req.admin.name,
            eventKey: "admin_rejected",
            title: "Admin Rejected Request",
            description: `Rejected by ${req.admin.name}: ${rejectionReason}`,
            statusBadge: "Admin Rejected"
        });

        await insertStudentCancellationNotification(
            connection,
            reqRow.student_id,
            `Hostel Cancellation Rejected (${reqRow.cancellation_code})`,
            `Your cancellation request ${reqRow.cancellation_code} was rejected by Admin. Reason: ${rejectionReason}.`
        );

        await connection.commit();
        return res.json({
            success: true,
            message: `Cancellation request ${reqRow.cancellation_code} rejected.`
        });
    } catch (err) {
        await connection.rollback();
        console.error("Reject Admin Cancellation Error:", err);
        return res.status(500).json({ success: false, message: "Failed to reject cancellation request." });
    } finally {
        connection.release();
    }
};

// POST /api/admin/hostel-cancellation/:id/refund
const initiateAdminTestRefund = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        const result = await executeRazorpayTestRefund({
            cancellationId: id,
            adminId: req.admin.id
        });
        return res.status(result.statusCode || (result.success ? 200 : 400)).json(result);
    } catch (err) {
        console.error("Initiate Admin Test Refund Error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            code: err.code || "REFUND_ERROR",
            message: err.message || "Unable to initiate Razorpay Test Mode refund."
        });
    }
};

// POST /api/admin/hostel-cancellation/:id/refund/verify
const verifyAdminTestRefundStatus = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        const result = await reconcileCancellationRefunds(id);
        return res.status(result.statusCode || 200).json({
            success: true,
            ...result,
            message: `Refund status reconciled: ${result.refund_status}`
        });
    } catch (err) {
        console.error("Verify Admin Test Refund Error:", err);
        return res.status(err.statusCode || 500).json({
            success: false,
            message: err.message || "Failed to verify refund status with Razorpay."
        });
    }
};

// POST /api/admin/hostel-cancellation/:id/email/retry
const retryCompletionEmail = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        const result = await dispatchCompletionEmailOnce(id);
        if (result.skipped) {
            return res.json({ success: true, message: result.reason });
        }
        return res.status(result.success ? 200 : 502).json({
            success: Boolean(result.success),
            message: result.success
                ? "Final completion and best wishes email delivered."
                : result.message || "Email delivery retry failed."
        });
    } catch (err) {
        return res.status(500).json({ success: false, message: err.message });
    }
};

module.exports = {
    getAdminCancellations,
    getAdminCancellationById,
    verifyAdminFinancialClearance,
    approveAdminFinalCheckout,
    rejectAdminCancellation,
    initiateAdminTestRefund,
    verifyAdminTestRefundStatus,
    retryCompletionEmail
};
