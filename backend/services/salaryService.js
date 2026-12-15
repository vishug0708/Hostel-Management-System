const crypto = require("crypto");
const db = require("../config/database");

const KOLKATA_TZ = "Asia/Kolkata";
let schemaReady = false;
let schemaInitPromise = null;
let lastGeneratedPeriodKey = null;
let inFlightGeneration = null;
let schedulerHandle = null;

/**
 * Return current date parts in Asia/Kolkata timezone.
 */
function getKolkataDateParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: KOLKATA_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    });
    const parts = formatter.formatToParts(date);
    const map = {};
    for (const p of parts) {
        map[p.type] = p.value;
    }
    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    return {
        year,
        month,
        day,
        isoDate: `${map.year}-${map.month}-${map.day}`,
        periodKey: `${map.year}-${map.month}`
    };
}

function getMonthName(month, year = 2026) {
    return new Date(Number(year), Number(month) - 1, 1).toLocaleString("en-IN", {
        month: "long"
    });
}

function formatInr(amount) {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 2
    })}`;
}

/**
 * Ensure new columns/indexes exist without touching existing data.
 */
async function ensureSalarySchema() {
    if (schemaReady) return;
    if (schemaInitPromise) return schemaInitPromise;

    schemaInitPromise = (async () => {
        try {
            const [salaryCols] = await db.query("SHOW COLUMNS FROM salary");
            const colNames = new Set(salaryCols.map((c) => c.Field));

            if (!colNames.has("receipt_number")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN receipt_number VARCHAR(64) NULL AFTER transaction_reference"
                );
            }
            if (!colNames.has("paid_at")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN paid_at DATETIME NULL AFTER payment_date"
                );
            }
            if (!colNames.has("is_archived")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN is_archived TINYINT(1) NOT NULL DEFAULT 0 AFTER remarks"
                );
            }
            if (!colNames.has("archived_at")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN archived_at DATETIME NULL AFTER is_archived"
                );
            }
            if (!colNames.has("archive_reason")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN archive_reason VARCHAR(255) NULL AFTER archived_at"
                );
            }

            const [salaryIdx] = await db.query("SHOW INDEX FROM salary");
            const idxNames = new Set(salaryIdx.map((i) => i.Key_name));
            if (!idxNames.has("unique_salary_receipt_number")) {
                await db.query(
                    "CREATE UNIQUE INDEX unique_salary_receipt_number ON salary (receipt_number)"
                );
            }
            if (!idxNames.has("unique_salary_tx_ref")) {
                await db.query(
                    "CREATE UNIQUE INDEX unique_salary_tx_ref ON salary (transaction_reference)"
                );
            }
            if (!idxNames.has("idx_salary_archived")) {
                await db.query(
                    "CREATE INDEX idx_salary_archived ON salary (is_archived)"
                );
            }
            if (!idxNames.has("idx_salary_period_status")) {
                await db.query(
                    "CREATE INDEX idx_salary_period_status ON salary (is_archived, salary_year, salary_month, payment_status)"
                );
            }

            // Safely archive unresolved pending orphaned rows inside a transaction (never delete)
            await db.query(
                `UPDATE salary s
                 LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
                 LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
                 SET
                    s.is_archived = 1,
                    s.archived_at = COALESCE(s.archived_at, NOW()),
                    s.archive_reason = COALESCE(s.archive_reason, 'Unresolved orphaned employee reference')
                 WHERE COALESCE(s.is_archived, 0) = 0
                   AND s.payment_status = 'pending'
                   AND ((s.person_type = 'staff' AND st.id IS NULL) OR (s.person_type = 'rector' AND r.id IS NULL))`
            );

            const [notifCols] = await db.query(
                "SHOW COLUMNS FROM salary_notifications"
            );
            const notifColMap = Object.fromEntries(
                notifCols.map((c) => [c.Field, c])
            );

            if (
                notifColMap.person_type &&
                !String(notifColMap.person_type.Type).includes("'admin'")
            ) {
                await db.query(
                    "ALTER TABLE salary_notifications MODIFY COLUMN person_type ENUM('staff','rector','admin') NOT NULL"
                );
            }
            if (
                notifColMap.notification_type &&
                !String(notifColMap.notification_type.Type).includes(
                    "'monthly_generated'"
                )
            ) {
                await db.query(
                    "ALTER TABLE salary_notifications MODIFY COLUMN notification_type ENUM('due','paid','monthly_generated') NOT NULL"
                );
            }
            if (notifColMap.salary_id && notifColMap.salary_id.Null === "NO") {
                await db.query(
                    "ALTER TABLE salary_notifications MODIFY COLUMN salary_id INT NULL"
                );
            }
            if (!notifColMap.link) {
                await db.query(
                    "ALTER TABLE salary_notifications ADD COLUMN link VARCHAR(255) NULL AFTER message"
                );
            }
            if (!notifColMap.period_key) {
                await db.query(
                    "ALTER TABLE salary_notifications ADD COLUMN period_key VARCHAR(20) NULL AFTER link"
                );
            }

            const [notifIdx] = await db.query(
                "SHOW INDEX FROM salary_notifications"
            );
            const notifIdxNames = new Set(notifIdx.map((i) => i.Key_name));
            if (!notifIdxNames.has("unique_salary_notif_period")) {
                await db.query(
                    "CREATE UNIQUE INDEX unique_salary_notif_period ON salary_notifications (person_type, notification_type, period_key)"
                );
            }

            schemaReady = true;
        } finally {
            schemaInitPromise = null;
        }
    })();

    return schemaInitPromise;
}

/**
 * Generate monthly salary records for eligible active staff & rectors.
 * Idempotent & concurrency-safe via unique_monthly_salary constraint.
 */
async function generateMonthlySalaryRecords({ force = false } = {}) {
    await ensureSalarySchema();

    const { month, year, periodKey } = getKolkataDateParts();

    if (!force && lastGeneratedPeriodKey === periodKey) {
        return { month, year, skipped: true };
    }

    if (inFlightGeneration) {
        return inFlightGeneration;
    }

    inFlightGeneration = (async () => {
        const connection = await db.getConnection();
        try {
            await connection.beginTransaction();

            const [staffInsertRes] = await connection.query(
                `INSERT IGNORE INTO salary
                    (person_id, person_type, salary_month, salary_year, monthly_salary, payment_status)
                 SELECT id, 'staff', ?, ?, COALESCE(salary, 0), 'pending'
                 FROM staff
                 WHERE LOWER(status) = 'active'
                   AND (
                       created_at IS NULL
                       OR DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', '+05:30'), '%Y-%m') <= ?
                   )`,
                [month, year, periodKey]
            );

            const [rectorInsertRes] = await connection.query(
                `INSERT IGNORE INTO salary
                    (person_id, person_type, salary_month, salary_year, monthly_salary, payment_status)
                 SELECT id, 'rector', ?, ?, COALESCE(salary, 0), 'pending'
                 FROM rectors
                 WHERE LOWER(status) = 'active'`,
                [month, year]
            );

            // Reconcile any current-month pending 0.00 rows where employee salary was configured (> 0)
            await connection.query(
                `UPDATE salary s
                 INNER JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
                 SET s.monthly_salary = st.salary
                 WHERE s.salary_month = ? AND s.salary_year = ?
                   AND COALESCE(s.is_archived, 0) = 0
                   AND s.payment_status = 'pending'
                   AND COALESCE(s.razorpay_status, '') <> 'processing'
                   AND COALESCE(s.monthly_salary, 0) = 0
                   AND COALESCE(st.salary, 0) > 0`,
                [month, year]
            );

            await connection.query(
                `UPDATE salary s
                 INNER JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
                 SET s.monthly_salary = r.salary
                 WHERE s.salary_month = ? AND s.salary_year = ?
                   AND COALESCE(s.is_archived, 0) = 0
                   AND s.payment_status = 'pending'
                   AND COALESCE(s.razorpay_status, '') <> 'processing'
                   AND COALESCE(s.monthly_salary, 0) = 0
                   AND COALESCE(r.salary, 0) > 0`,
                [month, year]
            );

            const insertedCount =
                Number(staffInsertRes.affectedRows || 0) +
                Number(rectorInsertRes.affectedRows || 0);

            const [pendingSummary] = await connection.query(
                `SELECT COUNT(*) AS cnt, COALESCE(SUM(s.monthly_salary), 0) AS total_amount
                 FROM salary s
                 LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
                 LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
                 WHERE s.salary_month = ? AND s.salary_year = ? AND s.payment_status = 'pending'
                   AND COALESCE(s.is_archived, 0) = 0
                   AND COALESCE(s.monthly_salary, 0) > 0
                   AND ((s.person_type = 'staff' AND st.id IS NOT NULL) OR (s.person_type = 'rector' AND r.id IS NOT NULL))`,
                [month, year]
            );

            const label = `${getMonthName(month, year)} ${year}`;

            await connection.query(
                `INSERT IGNORE INTO salary_notifications
                    (person_id, person_type, salary_id, notification_type, title, message, link)
                 SELECT
                    s.person_id,
                    s.person_type,
                    s.id,
                    'due',
                    'Salary Due',
                    ?,
                    CASE WHEN s.person_type = 'staff' THEN '/staff/salary' ELSE '/rector/salary' END
                 FROM salary s
                 LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
                 LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
                 WHERE s.salary_month = ? AND s.salary_year = ? AND s.payment_status = 'pending'
                   AND COALESCE(s.is_archived, 0) = 0
                   AND COALESCE(s.monthly_salary, 0) > 0
                   AND ((s.person_type = 'staff' AND st.id IS NOT NULL) OR (s.person_type = 'rector' AND r.id IS NOT NULL))`,
                [`Your salary for ${label} is pending.`, month, year]
            );

            const totalPendingCount = Number(pendingSummary[0]?.cnt || 0);
            const totalPayable = Number(pendingSummary[0]?.total_amount || 0);

            if (totalPendingCount > 0) {
                await connection.query(
                    `INSERT IGNORE INTO salary_notifications
                        (person_id, person_type, salary_id, notification_type, title, message, link, period_key)
                     VALUES (0, 'admin', NULL, 'monthly_generated', 'Monthly Salary Due', ?, '/admin/salary/pending', ?)`,
                    [
                        `Staff and Rector salaries for ${label} are ready for payment. Eligible employees: ${totalPendingCount}, Pending amount: ${formatInr(
                            totalPayable
                        )}.`,
                        periodKey
                    ]
                );
            }

            await connection.commit();
            lastGeneratedPeriodKey = periodKey;

            return {
                month,
                year,
                insertedCount,
                salaryCount: totalPendingCount,
                totalPayable
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
            inFlightGeneration = null;
        }
    })();

    return inFlightGeneration;
}

/**
 * Start reliable monthly salary scheduler + startup catch-up (Asia/Kolkata).
 */
function startSalaryScheduler() {
    generateMonthlySalaryRecords().catch((err) => {
        console.warn("Initial monthly salary catch-up warning:", err.message);
    });

    if (schedulerHandle) return schedulerHandle;

    // Check every 6 hours so missed 1st-of-month runs are caught up even after restarts
    schedulerHandle = setInterval(() => {
        generateMonthlySalaryRecords().catch((err) => {
            console.warn("Scheduled monthly salary check warning:", err.message);
        });
    }, 6 * 60 * 60 * 1000);

    if (typeof schedulerHandle.unref === "function") {
        schedulerHandle.unref();
    }

    return schedulerHandle;
}

function generateTransactionReference(year, month) {
    const ym = `${year}${String(month).padStart(2, "0")}`;
    const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `SAL-${ym}-${rand}`;
}

function generateReceiptNumber(year, salaryId) {
    return `SAL-RCP-${year}-${String(salaryId).padStart(5, "0")}`;
}

async function createPaidNotification(connectionOrDb, salary, paymentDate) {
    const label = `${getMonthName(salary.salary_month, salary.salary_year)} ${
        salary.salary_year
    }`;
    const link =
        salary.person_type === "staff" ? "/staff/salary" : "/rector/salary";
    const amountText = formatInr(salary.monthly_salary);

    await connectionOrDb.query(
        `INSERT INTO salary_notifications
            (person_id, person_type, salary_id, notification_type, title, message, link)
         VALUES (?, ?, ?, 'paid', 'Salary Paid', ?, ?)
         ON DUPLICATE KEY UPDATE
            title = VALUES(title),
            message = VALUES(message),
            link = VALUES(link)`,
        [
            salary.person_id,
            salary.person_type,
            salary.id,
            `Your ${label} salary of ${amountText} has been processed${
                paymentDate ? ` on ${paymentDate}` : ""
            }. Your salary receipt is available in the Salary menu.`,
            link
        ]
    );
}

/**
 * Build a minimal, valid single-page PDF 1.4 buffer for a committed salary receipt.
 * Requires zero external PDF dependencies.
 */
function buildSalaryReceiptPdfBuffer(receipt) {
    const sanitize = (str) =>
        String(str ?? "-")
            .replace(/[^\x20-\x7E]/g, " ")
            .replace(/\\/g, "\\\\")
            .replace(/\(/g, "\\(")
            .replace(/\)/g, "\\)");

    const amountStr = `INR ${Number(receipt.monthly_salary || 0).toLocaleString(
        "en-IN",
        { minimumFractionDigits: 2, maximumFractionDigits: 2 }
    )}`;
    const periodStr = `${getMonthName(
        receipt.salary_month,
        receipt.salary_year
    )} ${receipt.salary_year}`;

    const lines = [
        { text: "HOSTEL MANAGEMENT SYSTEM", size: 16, bold: true, y: 760, color: "0.06 0.46 0.43" },
        { text: "Official Salary Payment Receipt", size: 12, bold: false, y: 740, color: "0.28 0.33 0.41" },
        { text: `Receipt Number: ${receipt.receipt_number}`, size: 11, bold: true, y: 702, color: "0.06 0.09 0.16" },
        { text: `Payment Status: Paid (Simulated Payment)`, size: 10, bold: false, y: 685, color: "0.09 0.64 0.29" },
        { text: "--------------------------------------------------------------------------------", size: 10, bold: false, y: 666, color: "0.80 0.84 0.89" },
        { text: `Employee Name       : ${receipt.person_name}`, size: 11, bold: false, y: 642, color: "0.06 0.09 0.16" },
        { text: `Employee ID         : ${receipt.person_code}`, size: 11, bold: false, y: 622, color: "0.06 0.09 0.16" },
        { text: `Employee Type/Role  : ${receipt.person_role}`, size: 11, bold: false, y: 602, color: "0.06 0.09 0.16" },
        { text: `Salary Period       : ${periodStr}`, size: 11, bold: false, y: 582, color: "0.06 0.09 0.16" },
        { text: `Monthly Salary      : ${amountStr}`, size: 11, bold: false, y: 562, color: "0.06 0.09 0.16" },
        { text: `Paid Amount         : ${amountStr}`, size: 11, bold: true, y: 542, color: "0.06 0.46 0.43" },
        { text: `Payment Date        : ${receipt.payment_date_display}`, size: 11, bold: false, y: 522, color: "0.06 0.09 0.16" },
        { text: `Payment Method      : ${receipt.payment_method || "Simulated Payment"}`, size: 11, bold: false, y: 502, color: "0.06 0.09 0.16" },
        { text: `Payment Reference   : ${receipt.transaction_reference}`, size: 11, bold: false, y: 482, color: "0.06 0.09 0.16" },
        { text: "--------------------------------------------------------------------------------", size: 10, bold: false, y: 458, color: "0.80 0.84 0.89" },
        { text: "Note: This is a system-generated Simulated Payment receipt.", size: 9, bold: false, y: 438, color: "0.39 0.45 0.55" }
    ];

    const streamParts = lines.map((l) => {
        const font = l.bold ? "/F2" : "/F1";
        return `BT ${l.color} rg ${font} ${l.size} Tf 54 ${l.y} Td (${sanitize(
            l.text
        )}) Tj ET`;
    });
    const stream = streamParts.join("\n");

    const objects = [
        "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n",
        "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n",
        `6 0 obj\n<< /Length ${Buffer.byteLength(
            stream,
            "utf8"
        )} >>\nstream\n${stream}\nendstream\nendobj\n`
    ];

    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, "utf8"));
        pdf += obj;
    }
    const xrefOffset = Buffer.byteLength(pdf, "utf8");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i < offsets.length; i += 1) {
        pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
    }
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

    return Buffer.from(pdf, "utf8");
}

async function fetchOwnedSalaryReceipt(personType, personId, salaryId) {
    await ensureSalarySchema();
    const [rows] = await db.query(
        `SELECT
            s.id,
            s.person_id,
            s.person_type,
            s.salary_month,
            s.salary_year,
            s.monthly_salary,
            s.payment_status,
            s.payment_date,
            s.paid_at,
            s.payment_method,
            s.transaction_reference,
            s.receipt_number,
            s.remarks,
            CASE
                WHEN s.person_type = 'staff' THEN st.name
                WHEN s.person_type = 'rector' THEN r.name
            END AS person_name,
            CASE
                WHEN s.person_type = 'staff' THEN st.staff_id
                WHEN s.person_type = 'rector' THEN r.rector_id
            END AS person_code,
            CASE
                WHEN s.person_type = 'staff' THEN st.email
                WHEN s.person_type = 'rector' THEN r.email
            END AS email,
            CASE
                WHEN s.person_type = 'staff' THEN COALESCE(st.role, 'Staff')
                WHEN s.person_type = 'rector' THEN 'Rector'
            END AS person_role
         FROM salary s
         LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
         LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
         WHERE s.id = ? AND s.person_type = ? AND s.person_id = ?
         LIMIT 1`,
        [salaryId, personType, personId]
    );

    const row = rows[0];
    if (!row) return { status: 404, message: "Salary receipt not found." };
    if (String(row.payment_status).toLowerCase() !== "paid") {
        return {
            status: 400,
            message: "Receipt is only available for paid salaries."
        };
    }

    const paymentDateDisplay = row.payment_date
        ? new Date(row.payment_date).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric"
          })
        : "-";

    return {
        status: 200,
        receipt: {
            id: row.id,
            receipt_number:
                row.receipt_number ||
                generateReceiptNumber(row.salary_year, row.id),
            person_name: row.person_name || "Employee",
            person_code: row.person_code || `ID-${row.person_id}`,
            person_type: row.person_type,
            person_role:
                row.person_role ||
                (row.person_type === "rector" ? "Rector" : "Staff"),
            email: row.email || "-",
            salary_month: row.salary_month,
            salary_year: row.salary_year,
            salary_period: `${getMonthName(
                row.salary_month,
                row.salary_year
            )} ${row.salary_year}`,
            monthly_salary: Number(row.monthly_salary || 0),
            paid_amount: Number(row.monthly_salary || 0),
            payment_date: row.payment_date,
            payment_date_display: paymentDateDisplay,
            paid_at: row.paid_at,
            payment_method: row.payment_method || "Simulated Payment",
            transaction_reference: row.transaction_reference || "-",
            payment_status: "Paid",
            remarks: row.remarks || ""
        }
    };
}

async function syncEmployeeCurrentMonthSalary(
    connectionOrDb,
    { personId, personType, salary, status }
) {
    await ensureSalarySchema();
    const numericSalary = Number(salary || 0);
    const { month, year } = getKolkataDateParts();

    const [existing] = await connectionOrDb.query(
        `SELECT id, payment_status, razorpay_status, is_archived
         FROM salary
         WHERE person_id = ? AND person_type = ? AND salary_month = ? AND salary_year = ?
         LIMIT 1
         FOR UPDATE`,
        [Number(personId), personType, month, year]
    );

    if (existing[0]) {
        const row = existing[0];
        if (String(row.payment_status).toLowerCase() === "paid") {
            return;
        }
        if (String(row.razorpay_status || "").toLowerCase() === "processing") {
            return;
        }
        if (Number(row.is_archived || 0) === 0 && numericSalary >= 0) {
            await connectionOrDb.query(
                `UPDATE salary
                 SET monthly_salary = ?
                 WHERE id = ? AND payment_status = 'pending'`,
                [numericSalary, row.id]
            );
        }
        return;
    }

    if (String(status || "").toLowerCase() === "active" && numericSalary >= 0) {
        await connectionOrDb.query(
            `INSERT IGNORE INTO salary
                (person_id, person_type, salary_month, salary_year, monthly_salary, payment_status)
             VALUES (?, ?, ?, ?, ?, 'pending')`,
            [Number(personId), personType, month, year, numericSalary]
        );
    }
}

module.exports = {
    ensureSalarySchema,
    generateMonthlySalaryRecords,
    startSalaryScheduler,
    createPaidNotification,
    generateTransactionReference,
    generateReceiptNumber,
    getKolkataDateParts,
    getMonthName,
    buildSalaryReceiptPdfBuffer,
    fetchOwnedSalaryReceipt,
    syncEmployeeCurrentMonthSalary
};
