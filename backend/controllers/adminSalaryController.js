const crypto = require("crypto");
const Razorpay = require("razorpay");
const db = require("../config/database");
const jwt = require("jsonwebtoken");
const {
    ensureSalarySchema,
    generateMonthlySalaryRecords,
    processAdminSalaryReminders,
    createPaidNotification,
    generateTransactionReference,
    generateReceiptNumber,
    getKolkataDateParts,
    getPreviousWorkingPeriod,
    getPaymentWindowForSalaryPeriod,
    computeSalaryCycleStatus,
    getMonthName,
    buildSalaryReceiptPdfBuffer
} = require("../services/salaryService");

const requireAdmin = (req, res) => {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    const secret = process.env.JWT_SECRET;

    if (!token) {
        res.status(401).json({
            success: false,
            message: "Unauthorized. Admin token required."
        });
        return null;
    }

    if (!secret) {
        res.status(500).json({
            success: false,
            message: "JWT secret is not configured."
        });
        return null;
    }

    try {
        const decoded = jwt.verify(token, secret);
        if (String(decoded.role).toLowerCase() !== "admin") {
            res.status(403).json({
                success: false,
                message: "Admin access only."
            });
            return null;
        }
        return decoded;
    } catch {
        res.status(401).json({
            success: false,
            message: "Invalid or expired admin token."
        });
        return null;
    }
};

const SALARY_SELECT_FIELDS = `
    s.id,
    s.person_id,
    s.person_type,
    CASE
        WHEN s.person_type = 'staff' THEN st.staff_id
        WHEN s.person_type = 'rector' THEN r.rector_id
    END AS person_code,
    CASE
        WHEN s.person_type = 'staff' THEN st.name
        WHEN s.person_type = 'rector' THEN r.name
    END AS person_name,
    CASE
        WHEN s.person_type = 'staff' THEN st.email
        WHEN s.person_type = 'rector' THEN r.email
    END AS email,
    CASE
        WHEN s.person_type = 'staff' THEN st.photo
        WHEN s.person_type = 'rector' THEN r.photo
    END AS person_photo,
    CASE
        WHEN s.person_type = 'staff' THEN COALESCE(st.role, 'Staff')
        WHEN s.person_type = 'rector' THEN 'Rector'
    END AS person_role,
    CASE
        WHEN s.person_type = 'staff' AND st.id IS NULL THEN 1
        WHEN s.person_type = 'rector' AND r.id IS NULL THEN 1
        ELSE 0
    END AS is_orphaned,
    s.salary_month,
    s.salary_year,
    s.monthly_salary,
    s.scheduled_working_days,
    s.present_days,
    s.paid_leave_days,
    s.unpaid_leave_days,
    s.absent_days,
    s.half_day_deductions,
    s.per_day_salary,
    s.attendance_deduction,
    s.overdue_days,
    s.late_compensation,
    s.total_payable,
    s.payment_status,
    s.payment_date,
    s.paid_at,
    s.payment_method,
    s.transaction_reference,
    s.receipt_number,
    s.remarks,
    s.created_at
`;

const buildSalaryQuery = async ({
    personType = null,
    paymentStatus = null,
    month = null,
    year = null
}) => {
    await ensureSalarySchema();

    const conditions = [
        "COALESCE(s.is_archived, 0) = 0",
        "((s.person_type = 'staff' AND st.id IS NOT NULL) OR (s.person_type = 'rector' AND r.id IS NOT NULL))"
    ];
    const params = [];

    if (personType === "staff" || personType === "rector") {
        conditions.push("s.person_type = ?");
        params.push(personType);
    }

    if (paymentStatus === "pending" || paymentStatus === "paid") {
        conditions.push("s.payment_status = ?");
        params.push(paymentStatus);
        if (paymentStatus === "pending") {
            conditions.push("COALESCE(s.monthly_salary, 0) > 0");
        }
    }

    if (
        month !== null &&
        month !== undefined &&
        String(month).match(/^([1-9]|1[0-2])$/)
    ) {
        conditions.push("s.salary_month = ?");
        params.push(Number(month));
    }

    if (
        year !== null &&
        year !== undefined &&
        String(year).match(/^\d{4}$/)
    ) {
        conditions.push("s.salary_year = ?");
        params.push(Number(year));
    }

    const where = `WHERE ${conditions.join(" AND ")}`;

    const query = `
        SELECT ${SALARY_SELECT_FIELDS}
        FROM salary s
        LEFT JOIN staff st
            ON s.person_type = 'staff'
            AND s.person_id = st.id
        LEFT JOIN rectors r
            ON s.person_type = 'rector'
            AND s.person_id = r.id
        ${where}
        ORDER BY
            s.salary_year DESC,
            s.salary_month DESC,
            s.id DESC
    `;

    const [rows] = await db.query(query, params);
    return rows.map((row) => ({
        ...row,
        ...computeSalaryCycleStatus(row)
    }));
};

const listSalaries = async (req, res, fixedFilters = {}) => {
    if (!requireAdmin(req, res)) return;

    try {
        await generateMonthlySalaryRecords();
        const salaries = await buildSalaryQuery({
            personType: fixedFilters.personType ?? req.query.person_type ?? null,
            paymentStatus:
                fixedFilters.paymentStatus ?? req.query.payment_status ?? null,
            month: req.query.month,
            year: req.query.year
        });

        const orphanedCount = salaries.filter(
            (row) => Number(row.is_orphaned) === 1
        ).length;

        const [archivedRows] = await db.query(
            `SELECT COUNT(*) AS cnt FROM salary WHERE COALESCE(is_archived, 0) = 1`
        );

        const prevPeriod = getPreviousWorkingPeriod();
        const prevWindow = getPaymentWindowForSalaryPeriod(
            prevPeriod.salaryMonth,
            prevPeriod.salaryYear
        );

        return res.json({
            success: true,
            salaries,
            orphanedCount,
            archivedOrphanCount: Number(archivedRows[0]?.cnt || 0),
            cycle: {
                salaryMonth: prevPeriod.salaryMonth,
                salaryYear: prevPeriod.salaryYear,
                salaryPeriodLabel: `${getMonthName(
                    prevPeriod.salaryMonth,
                    prevPeriod.salaryYear
                )} ${prevPeriod.salaryYear}`,
                windowStart: prevWindow.windowStart,
                windowEnd: prevWindow.windowEnd,
                windowStartDisplay: prevWindow.windowStartDisplay,
                windowEndDisplay: prevWindow.windowEndDisplay
            }
        });
    } catch (error) {
        console.error("Load salaries error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load salary records."
        });
    }
};

const generateMonthly = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        const result = await generateMonthlySalaryRecords({ force: true });
        return res.json({
            success: true,
            message: "Monthly salaries generated successfully.",
            result
        });
    } catch (error) {
        console.error("Generate monthly salary error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to generate monthly salaries."
        });
    }
};

const getAllSalary = (req, res) => listSalaries(req, res);
const getStaffSalary = (req, res) =>
    listSalaries(req, res, { personType: "staff" });
const getRectorSalary = (req, res) =>
    listSalaries(req, res, { personType: "rector" });
const getPendingSalary = (req, res) =>
    listSalaries(req, res, { paymentStatus: "pending" });
const getSalaryHistory = (req, res) =>
    listSalaries(req, res, { paymentStatus: "paid" });

const fetchSalaryRowById = async (id) => {
    await ensureSalarySchema();
    const [rows] = await db.query(
        `SELECT ${SALARY_SELECT_FIELDS}
         FROM salary s
         LEFT JOIN staff st
            ON s.person_type = 'staff'
            AND s.person_id = st.id
         LEFT JOIN rectors r
            ON s.person_type = 'rector'
            AND s.person_id = r.id
         WHERE s.id = ?
         LIMIT 1`,
        [id]
    );
    return rows[0] ? { ...rows[0], ...computeSalaryCycleStatus(rows[0]) } : null;
};

const getSalaryById = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid salary ID."
            });
        }

        const salary = await fetchSalaryRowById(id);
        if (!salary) {
            return res.status(404).json({
                success: false,
                message: "Salary record not found."
            });
        }

        return res.json({
            success: true,
            salary
        });
    } catch (error) {
        console.error("Get salary by ID error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load salary record."
        });
    }
};

const paySalary = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid salary ID."
        });
    }

    let connection;
    try {
        await ensureSalarySchema();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT
                s.id,
                s.person_id,
                s.person_type,
                s.salary_month,
                s.salary_year,
                s.monthly_salary,
                s.attendance_deduction,
                s.payment_status,
                CASE
                    WHEN s.person_type = 'staff' THEN st.id
                    WHEN s.person_type = 'rector' THEN r.id
                END AS resolved_pk,
                CASE
                    WHEN s.person_type = 'staff' THEN st.name
                    WHEN s.person_type = 'rector' THEN r.name
                END AS person_name,
                CASE
                    WHEN s.person_type = 'staff' THEN st.staff_id
                    WHEN s.person_type = 'rector' THEN r.rector_id
                END AS person_code
             FROM salary s
             LEFT JOIN staff st
                ON s.person_type = 'staff' AND s.person_id = st.id
             LEFT JOIN rectors r
                ON s.person_type = 'rector' AND s.person_id = r.id
             WHERE s.id = ?
             FOR UPDATE`,
            [id]
        );

        if (!rows[0]) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Salary record not found."
            });
        }

        const salary = rows[0];

        if (!salary.resolved_pk) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message:
                    "Cannot process payment for an orphaned salary record with no linked employee."
            });
        }

        if (String(salary.payment_status).toLowerCase() === "paid") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "This salary has already been paid."
            });
        }

        if (Number(salary.monthly_salary || 0) <= 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Cannot process payment for a zero-salary record."
            });
        }

        const { isoDate } = getKolkataDateParts();
        const requestedDate = String(req.body?.payment_date || "").trim();
        const paymentDate = /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
            ? requestedDate
            : isoDate;
        const cycleInfo = computeSalaryCycleStatus(
            salary,
            new Date(`${paymentDate}T12:00:00+05:30`)
        );
        const remarks = req.body?.remarks
            ? String(req.body.remarks).trim().slice(0, 500)
            : null;

        const transactionReference = generateTransactionReference(
            salary.salary_year,
            salary.salary_month
        );
        const receiptNumber = generateReceiptNumber(
            salary.salary_year,
            salary.id
        );

        const [updateResult] = await connection.query(
            `UPDATE salary
             SET
                payment_status = 'paid',
                payment_date = ?,
                paid_at = NOW(),
                overdue_days = ?,
                late_compensation = ?,
                total_payable = ?,
                payment_method = 'Simulated Payment',
                transaction_reference = ?,
                receipt_number = ?,
                remarks = ?
             WHERE id = ?
               AND payment_status = 'pending'`,
            [
                paymentDate,
                cycleInfo.overdue_days,
                cycleInfo.late_compensation,
                cycleInfo.total_payable,
                transactionReference,
                receiptNumber,
                remarks,
                salary.id
            ]
        );

        if (!updateResult.affectedRows) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Salary payment could not be completed because it is no longer pending."
            });
        }

        await createPaidNotification(
            connection,
            {
                ...salary,
                overdue_days: cycleInfo.overdue_days,
                late_compensation: cycleInfo.late_compensation,
                total_payable: cycleInfo.total_payable
            },
            paymentDate
        );

        await connection.commit();

        const updated = await fetchSalaryRowById(salary.id);

        return res.json({
            success: true,
            message: "Simulated salary payment completed successfully.",
            salary_status: "paid",
            salary: updated,
            receipt: {
                receipt_number: receiptNumber,
                transaction_reference: transactionReference,
                payment_date: paymentDate,
                payment_method: "Simulated Payment",
                monthly_salary: Number(salary.monthly_salary),
                overdue_days: cycleInfo.overdue_days,
                late_compensation: cycleInfo.late_compensation,
                total_payable: cycleInfo.total_payable
            }
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {
                // Ignore rollback errors
            }
        }
        console.error("Pay salary error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to process salary payment."
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

const formatReceiptSnapshot = (row) => {
    const paymentDateDisplay = row.payment_date
        ? new Date(row.payment_date).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric"
          })
        : "-";

    return {
        id: row.id,
        receipt_number:
            row.receipt_number ||
            generateReceiptNumber(row.salary_year, row.id),
        person_name:
            row.person_name || `Unmapped Employee (Record #${row.id})`,
        person_code: row.person_code || `ID-${row.person_id}`,
        person_type: row.person_type,
        person_role: row.person_role || (row.person_type === "rector" ? "Rector" : "Staff"),
        email: row.email || "-",
        salary_month: row.salary_month,
        salary_year: row.salary_year,
        salary_period: `${getMonthName(row.salary_month, row.salary_year)} ${
            row.salary_year
        }`,
        monthly_salary: Number(row.monthly_salary || 0),
        scheduled_working_days: Number(row.scheduled_working_days || 0),
        present_days: Number(row.present_days || 0),
        paid_leave_days: Number(row.paid_leave_days || 0),
        unpaid_leave_days: Number(row.unpaid_leave_days || 0),
        absent_days: Number(row.absent_days || 0),
        half_day_deductions: Number(row.half_day_deductions || 0),
        per_day_salary: Number(row.per_day_salary || 0),
        attendance_deduction: Number(row.attendance_deduction || 0),
        overdue_days: Number(row.overdue_days || 0),
        late_compensation: Number(row.late_compensation || 0),
        total_payable: Number(
            row.total_payable ??
                Math.max(
                    0,
                    Number(row.monthly_salary || 0) -
                        Number(row.attendance_deduction || 0)
                ) + Number(row.late_compensation || 0)
        ),
        paid_amount: Number(
            row.total_payable ??
                Math.max(
                    0,
                    Number(row.monthly_salary || 0) -
                        Number(row.attendance_deduction || 0)
                ) + Number(row.late_compensation || 0)
        ),
        payment_date: row.payment_date,
        payment_date_display: paymentDateDisplay,
        paid_at: row.paid_at,
        payment_method: row.payment_method || "Simulated Payment",
        transaction_reference: row.transaction_reference || "-",
        payment_status: "Paid",
        remarks: row.remarks || ""
    };
};

const getSalaryReceipt = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid salary ID."
            });
        }

        const row = await fetchSalaryRowById(id);
        if (!row) {
            return res.status(404).json({
                success: false,
                message: "Salary record not found."
            });
        }

        if (String(row.payment_status).toLowerCase() !== "paid") {
            return res.status(400).json({
                success: false,
                message: "Receipt is only available for paid salaries."
            });
        }

        return res.json({
            success: true,
            receipt: formatReceiptSnapshot(row)
        });
    } catch (error) {
        console.error("Get salary receipt error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load salary receipt."
        });
    }
};

const downloadSalaryReceiptPdf = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid salary ID."
            });
        }

        const row = await fetchSalaryRowById(id);
        if (!row) {
            return res.status(404).json({
                success: false,
                message: "Salary record not found."
            });
        }

        if (String(row.payment_status).toLowerCase() !== "paid") {
            return res.status(400).json({
                success: false,
                message: "Receipt is only available for paid salaries."
            });
        }

        const receipt = formatReceiptSnapshot(row);
        const pdfBuffer = buildSalaryReceiptPdfBuffer(receipt);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${receipt.receipt_number}.pdf"`
        );
        return res.send(pdfBuffer);
    } catch (error) {
        console.error("Download salary receipt PDF error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to generate salary receipt PDF."
        });
    }
};

const getAdminSalaryNotifications = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        await ensureSalarySchema();
        await generateMonthlySalaryRecords();
        await processAdminSalaryReminders();

        const [rows] = await db.query(
            `SELECT id, notification_type, title, message, link, period_key, is_read, created_at
             FROM salary_notifications
             WHERE person_type = 'admin'
             ORDER BY created_at DESC, id DESC
             LIMIT 15`
        );

        const unreadCount = rows.filter((n) => Number(n.is_read) === 0).length;

        return res.json({
            success: true,
            notifications: rows,
            unreadCount
        });
    } catch (error) {
        console.error("Admin salary notifications error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load admin salary notifications."
        });
    }
};

const markAdminSalaryNotificationRead = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    try {
        const notificationId = Number(req.params.id);
        if (!Number.isInteger(notificationId) || notificationId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        const [result] = await db.query(
            `UPDATE salary_notifications
             SET is_read = 1
             WHERE id = ? AND person_type = 'admin'`,
            [notificationId]
        );

        if (!result.affectedRows) {
            return res.status(404).json({
                success: false,
                message: "Notification not found."
            });
        }

        return res.json({
            success: true,
            message: "Notification marked as read."
        });
    } catch (error) {
        console.error("Mark admin notification read error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to update notification."
        });
    }
};

const getRazorpayTestClient = () => {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
        return { error: "Razorpay test credentials are not configured on the server." };
    }
    if (!String(keyId).startsWith("rzp_test_")) {
        return { error: "Live Razorpay credentials are strictly prohibited for simulated salary payments." };
    }
    return {
        keyId,
        keySecret,
        client: new Razorpay({ key_id: keyId, key_secret: keySecret })
    };
};

const createSalaryCheckoutOrder = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const rzp = getRazorpayTestClient();
    if (rzp.error) {
        return res.status(500).json({ success: false, message: rzp.error });
    }

    try {
        const salary = await fetchSalaryRowById(id);
        if (!salary) {
            return res.status(404).json({ success: false, message: "Salary record not found." });
        }
        if (Number(salary.is_orphaned) === 1) {
            return res.status(400).json({
                success: false,
                message: "Cannot pay an orphaned salary record with no linked employee."
            });
        }
        if (String(salary.payment_status).toLowerCase() === "paid") {
            return res.status(400).json({ success: false, message: "This salary has already been paid." });
        }
        const amountRupees = Number(salary.monthly_salary || 0);
        if (amountRupees <= 0) {
            return res.status(400).json({
                success: false,
                message: "Cannot process payment for a zero-salary record."
            });
        }
        const cycleInfo = computeSalaryCycleStatus(salary);
        if (cycleInfo.computed_status === "upcoming") {
            return res.status(400).json({
                success: false,
                message: `Payment window for ${getMonthName(
                    salary.salary_month,
                    salary.salary_year
                )} ${salary.salary_year} opens on ${cycleInfo.payment_window_start_display}. Early payments are not allowed.`
            });
        }

        const amountInPaise = Math.round(Number(cycleInfo.total_payable || amountRupees) * 100);
        const order = await rzp.client.orders.create({
            amount: amountInPaise,
            currency: "INR",
            receipt: `sal_${salary.id}_${Date.now()}`,
            notes: {
                salary_id: String(salary.id),
                person_type: String(salary.person_type),
                person_id: String(salary.person_id),
                base_salary: String(amountRupees),
                overdue_days: String(cycleInfo.overdue_days),
                late_compensation: String(cycleInfo.late_compensation),
                total_payable: String(cycleInfo.total_payable),
                mode: "Simulated Payment"
            }
        });

        return res.status(200).json({
            success: true,
            key: rzp.keyId,
            order: {
                id: order.id,
                amount: order.amount,
                currency: order.currency
            },
            salary: {
                id: salary.id,
                person_name: salary.person_name,
                person_code: salary.person_code,
                person_type: salary.person_type,
                person_role: salary.person_role,
                email: salary.email,
                salary_month: salary.salary_month,
                salary_year: salary.salary_year,
                monthly_salary: amountRupees,
                scheduled_working_days: Number(salary.scheduled_working_days || 0),
                present_days: Number(salary.present_days || 0),
                paid_leave_days: Number(salary.paid_leave_days || 0),
                unpaid_leave_days: Number(salary.unpaid_leave_days || 0),
                absent_days: Number(salary.absent_days || 0),
                half_day_deductions: Number(salary.half_day_deductions || 0),
                attendance_deduction: cycleInfo.attendance_deduction,
                overdue_days: cycleInfo.overdue_days,
                late_compensation: cycleInfo.late_compensation,
                total_payable: cycleInfo.total_payable
            }
        });
    } catch (error) {
        console.error("Create salary checkout order error:", error);
        return res.status(500).json({
            success: false,
            message: error.error?.description || error.message || "Failed to initialize salary payment checkout."
        });
    }
};

const verifySalaryCheckoutPayment = async (req, res) => {
    if (!requireAdmin(req, res)) return;

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: "Invalid salary ID." });
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({
            success: false,
            message: "Incomplete payment verification payload."
        });
    }

    const rzp = getRazorpayTestClient();
    if (rzp.error) {
        return res.status(500).json({ success: false, message: rzp.error });
    }

    const expectedSig = crypto
        .createHmac("sha256", rzp.keySecret)
        .update(`${razorpay_order_id}|${razorpay_payment_id}`)
        .digest("hex");

    const sigValid =
        expectedSig.length === String(razorpay_signature).length &&
        crypto.timingSafeEqual(
            Buffer.from(expectedSig, "utf8"),
            Buffer.from(String(razorpay_signature), "utf8")
        );

    if (!sigValid) {
        return res.status(400).json({
            success: false,
            message: "Invalid payment signature. Payment was not recorded."
        });
    }

    let connection;
    try {
        await ensureSalarySchema();
        connection = await db.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT
                s.id,
                s.person_id,
                s.person_type,
                s.salary_month,
                s.salary_year,
                s.monthly_salary,
                s.attendance_deduction,
                s.payment_status,
                CASE
                    WHEN s.person_type = 'staff' THEN st.id
                    WHEN s.person_type = 'rector' THEN r.id
                END AS resolved_pk
             FROM salary s
             LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
             LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
             WHERE s.id = ?
             FOR UPDATE`,
            [id]
        );

        if (!rows[0]) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Salary record not found." });
        }

        const salary = rows[0];
        if (!salary.resolved_pk) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Cannot process payment for an orphaned salary record."
            });
        }
        if (String(salary.payment_status).toLowerCase() === "paid") {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "This salary has already been paid." });
        }
        const cycleInfo = computeSalaryCycleStatus(salary);
        if (cycleInfo.computed_status === "upcoming") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: `Payment window opens on ${cycleInfo.payment_window_start_display}. Early payments are not allowed.`
            });
        }

        const { isoDate } = getKolkataDateParts();
        const transactionReference = generateTransactionReference(
            salary.salary_year,
            salary.salary_month
        );
        const receiptNumber = generateReceiptNumber(salary.salary_year, salary.id);

        const [updateResult] = await connection.query(
            `UPDATE salary
             SET
                payment_status = 'paid',
                payment_date = ?,
                paid_at = NOW(),
                overdue_days = ?,
                late_compensation = ?,
                total_payable = ?,
                payment_method = 'Simulated Payment',
                transaction_reference = ?,
                receipt_number = ?,
                razorpay_payout_id = ?,
                razorpay_status = 'processed',
                remarks = 'Razorpay Test Checkout (Simulated Payment)'
             WHERE id = ? AND payment_status = 'pending'`,
            [
                isoDate,
                cycleInfo.overdue_days,
                cycleInfo.late_compensation,
                cycleInfo.total_payable,
                transactionReference,
                receiptNumber,
                String(razorpay_payment_id),
                salary.id
            ]
        );

        if (!updateResult.affectedRows) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: "Salary is no longer pending."
            });
        }

        await createPaidNotification(
            connection,
            {
                ...salary,
                overdue_days: cycleInfo.overdue_days,
                late_compensation: cycleInfo.late_compensation,
                total_payable: cycleInfo.total_payable
            },
            isoDate
        );
        await connection.commit();

        const updated = await fetchSalaryRowById(salary.id);
        return res.json({
            success: true,
            message: "Simulated salary payment completed successfully.",
            salary: updated,
            receipt: {
                receipt_number: receiptNumber,
                transaction_reference: transactionReference,
                payment_date: isoDate,
                payment_method: "Simulated Payment",
                monthly_salary: Number(salary.monthly_salary),
                overdue_days: cycleInfo.overdue_days,
                late_compensation: cycleInfo.late_compensation,
                total_payable: cycleInfo.total_payable
            }
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {
                // Ignore rollback error
            }
        }
        console.error("Verify salary checkout error:", error);
        return res.status(500).json({
            success: false,
            message: error.message || "Failed to verify salary payment."
        });
    } finally {
        if (connection) connection.release();
    }
};

module.exports = {
    generateMonthly,
    getAllSalary,
    getStaffSalary,
    getRectorSalary,
    getPendingSalary,
    getSalaryHistory,
    getSalaryById,
    paySalary,
    getSalaryReceipt,
    downloadSalaryReceiptPdf,
    getAdminSalaryNotifications,
    markAdminSalaryNotificationRead,
    createSalaryCheckoutOrder,
    verifySalaryCheckoutPayment
};
