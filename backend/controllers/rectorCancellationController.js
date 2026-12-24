const operations = require("../operations/rectorCancellationController");
const db = require("../config/database");
const {
  recordCancellationActivity,
  insertStudentCancellationNotification,
} = require("../services/cancellationService");
const {
  doesHostelMatch,
  sanitizeText,
  maskEmail,
  isFiveItemInspectionComplete,
  formatInspectionPayload,
  fetchCancellationInspection,
  upsertCancellationInspection,
  buildCancellationTimeline,
} = require("../utils/cancellationHelpers");

const loadCancellationForRector = async (id) => {
  const [rows] = await db.run(operations.readHostelCancellationRequests6, [id]);
  return rows[0] || null;
};

// GET /api/rector/hostel-cancellation
const getRectorCancellations = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readHostelCancellationRequests7, []);

    const filtered = rows.filter((row) => doesHostelMatch(req.rector?.hostel, row.hostel_name));

    return res.json({
      success: true,
      requests: filtered.map((r, idx) => ({
        ...r,
        serial_no: idx + 1,
        student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`,
      })),
    });
  } catch (err) {
    console.error("Rector Get Cancellations Error:", err);
    return res.status(500).json({ success: false, message: "Failed to load cancellation requests." });
  }
};

// GET /api/rector/hostel-cancellation/:id
const getRectorCancellationById = async (req, res) => {
  try {
    const id = Number(req.params.id || 0);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
    }

    const reqRow = await loadCancellationForRector(id);
    if (!reqRow) {
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
      return res.status(403).json({
        success: false,
        message: "Access denied. This student belongs to another hostel assignment.",
      });
    }

    const [insp, [finRows], [chkRows], [refundRows], [logRows]] = await Promise.all([
      fetchCancellationInspection(db, id),
      db.run(operations.readHostelCancellationFinancials3, [id]),
      db.run(operations.readHostelCancellationCheckout2, [id]),
      db.run(operations.readHostelCancellationRefunds2, [id]),
      db.run(operations.readHostelCancellationActivityLogs3, [id]),
    ]);

    return res.json({
      success: true,
      request: {
        ...reqRow,
        student_identifier: `STU-${String(reqRow.student_id).padStart(4, "0")}`,
        masked_parent_email: maskEmail(reqRow.parent_email),
        inspection: formatInspectionPayload(insp),
        timeline: buildCancellationTimeline(reqRow, insp, finRows[0] || null, chkRows[0] || null, refundRows),
        activity_logs: logRows,
      },
    });
  } catch (err) {
    console.error("Rector Cancellation Detail Error:", err);
    return res.status(500).json({ success: false, message: "Failed to load cancellation details." });
  }
};

// POST /api/rector/hostel-cancellation/:id/inspection
// Unified 5-item room inspection + room key submission endpoint
const saveRectorRoomInspection = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const id = Number(req.params.id || 0);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
    }

    await connection.beginTransaction();

    const [rows] = await connection.run(operations.readHostelCancellationRequests8, [id]);

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = rows[0];
    if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
      await connection.rollback();
      return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
    }
    if (reqRow.rector_approval_status !== "Pending" || reqRow.final_cancellation_status !== "In Progress") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Inspection cannot be modified after Rector final decision.",
      });
    }
    if (Number(reqRow.parent_verified) !== 1 || reqRow.parent_verification_status !== "Verified") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Parent OTP verification must be completed before recording inspection.",
      });
    }

    const payloadSource =
      req.body?.checklist && typeof req.body.checklist === "object" ? req.body.checklist : req.body || {};

    const electricalInspected = Boolean(payloadSource.electrical_inspected);
    const bedMattressInspected = Boolean(payloadSource.bed_mattress_inspected);
    const hostelPropertyInspected = Boolean(payloadSource.hostel_property_inspected);
    const furnitureInspected = Boolean(payloadSource.furniture_inspected);
    const roomKeySubmitted = Boolean(payloadSource.room_key_submitted);

    const allChecked =
      electricalInspected &&
      bedMattressInspected &&
      hostelPropertyInspected &&
      furnitureInspected &&
      roomKeySubmitted;

    const inspectionRemarks = sanitizeText(req.body?.inspection_remarks, 1000);
    const inspectionStatus = allChecked ? "Completed" : "Pending";

    await upsertCancellationInspection(connection, {
      cancellationId: id,
      rectorId: req.rector.id,
      electricalInspected,
      bedMattressInspected,
      hostelPropertyInspected,
      furnitureInspected,
      roomKeySubmitted,
      inspectionRemarks,
      allChecked,
    });

    await connection.run(operations.updateHostelCancellationRequests4, [
      inspectionStatus,
      roomKeySubmitted ? "Submitted" : "Pending",
      id,
    ]);

    if (allChecked) {
      await recordCancellationActivity(connection, {
        cancellationId: id,
        actorRole: "rector",
        actorId: req.rector.id,
        actorName: req.rector.name,
        eventKey: "room_inspection_completed",
        title: "Room Inspection & Key Submission Completed",
        description: `All 5 room inspection checklist items including room key submission verified by ${req.rector.name}.`,
        statusBadge: "Completed",
      });
    }

    await connection.commit();

    const updatedInspection = await fetchCancellationInspection(db, id);

    return res.json({
      success: true,
      room_inspection_status: inspectionStatus,
      inspection_status: inspectionStatus,
      key_submission_status: roomKeySubmitted ? "Submitted" : "Pending",
      inspection: formatInspectionPayload(updatedInspection),
      message: allChecked
        ? "Room inspection completed and saved. You may now approve and forward to Admin."
        : "Room inspection saved as Pending. Check all 5 items and save to enable approval.",
    });
  } catch (err) {
    await connection.rollback().catch(() => {});
    console.error("Save Rector Inspection Error:", err);
    return res.status(500).json({ success: false, message: "Failed to save room inspection." });
  } finally {
    connection.release();
  }
};

// POST /api/rector/hostel-cancellation/:id/approve
const approveRectorCancellation = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const id = Number(req.params.id || 0);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
    }

    const rectorRemarks = sanitizeText(req.body?.rector_remarks, 500);

    await connection.beginTransaction();

    const [rows] = await connection.run(operations.readHostelCancellationRequests9, [id]);

    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = rows[0];
    if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
      await connection.rollback();
      return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
    }

    if (reqRow.rector_approval_status === "Approved") {
      await connection.rollback();
      return res.status(409).json({
        success: false,
        message: "This cancellation request has already been approved by the Rector.",
      });
    }

    if (reqRow.rector_approval_status !== "Pending" || reqRow.final_cancellation_status !== "In Progress") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Only pending Rector cancellation requests can be approved.",
      });
    }

    if (Number(reqRow.parent_verified) !== 1 || reqRow.parent_verification_status !== "Verified") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Parent OTP verification must be completed before Rector approval.",
      });
    }

    const insp = await fetchCancellationInspection(connection, id, { forUpdate: true });
    if (
      !insp ||
      !isFiveItemInspectionComplete(insp) ||
      insp.inspection_status !== "Completed" ||
      reqRow.room_inspection_status !== "Completed"
    ) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message:
          "All 5 room inspection items (including room key submission) must be completed and saved before approving.",
      });
    }

    await connection.run(operations.updateHostelCancellationRequests5, [
      req.rector.id,
      rectorRemarks || null,
      id,
    ]);

    await connection.run(operations.updateStudents4, [reqRow.student_id]);

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "rector",
      actorId: req.rector.id,
      actorName: req.rector.name,
      eventKey: "rector_approved",
      title: "Rector Approved & Forwarded to Admin",
      description: `5-point room inspection and key submission cleared by ${req.rector.name}. Forwarded to Admin for financial verification.`,
      statusBadge: "Pending Admin Approval",
    });

    await insertStudentCancellationNotification(
      connection,
      reqRow.student_id,
      `Rector Approved Cancellation (${reqRow.cancellation_code})`,
      `Your room inspection & key submission for ${reqRow.cancellation_code} are verified by ${req.rector.name} and forwarded to Admin for financial verification.`,
    );

    await connection.commit();
    return res.json({
      success: true,
      message: `Cancellation request ${reqRow.cancellation_code} approved and forwarded to Admin.`,
    });
  } catch (err) {
    await connection.rollback().catch(() => {});
    console.error("Approve Rector Cancellation Error:", err);
    return res.status(500).json({ success: false, message: "Failed to approve cancellation request." });
  } finally {
    connection.release();
  }
};

// POST /api/rector/hostel-cancellation/:id/reject
const rejectRectorCancellation = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const id = Number(req.params.id || 0);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
    }

    const rejectionReason = sanitizeText(req.body?.rejection_reason ?? req.body?.rector_remarks, 500);
    if (!rejectionReason || rejectionReason.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Rejection remarks are mandatory (at least 5 characters).",
      });
    }

    await connection.beginTransaction();

    const [rows] = await connection.run(operations.readHostelCancellationRequests10, [id]);
    if (rows.length === 0) {
      await connection.rollback();
      return res.status(404).json({ success: false, message: "Cancellation request not found." });
    }

    const reqRow = rows[0];
    if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
      await connection.rollback();
      return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
    }
    if (reqRow.rector_approval_status !== "Pending" || reqRow.final_cancellation_status !== "In Progress") {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: "Only pending Rector cancellation requests can be rejected.",
      });
    }

    await connection.run(operations.updateHostelCancellationRequests6, [
      req.rector.id,
      rejectionReason,
      rejectionReason,
      req.rector.id,
      id,
    ]);

    await connection.run(operations.updateStudents5, [reqRow.student_id]);

    await recordCancellationActivity(connection, {
      cancellationId: id,
      actorRole: "rector",
      actorId: req.rector.id,
      actorName: req.rector.name,
      eventKey: "rector_rejected",
      title: "Rector Rejected Request",
      description: `Rejected by ${req.rector.name}: ${rejectionReason}`,
      statusBadge: "Rector Rejected",
    });

    await insertStudentCancellationNotification(
      connection,
      reqRow.student_id,
      `Hostel Cancellation Rejected (${reqRow.cancellation_code})`,
      `Your cancellation request ${reqRow.cancellation_code} was rejected by the Rector. Reason: ${rejectionReason}. You may submit a fresh application.`,
    );

    await connection.commit();
    return res.json({
      success: true,
      message: `Cancellation request ${reqRow.cancellation_code} rejected.`,
    });
  } catch (err) {
    await connection.rollback().catch(() => {});
    console.error("Reject Rector Cancellation Error:", err);
    return res.status(500).json({ success: false, message: "Failed to reject cancellation request." });
  } finally {
    connection.release();
  }
};

module.exports = {
  getRectorCancellations,
  getRectorCancellationById,
  saveRectorRoomInspection,
  approveRectorCancellation,
  rejectRectorCancellation,
};
