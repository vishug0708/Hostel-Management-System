const operations = require("../operations/rectorGatePassController");
const crypto = require("crypto");
const db = require("../config/database");
const { enrichGatePassRecord, getGatePassSchemaCapabilities } = require("../utils/gatePassHelpers");

// ======================================================
// GET ALL GATE PASS REQUESTS FOR RECTOR
// GET /api/rector/gatepass
// ======================================================
const getAllGatePasses = async (req, res) => {
  try {
    const caps = await getGatePassSchemaCapabilities(db);
    const [rows] = await db.run(operations.readGatePass4, []);

    return res.status(200).json({
      success: true,
      gatePasses: rows.map((row) => enrichGatePassRecord(row)),
    });
  } catch (error) {
    console.error("Get Rector Gate Passes Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch gate pass requests.",
      error: error.message,
    });
  }
};

// ======================================================
// GET PENDING GATE PASSES
// GET /api/rector/gatepass/pending
// ======================================================
const getPendingGatePasses = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readGatePass5, []);

    return res.status(200).json({
      success: true,
      gatePasses: rows.map((row) => enrichGatePassRecord(row)),
    });
  } catch (error) {
    console.error("Get Pending Gate Passes Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending gate passes.",
      error: error.message,
    });
  }
};

// ======================================================
// GET SINGLE GATE PASS
// GET /api/rector/gatepass/:id
// ======================================================
const getGatePassById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Gate pass ID is required.",
      });
    }

    const caps = await getGatePassSchemaCapabilities(db);

    const [rows] = await db.run(operations.readGatePass6, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Gate pass not found.",
      });
    }

    return res.status(200).json({
      success: true,
      gatePass: enrichGatePassRecord(rows[0]),
    });
  } catch (error) {
    console.error("Get Gate Pass By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch gate pass.",
      error: error.message,
    });
  }
};

// ======================================================
// APPROVE GATE PASS
// PUT /api/rector/gatepass/:id/approve
// ======================================================
const approveGatePass = async (req, res) => {
  try {
    const { id } = req.params;
    const rectorId = req.body?.rector_id || req.body?.rectorId;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Gate pass ID is required.",
      });
    }

    if (!rectorId) {
      return res.status(400).json({
        success: false,
        message: "Rector ID is required to approve this gate pass.",
      });
    }

    const [rectorRows] = await db.run(operations.readRectors11, [rectorId]);

    if (rectorRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Rector account not found.",
      });
    }

    if (String(rectorRows[0].status || "").toLowerCase() !== "active") {
      return res.status(403).json({
        success: false,
        message: "Inactive rector cannot approve a gate pass.",
      });
    }

    // Check gate pass
    const [rows] = await db.run(operations.readGatePass7, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Gate pass not found.",
      });
    }

    const gatePass = rows[0];

    // Parent must explicitly approve the gate pass first
    if (gatePass.parent_decision !== "Approved") {
      return res.status(400).json({
        success: false,
        message: "Parent approval is required before the rector can approve this gate pass.",
      });
    }

    // Already approved
    if (gatePass.rector === "Approved") {
      return res.status(400).json({
        success: false,
        message: "Gate pass is already approved.",
      });
    }

    // Already rejected
    if (gatePass.rector === "Rejected") {
      return res.status(400).json({
        success: false,
        message: "Rejected gate pass cannot be approved.",
      });
    }

    // Generate the QR token only after parent verification and rector approval.
    const qrCode = gatePass.qr_code || crypto.randomBytes(32).toString("hex");

    await db.run(operations.updateGatePass4, [qrCode, rectorId, id]);

    return res.status(200).json({
      success: true,
      message: "Gate pass approved successfully and QR code generated.",
      qr_code: qrCode,
      rector_name: rectorRows[0].name,
      rector_mobile: rectorRows[0].phone,
    });
  } catch (error) {
    console.error("Approve Gate Pass Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to approve gate pass.",
      error: error.message,
    });
  }
};

// ======================================================
// REJECT GATE PASS
// PUT /api/rector/gatepass/:id/reject
// ======================================================
const rejectGatePass = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Gate pass ID is required.",
      });
    }

    const [rows] = await db.run(operations.readGatePass8, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Gate pass not found.",
      });
    }

    if (rows[0].rector === "Rejected") {
      return res.status(400).json({
        success: false,
        message: "Gate pass is already rejected.",
      });
    }

    if (rows[0].rector === "Approved") {
      return res.status(400).json({
        success: false,
        message: "Approved gate pass cannot be rejected.",
      });
    }

    await db.run(operations.updateGatePass5, [id]);

    return res.status(200).json({
      success: true,
      message: "Gate pass rejected successfully.",
    });
  } catch (error) {
    console.error("Reject Gate Pass Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to reject gate pass.",
      error: error.message,
    });
  }
};

// ======================================================
// EXPORT
// ======================================================
module.exports = {
  getAllGatePasses,
  getPendingGatePasses,
  getGatePassById,
  approveGatePass,
  rejectGatePass,
};
