const operations = require("../operations/adminCancellationController");
const db = require("../config/database");
const { sendFinalApprovalCheckoutEmail } = require("../services/cancellationEmailService");
const {
  recordCancellationActivity,
  insertStudentCancellationNotification,
  completeZeroRefundCancellation,
  executeRazorpayTestRefund,
  reconcileCancellationRefunds,
  dispatchCompletionEmailOnce,
} = require("../services/cancellationService");
const {
  sanitizeText,
  maskEmail,
  generateCheckoutQrBundle,
  toMoney,
  buildFinancialComputation,
  isFiveItemInspectionComplete,
  formatInspectionPayload,
  fetchCancellationInspection,
  buildCancellationTimeline,
} = require("../utils/cancellationHelpers");

const loadFullRequestForAdmin = async (id) => {
  const [rows] = await db.run(operations.readHostelCancellationRequests1, [id]);
  return rows[0] || null;
};

// GET /api/admin/hostel-cancellation
const getAdminCancellations = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readHostelCancellationRequests2, []);

    return res.json({
      success: true,
      requests: rows.map((r, idx) => ({
        ...r,
        serial_no: idx + 1,
        student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`,
        approved_refund_amount: r.approved_refund_amount !== null ? Number(r.approved_refund_amount) : null,
      })),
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

    const [insp, [finRows], [chkRows], [refundRows], [logRows]] = await Promise.all([
      fetchCancellationInspection(db, id),
      db.run(operations.readHostelCancellationFinancials1, [id]),
      db.run(operations.readHostelCancellationCheckout1, [id]),
      db.run(operations.readHostelCancellationRefunds1, [id]),
      db.run(operations.readHostelCancellationActivityLogs1, [id]),
    ]);

    const savedFinancial = finRows[0] || null;
    const computation = await buildFinancialComputation(db, reqRow.student_id, {
      savedFinancial: savedFinancial || null,
      existingRefundRows: refundRows,
    });

    return res.json({
      success: true,
      request: {
        ...reqRow,
        student_identifier: `STU-${String(reqRow.student_id).padStart(4, "0")}`,
        masked_parent_email: maskEmail(reqRow.parent_email),
        inspection: formatInspectionPayload(insp),
        financial: {
          ...computation,
          clearance_status: savedFinancial?.clearance_status || reqRow.financial_clearance_status,
          verified_at: savedFinancial?.verified_at || null,
          is_verified: Boolean(savedFinancial?.verified_at && savedFinancial?.clearance_status === "Verified"),
        },
        checkout: chkRows[0] || null,
        refunds: refundRows.map((r) => ({
          ...r,
          refund_amount: Number(r.refund_amount || 0),
          is_test_mode: Boolean(r.is_test_mode),
        })),
        timeline: buildCancellationTimeline(reqRow, insp, savedFinancial, chkRows[0] || null, refundRows),
        activity_logs: logRows,
      },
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

    const [reqRows] = await connection.run(operations.readHostelCancellationRequests3, [id]);

    if (reqRows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = reqRows[0];
    if (reqRow.rector_approval_status !== "Approved") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Rector approval is required before verifying financial clearance.",
      });
    }
    if (reqRow.admin_approval_status === "Approved") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Financial clearance cannot be changed after Admin Final Approval.",
      });
    }
    if (reqRow.final_cancellation_status === "Rejected") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Rejected requests cannot undergo financial clearance.",
      });
    }

    const [existingFinRows] = await connection.run(operations.readHostelCancellationFinancials2, [id]);
    const existingFinancial = existingFinRows[0] || null;

    // Compute real server-side financials directly from MongoDB invoices & captured Razorpay payments
    const liveFin = await buildFinancialComputation(connection, reqRow.student_id, {
      savedFinancial: existingFinancial,
    });

    const parseRequiredMoney = (rawVal, label) => {
      if (rawVal === undefined || rawVal === null || String(rawVal).trim() === "") {
        return { error: `${label} is required (enter 0 if not applicable).` };
      }
      const parsed = Number(rawVal);
      if (!Number.isFinite(parsed) || parsed < 0) {
        return { error: `${label} must be a valid non-negative number.` };
      }
      return { value: toMoney(parsed) };
    };

    const eligRes = parseRequiredMoney(req.body?.refund_eligible_payments, "Refund-Eligible Payments");
    const secDepRes = parseRequiredMoney(req.body?.security_deposit, "Security Deposit Included");
    const elecRes = parseRequiredMoney(req.body?.pending_electricity_charges, "Pending Electricity Charges");
    const dmgRes = parseRequiredMoney(req.body?.damage_charges, "Damage Charges");
    const otherRes = parseRequiredMoney(req.body?.other_deductions, "Other Deductions");

    const firstInputError = [eligRes, secDepRes, elecRes, dmgRes, otherRes].find((r) => r.error)?.error;
    if (firstInputError) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: firstInputError });
    }

    const refundEligiblePayments = eligRes.value;
    const securityDeposit = secDepRes.value;
    const pendingElectricityCharges = elecRes.value;
    const damageCharges = dmgRes.value;
    const otherDeductions = otherRes.value;

    if (securityDeposit > refundEligiblePayments) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Security Deposit Included cannot exceed Refund-Eligible Payments.",
      });
    }

    if (refundEligiblePayments > liveFin.max_razorpay_refundable) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: `Refund-Eligible Payments (₹${refundEligiblePayments.toLocaleString(
          "en-IN",
        )}) cannot exceed Remaining Refundable Cap (₹${liveFin.max_razorpay_refundable.toLocaleString(
          "en-IN",
        )}).`,
      });
    }

    const eligiblePaise = Math.round(refundEligiblePayments * 100);
    const totalDeductionsPaise = Math.round(
      (liveFin.pending_hostel_fees + pendingElectricityCharges + damageCharges + otherDeductions) * 100,
    );
    const totalDeductions = toMoney(totalDeductionsPaise / 100);
    const outstandingDuesPaise = Math.max(0, totalDeductionsPaise - eligiblePaise);
    const outstandingDues = toMoney(outstandingDuesPaise / 100);

    const calculatedRefundable =
      outstandingDuesPaise > 0
        ? 0
        : toMoney(Math.min(liveFin.max_razorpay_refundable, (eligiblePaise - totalDeductionsPaise) / 100));
    const finalRefundable = calculatedRefundable;

    const clearanceStatus = outstandingDuesPaise > 0 ? "Pending Dues" : "Verified";

    await connection.run(operations.createHostelCancellationFinancials1, [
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
      clearanceStatus,
      clearanceStatus === "Verified" ? new Date() : null,
    ]);

    await connection.run(operations.updateHostelCancellationRequests1, [clearanceStatus, finalRefundable, id]);

    // Mirror audit record into fee_audit_logs for accounting traceability
    await connection
      .run(operations.createFeeAuditLogs1, [
        `CANCELLATION_FINANCIAL_${clearanceStatus.toUpperCase().replace(/\s+/g, "_")}`,
        id,
        req.admin.name,
        req.admin.id,
        JSON.stringify({
          cancellation_code: reqRow.cancellation_code,
          final_refundable_amount: finalRefundable,
          total_deductions: totalDeductions,
          outstanding_dues: outstandingDues,
        }),
      ])

      .catch(() => {});

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "admin",
      actorId: req.admin.id,
      actorName: req.admin.name,
      eventKey: `financial_clearance_${Date.now()}`,
      title: clearanceStatus === "Verified" ? "Financial Clearance Verified" : "Pending Dues Detected",
      description:
        clearanceStatus === "Verified"
          ? `Approved refundable settlement: ₹${finalRefundable.toLocaleString(
              "en-IN",
            )} (Total deductions: ₹${totalDeductions.toLocaleString("en-IN")}).`
          : `Deductions exceed refund-eligible payments. Outstanding dues of ₹${outstandingDues.toLocaleString(
              "en-IN",
            )} must be resolved before final approval.`,
      statusBadge: clearanceStatus,
      deduplicate: false,
    });

    await connection.commit();

    return res.json({
      success: true,
      clearance_status: clearanceStatus,
      final_refundable_amount: finalRefundable,
      outstanding_dues: outstandingDues,
      message:
        clearanceStatus === "Verified"
          ? "Financial clearance verified. You may now approve final hostel checkout."
          : `Outstanding dues of ₹${outstandingDues.toLocaleString("en-IN")} remain. Resolve dues before approving final checkout.`,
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

    const [rows] = await connection.run(operations.readHostelCancellationRequests4, [id]);

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = rows[0];
    if (reqRow.final_cancellation_status !== "In Progress") {
      await connection.rollback();
      return res.status(400).json({ success: false, message: "This cancellation request is already closed." });
    }
    const insp = await fetchCancellationInspection(connection, id, { forUpdate: true });

    if (
      reqRow.rector_approval_status !== "Approved" ||
      reqRow.room_inspection_status !== "Completed" ||
      !isFiveItemInspectionComplete(insp)
    ) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message:
          "Rector approval and all 5 room inspection items (including room key submission) must be completed first.",
      });
    }
    if (reqRow.financial_clearance_status !== "Verified") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Verify Financial Clearance (with no unwaived pending dues) before final approval.",
      });
    }
    if (reqRow.admin_approval_status === "Approved") {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: "Final checkout has already been approved for this request.",
      });
    }

    const qrBundle = generateCheckoutQrBundle(id, reqRow.cancellation_code);
    const approvedRefundAmount = toMoney(
      reqRow.final_refundable_amount !== null
        ? reqRow.final_refundable_amount
        : reqRow.approved_refund_amount || 0,
    );

    await connection.run(operations.createHostelCancellationCheckout1, [
      id,
      qrBundle.passCode,
      qrBundle.tokenHash,
      qrBundle.tokenEncrypted,
    ]);

    await connection.run(operations.updateHostelCancellationRequests2, [
      approvedRefundAmount,
      req.admin.id,
      adminRemarks || null,
      approvedRefundAmount,
      id,
    ]);

    // Restrict student portal ONLY (do NOT deactivate login until checkout + refund finish)
    await connection.run(operations.updateStudents1, [reqRow.student_id]);

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "admin",
      actorId: req.admin.id,
      actorName: req.admin.name,
      eventKey: "admin_approved",
      title: "Admin Final Approval Granted",
      description: `Approved final checkout pass ${qrBundle.passCode} (Refund settlement: ₹${approvedRefundAmount.toLocaleString(
        "en-IN",
      )}). Student portal restricted to Hostel Cancellation.`,
      statusBadge: "Awaiting Final Checkout",
    });

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "system",
      eventKey: "checkout_qr_generated",
      title: "Final Checkout QR Pass Generated",
      description: `Single-use checkout QR (${qrBundle.passCode}) issued for Security gate verification.`,
      statusBadge: "Active",
    });

    await insertStudentCancellationNotification(
      connection,
      reqRow.student_id,
      `Final Checkout Approved (${reqRow.cancellation_code})`,
      `Your final checkout QR pass (${qrBundle.passCode}) is ready on the Hostel Cancellation page. Present it to Security when exiting.`,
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
      approvedRefundAmount,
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
      console.warn("Final approval email warning:", e.message),
    );
  }

  return res.json({
    success: true,
    message: "Final checkout approved, QR pass generated, and student portal restricted.",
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
        message: "Rejection reason is mandatory (at least 5 characters).",
      });
    }

    await connection.beginTransaction();

    const [rows] = await connection.run(operations.readHostelCancellationRequests5, [id]);
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = rows[0];
    if (reqRow.final_cancellation_status !== "In Progress") {
      await connection.rollback();
      return res
        .status(400)
        .json({ success: false, message: "Completed or already rejected requests cannot be rejected." });
    }
    if (reqRow.security_checkout_status === "Completed") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Cannot reject after Security final hostel checkout is already completed.",
      });
    }

    await connection.run(operations.updateHostelCancellationCheckout1, [id]);

    await connection.run(operations.updateHostelCancellationRequests3, [
      req.admin.id,
      rejectionReason,
      req.admin.id,
      id,
    ]);

    await connection.run(operations.updateStudents2, [reqRow.student_id]);

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "admin",
      actorId: req.admin.id,
      actorName: req.admin.name,
      eventKey: "admin_rejected",
      title: "Admin Rejected Request",
      description: `Rejected by ${req.admin.name}: ${rejectionReason}`,
      statusBadge: "Admin Rejected",
    });

    await insertStudentCancellationNotification(
      connection,
      reqRow.student_id,
      `Hostel Cancellation Rejected (${reqRow.cancellation_code})`,
      `Your cancellation request ${reqRow.cancellation_code} was rejected by Admin. Reason: ${rejectionReason}.`,
    );

    await connection.commit();
    return res.json({
      success: true,
      message: `Cancellation request ${reqRow.cancellation_code} rejected.`,
    });
  } catch (err) {
    await connection.rollback();
    console.error("Reject Admin Cancellation Error:", err);
    return res.status(500).json({ success: false, message: "Failed to reject cancellation request." });
  } finally {
    connection.release();
  }
};

// POST /api/admin/hostel-cancellation/:id/complete
const completeAdminZeroRefundCancellation = async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    const result = await completeZeroRefundCancellation({
      cancellationId: id,
      adminId: req.admin.id,
    });
    return res.status(result.statusCode || (result.success ? 200 : 400)).json(result);
  } catch (err) {
    console.error("Complete Zero-Refund Cancellation Error:", err);
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || "Unable to complete hostel cancellation.",
    });
  }
};

// POST /api/admin/hostel-cancellation/:id/refund
const initiateAdminTestRefund = async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    const result = await executeRazorpayTestRefund({
      cancellationId: id,
      adminId: req.admin.id,
    });
    return res.status(result.statusCode || (result.success ? 200 : 400)).json(result);
  } catch (err) {
    console.error("Initiate Admin Refund Error:", err);
    return res.status(err.statusCode || 500).json({
      success: false,
      code: err.code || "REFUND_ERROR",
      message: err.message || "Unable to initiate Razorpay refund.",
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
      message: `Refund status reconciled: ${result.refund_status}`,
    });
  } catch (err) {
    console.error("Verify Admin Test Refund Error:", err);
    return res.status(err.statusCode || 500).json({
      success: false,
      message: err.message || "Failed to verify refund status with Razorpay.",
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
        : result.message || "Email delivery retry failed.",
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
  completeAdminZeroRefundCancellation,
  initiateAdminTestRefund,
  verifyAdminTestRefundStatus,
  retryCompletionEmail,
};
