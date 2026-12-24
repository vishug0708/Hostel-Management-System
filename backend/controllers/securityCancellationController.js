const operations = require("../operations/securityCancellationController");
const db = require("../config/database");
const {
  recordCancellationActivity,
  insertStudentCancellationNotification,
} = require("../services/cancellationService");
const {
  doesHostelMatch,
  extractCheckoutTokenFromInput,
  hashQrToken,
  sanitizeText,
} = require("../utils/cancellationHelpers");

const lookupCheckoutByTokenHash = async (executor, tokenHash, { forUpdate = false } = {}) => {
  const [rows] = await executor.run(operations.readHostelCancellationCheckout3, [tokenHash]);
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
        message: "Scan a Final Checkout QR code or enter the token manually.",
      });
    }

    const tokenHash = hashQrToken(cleanToken);
    const record = await lookupCheckoutByTokenHash(db, tokenHash);

    if (!record) {
      return res.status(404).json({
        success: false,
        allowed: false,
        message: "Invalid Final Checkout QR code. Pass not found.",
      });
    }

    if (!doesHostelMatch(req.security?.hostel_name, record.hostel_name)) {
      return res.status(403).json({
        success: false,
        allowed: false,
        message: `Access denied. This checkout pass belongs to ${record.hostel_name}.`,
      });
    }

    const formatted = {
      ...record,
      student_identifier: `STU-${String(record.student_id).padStart(4, "0")}`,
      verified_token: cleanToken,
    };

    if (record.qr_status === "Revoked" || record.final_cancellation_status === "Rejected") {
      return res.status(400).json({
        success: false,
        allowed: false,
        message: "This Final Checkout QR pass has been revoked.",
        checkout: formatted,
      });
    }

    if (record.qr_status === "Used" || record.security_checkout_status === "Completed") {
      return res.status(409).json({
        success: false,
        allowed: false,
        message: "Duplicate scan rejected: Final Hostel Checkout is already completed.",
        checkout: formatted,
      });
    }

    if (record.admin_approval_status !== "Approved" || record.financial_clearance_status !== "Verified") {
      return res.status(400).json({
        success: false,
        allowed: false,
        message: "Cancellation request has not completed Admin final approval.",
        checkout: formatted,
      });
    }

    return res.json({
      success: true,
      allowed: true,
      message: "Final Checkout QR verified. Confirm student identity before completing checkout.",
      checkout: formatted,
    });
  } catch (err) {
    console.error("Verify Checkout QR Error:", err);
    return res.status(500).json({
      success: false,
      allowed: false,
      message: "Unable to verify Final Checkout QR pass.",
      error: err.message,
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
        message: "Please verify student photo and identity before confirming final checkout.",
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
        message: "Access denied. This checkout pass belongs to another hostel.",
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
        message: "Final checkout has already been completed for this pass.",
      });
    }

    if (record.admin_approval_status !== "Approved" || record.financial_clearance_status !== "Verified") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Required Admin & financial approvals are incomplete.",
      });
    }

    // Single-use QR invalidation + server-generated timestamp
    await connection.run(operations.updateHostelCancellationCheckout2, [
      req.security.id,
      req.security.name,
      securityRemarks || null,
      record.checkout_id,
    ]);

    const nextOverallStatus =
      Number(record.approved_refund_amount || 0) > 0 ? "Refund Pending" : "Checkout Completed";

    await connection.run(operations.updateHostelCancellationRequests7, [
      nextOverallStatus,
      record.cancellation_id,
    ]);

    await recordCancellationActivity(connection, {
      cancellationId: record.cancellation_id,
      actorRole: "security",
      actorId: req.security.id,
      actorName: req.security.name,
      eventKey: "security_checkout_completed",
      title: "Final Hostel Checkout Completed",
      description: `Security officer ${req.security.name} verified student identity & completed final exit (${record.pass_code}).`,
      statusBadge: "Checkout Completed",
    });

    await insertStudentCancellationNotification(
      connection,
      record.student_id,
      `Final Hostel Checkout Completed (${record.cancellation_code})`,
      `Security completed your final hostel exit on pass ${record.pass_code}. Admin can now process your final refund settlement.`,
    );

    await connection.commit();

    return res.json({
      success: true,
      message: `Final hostel checkout confirmed for ${record.student_name} (${record.cancellation_code}).`,
      checkout_at: new Date().toISOString(),
      cancellation_code: record.cancellation_code,
    });
  } catch (err) {
    await connection.rollback();
    console.error("Confirm Final Checkout Error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to confirm final hostel checkout.",
      error: err.message,
    });
  } finally {
    connection.release();
  }
};

// GET /api/security/hostel-checkout/history
const getSecurityCheckoutHistory = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readHostelCancellationCheckout4, []);

    const filtered = rows
      .filter((row) => doesHostelMatch(req.security?.hostel_name, row.hostel_name))
      .map((r) => ({
        ...r,
        student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`,
      }));

    return res.json({
      success: true,
      records: filtered,
    });
  } catch (err) {
    console.error("Security Checkout History Error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch final hostel checkout history.",
    });
  }
};

module.exports = {
  verifyCheckoutQr,
  confirmFinalCheckout,
  getSecurityCheckoutHistory,
};
