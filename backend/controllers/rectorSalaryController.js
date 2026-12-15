const db = require("../config/database");
const {
    ensureSalarySchema,
    generateMonthlySalaryRecords,
    computeSalaryCycleStatus,
    fetchOwnedSalaryReceipt,
    buildSalaryReceiptPdfBuffer
} = require("../services/salaryService");

const getRectorIdFromToken = (req) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!/^rector-\d+$/i.test(token)) return null;
    return Number(token.split("-")[1]);
};

const verifyActiveRector = async (req, res) => {
    const rectorId = getRectorIdFromToken(req);
    if (!Number.isInteger(rectorId) || rectorId <= 0) {
        res.status(401).json({
            success: false,
            message: "Invalid Rector authentication."
        });
        return null;
    }

    const [rectorRows] = await db.query(
        `SELECT id, status FROM rectors WHERE id = ? LIMIT 1`,
        [rectorId]
    );

    if (!rectorRows[0]) {
        res.status(401).json({
            success: false,
            message: "Rector account not found."
        });
        return null;
    }

    if (String(rectorRows[0].status).toLowerCase() !== "active") {
        res.status(403).json({
            success: false,
            message:
                "Your account has been deactivated. Please contact the administrator."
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

        const [rows] = await db.query(
            `SELECT s.id, s.salary_month, s.salary_year, s.monthly_salary,
                    s.scheduled_working_days, s.present_days, s.paid_leave_days,
                    s.unpaid_leave_days, s.absent_days, s.half_day_deductions,
                    s.per_day_salary, s.attendance_deduction,
                    s.overdue_days, s.late_compensation, s.total_payable,
                    s.payment_status,
                    s.payment_date, s.paid_at, s.payment_method, s.transaction_reference,
                    s.receipt_number, s.remarks, s.created_at,
                    r.name AS person_name, r.rector_id AS person_code,
                    'Rector' AS person_role
             FROM salary s
             INNER JOIN rectors r ON r.id = s.person_id
             WHERE s.person_id = ? AND s.person_type = 'rector'
               AND COALESCE(s.is_archived, 0) = 0
               AND NOT (s.payment_status = 'pending' AND COALESCE(s.monthly_salary, 0) <= 0)
             ORDER BY s.salary_year DESC, s.salary_month DESC, s.id DESC`,
            [rectorId]
        );

        const enrichedRows = rows.map((row) => ({
            ...row,
            ...computeSalaryCycleStatus(row)
        }));

        const [notifications] = await db.query(
            `SELECT id, salary_id, notification_type, title, message, link, is_read, created_at
             FROM salary_notifications
             WHERE person_id = ? AND person_type = 'rector'
             ORDER BY created_at DESC, id DESC
             LIMIT 15`,
            [rectorId]
        );

        return res.json({
            success: true,
            salary: enrichedRows,
            salaries: enrichedRows,
            notifications
        });
    } catch (error) {
        console.error("Rector salary error:", error);
        return res
            .status(500)
            .json({ success: false, message: "Failed to load salary information." });
    }
};

const getMySalaryReceipt = async (req, res) => {
    try {
        const rectorId = await verifyActiveRector(req, res);
        if (!rectorId) return;

        const salaryId = Number(req.params.id);
        if (!Number.isInteger(salaryId) || salaryId <= 0) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid salary ID." });
        }

        const result = await fetchOwnedSalaryReceipt("rector", rectorId, salaryId);
        if (result.status !== 200) {
            return res
                .status(result.status)
                .json({ success: false, message: result.message });
        }

        return res.json({ success: true, receipt: result.receipt });
    } catch (error) {
        console.error("Rector salary receipt error:", error);
        return res
            .status(500)
            .json({ success: false, message: "Failed to load salary receipt." });
    }
};

const downloadMySalaryReceiptPdf = async (req, res) => {
    try {
        const rectorId = await verifyActiveRector(req, res);
        if (!rectorId) return;

        const salaryId = Number(req.params.id);
        if (!Number.isInteger(salaryId) || salaryId <= 0) {
            return res
                .status(400)
                .json({ success: false, message: "Invalid salary ID." });
        }

        const result = await fetchOwnedSalaryReceipt("rector", rectorId, salaryId);
        if (result.status !== 200) {
            return res
                .status(result.status)
                .json({ success: false, message: result.message });
        }

        const pdfBuffer = buildSalaryReceiptPdfBuffer(result.receipt);
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${result.receipt.receipt_number}.pdf"`
        );
        return res.send(pdfBuffer);
    } catch (error) {
        console.error("Rector salary PDF error:", error);
        return res
            .status(500)
            .json({ success: false, message: "Failed to download salary receipt." });
    }
};

module.exports = {
    getMySalary,
    getMySalaryReceipt,
    downloadMySalaryReceiptPdf
};
