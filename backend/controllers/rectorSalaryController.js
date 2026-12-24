const operations = require("../operations/rectorSalaryController");
const db = require("../config/database");
const {
  ensureSalarySchema,
  generateMonthlySalaryRecords,
  computeSalaryCycleStatus,
  fetchOwnedSalaryReceipt,
  buildSalaryReceiptPdfBuffer,
} = require("../services/salaryService");

const getRectorIdFromToken = (req) => {
  return req.user?.userType === "rector" ? Number(req.user.id) : null;
};

const verifyActiveRector = async (req, res) => {
  const rectorId = getRectorIdFromToken(req);
  if (!Number.isInteger(rectorId) || rectorId <= 0) {
    res.status(401).json({
      success: false,
      message: "Invalid Rector authentication.",
    });
    return null;
  }

  const [rectorRows] = await db.run(operations.readRectors12, [rectorId]);

  if (!rectorRows[0]) {
    res.status(401).json({
      success: false,
      message: "Rector account not found.",
    });
    return null;
  }

  if (String(rectorRows[0].status).toLowerCase() !== "active") {
    res.status(403).json({
      success: false,
      message: "Your account has been deactivated. Please contact the administrator.",
    });
    return null;
  }

  return rectorId;
};

const getMySalary = async (req, res) => {
  try {
    const rectorId = await verifyActiveRector(req, res);
    if (!rectorId) return;

    await ensureSalarySchema();
    await generateMonthlySalaryRecords();

    const [rows] = await db.run(operations.readSalary8, [rectorId]);

    const enrichedRows = rows.map((row) => ({
      ...row,
      ...computeSalaryCycleStatus(row),
    }));

    const [notifications] = await db.run(operations.readSalaryNotifications2, [rectorId]);

    return res.json({
      success: true,
      salary: enrichedRows,
      salaries: enrichedRows,
      notifications,
    });
  } catch (error) {
    console.error("Rector salary error:", error);
    return res.status(500).json({ success: false, message: "Failed to load salary information." });
  }
};

const getMySalaryReceipt = async (req, res) => {
  try {
    const rectorId = await verifyActiveRector(req, res);
    if (!rectorId) return;

    const salaryId = Number(req.params.id);
    if (!Number.isInteger(salaryId) || salaryId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const result = await fetchOwnedSalaryReceipt("rector", rectorId, salaryId);
    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    return res.json({ success: true, receipt: result.receipt });
  } catch (error) {
    console.error("Rector salary receipt error:", error);
    return res.status(500).json({ success: false, message: "Failed to load salary receipt." });
  }
};

const downloadMySalaryReceiptPdf = async (req, res) => {
  try {
    const rectorId = await verifyActiveRector(req, res);
    if (!rectorId) return;

    const salaryId = Number(req.params.id);
    if (!Number.isInteger(salaryId) || salaryId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const result = await fetchOwnedSalaryReceipt("rector", rectorId, salaryId);
    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    const pdfBuffer = buildSalaryReceiptPdfBuffer(result.receipt);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${result.receipt.receipt_number}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    console.error("Rector salary PDF error:", error);
    return res.status(500).json({ success: false, message: "Failed to download salary receipt." });
  }
};

module.exports = {
  getMySalary,
  getMySalaryReceipt,
  downloadMySalaryReceiptPdf,
};
