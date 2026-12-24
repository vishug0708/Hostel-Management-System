const operations = require("../operations/staffSalaryController");
const db = require("../config/database");
const {
  ensureSalarySchema,
  generateMonthlySalaryRecords,
  computeSalaryCycleStatus,
  fetchOwnedSalaryReceipt,
  buildSalaryReceiptPdfBuffer,
} = require("../services/salaryService");

const getMySalary = async (req, res) => {
  try {
    const staffId = Number(req.user?.id);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      return res.status(401).json({ success: false, message: "Invalid staff authentication." });
    }

    await ensureSalarySchema();
    await generateMonthlySalaryRecords();

    const [rows] = await db.run(operations.readSalary21, [staffId]);

    const enrichedRows = rows.map((row) => ({
      ...row,
      ...computeSalaryCycleStatus(row),
    }));

    const [notifications] = await db.run(operations.readSalaryNotifications5, [staffId]);

    return res.json({
      success: true,
      salary: enrichedRows,
      salaries: enrichedRows,
      notifications,
    });
  } catch (error) {
    console.error("Staff salary error:", error);
    return res.status(500).json({ success: false, message: "Failed to load salary information." });
  }
};

const getMySalaryReceipt = async (req, res) => {
  try {
    const staffId = Number(req.user?.id);
    const salaryId = Number(req.params.id);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      return res.status(401).json({ success: false, message: "Invalid staff authentication." });
    }
    if (!Number.isInteger(salaryId) || salaryId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const result = await fetchOwnedSalaryReceipt("staff", staffId, salaryId);
    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    return res.json({ success: true, receipt: result.receipt });
  } catch (error) {
    console.error("Staff salary receipt error:", error);
    return res.status(500).json({ success: false, message: "Failed to load salary receipt." });
  }
};

const downloadMySalaryReceiptPdf = async (req, res) => {
  try {
    const staffId = Number(req.user?.id);
    const salaryId = Number(req.params.id);
    if (!Number.isInteger(staffId) || staffId <= 0) {
      return res.status(401).json({ success: false, message: "Invalid staff authentication." });
    }
    if (!Number.isInteger(salaryId) || salaryId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const result = await fetchOwnedSalaryReceipt("staff", staffId, salaryId);
    if (result.status !== 200) {
      return res.status(result.status).json({ success: false, message: result.message });
    }

    const pdfBuffer = buildSalaryReceiptPdfBuffer(result.receipt);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${result.receipt.receipt_number}.pdf"`);
    return res.send(pdfBuffer);
  } catch (error) {
    console.error("Staff salary PDF error:", error);
    return res.status(500).json({ success: false, message: "Failed to download salary receipt." });
  }
};

module.exports = {
  getMySalary,
  getMySalaryReceipt,
  downloadMySalaryReceiptPdf,
};
