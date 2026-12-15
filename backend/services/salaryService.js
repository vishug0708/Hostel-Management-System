const crypto = require("crypto");
const db = require("../config/database");

const KOLKATA_TZ = "Asia/Kolkata";
const LATE_COMPENSATION_PER_DAY = 50;
let schemaReady = false;
let schemaInitPromise = null;
let lastGeneratedPeriodKey = null;
let inFlightGeneration = null;
let schedulerHandle = null;

function pad2(n) {
    return String(n).padStart(2, "0");
}

/**
 * Return current date & hour parts in Asia/Kolkata timezone.
 */
function getKolkataDateParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: KOLKATA_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        hour12: false
    });
    const parts = formatter.formatToParts(date);
    const map = {};
    for (const p of parts) {
        map[p.type] = p.value;
    }
    const year = Number(map.year);
    const month = Number(map.month);
    const day = Number(map.day);
    const hour = Number(map.hour) % 24;
    return {
        year,
        month,
        day,
        hour,
        isoDate: `${map.year}-${map.month}-${map.day}`,
        periodKey: `${map.year}-${map.month}`
    };
}

/**
 * Compute the previous working month from a reference date in Asia/Kolkata.
 * Handles Jan -> Dec (year - 1) transitions dynamically.
 */
function getPreviousWorkingPeriod(date = new Date()) {
    const now = getKolkataDateParts(date);
    const salaryMonth = now.month === 1 ? 12 : now.month - 1;
    const salaryYear = now.month === 1 ? now.year - 1 : now.year;
    const payMonth = now.month;
    const payYear = now.year;
    return {
        salaryMonth,
        salaryYear,
        salaryPeriodKey: `${salaryYear}-${pad2(salaryMonth)}`,
        payMonth,
        payYear,
        windowStart: `${payYear}-${pad2(payMonth)}-05`,
        windowEnd: `${payYear}-${pad2(payMonth)}-10`,
        now
    };
}

/**
 * Compute the 5th-10th payment window (in the following month) for any salary period.
 */
function getPaymentWindowForSalaryPeriod(salaryMonth, salaryYear) {
    const m = Number(salaryMonth);
    const y = Number(salaryYear);
    const payMonth = m === 12 ? 1 : m + 1;
    const payYear = m === 12 ? y + 1 : y;
    const windowStart = `${payYear}-${pad2(payMonth)}-05`;
    const windowEnd = `${payYear}-${pad2(payMonth)}-10`;
    const fmt = (iso) =>
        new Date(`${iso}T00:00:00+05:30`).toLocaleDateString("en-IN", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: KOLKATA_TZ
        });
    return {
        payMonth,
        payYear,
        windowStart,
        windowEnd,
        windowStartDisplay: fmt(windowStart),
        windowEndDisplay: fmt(windowEnd)
    };
}

function diffCalendarDays(laterIsoDate, earlierIsoDate) {
    if (!laterIsoDate || !earlierIsoDate) return 0;
    const [ly, lm, ld] = String(laterIsoDate).split("-").map(Number);
    const [ey, em, ed] = String(earlierIsoDate).split("-").map(Number);
    if (!ly || !lm || !ld || !ey || !em || !ed) return 0;
    const laterUtc = Date.UTC(ly, lm - 1, ld);
    const earlierUtc = Date.UTC(ey, em - 1, ed);
    return Math.max(0, Math.round((laterUtc - earlierUtc) / 86400000));
}

/**
 * Compute dynamic lifecycle status & late compensation:
 * paid | not_configured | upcoming | pending | overdue
 */
function computeSalaryCycleStatus(row, referenceDate = new Date()) {
    const { isoDate } = getKolkataDateParts(referenceDate);
    const window = getPaymentWindowForSalaryPeriod(
        row.salary_month,
        row.salary_year
    );
    const paymentStatus = String(row.payment_status || "").toLowerCase();
    const baseSalary = Number(row.monthly_salary || 0);
    const attendanceDeduction = Math.min(
        baseSalary,
        Math.max(0, Number(row.attendance_deduction || 0))
    );
    const netBaseSalary = Math.max(
        0,
        Math.round((baseSalary - attendanceDeduction) * 100) / 100
    );

    let computedStatus = "pending";
    let overdueDays = 0;
    let lateCompensation = 0;
    let totalPayable = netBaseSalary;

    if (paymentStatus === "paid") {
        computedStatus = "paid";
        overdueDays = Math.max(0, Number(row.overdue_days || 0));
        lateCompensation = Math.max(0, Number(row.late_compensation || 0));
        totalPayable =
            row.total_payable !== null && row.total_payable !== undefined
                ? Number(row.total_payable)
                : Math.round((netBaseSalary + lateCompensation) * 100) / 100;
    } else if (baseSalary <= 0) {
        computedStatus = "not_configured";
        overdueDays = 0;
        lateCompensation = 0;
        totalPayable = 0;
    } else if (isoDate < window.windowStart) {
        computedStatus = "upcoming";
    } else if (isoDate > window.windowEnd) {
        computedStatus = "overdue";
        overdueDays = diffCalendarDays(isoDate, window.windowEnd);
        lateCompensation = overdueDays * LATE_COMPENSATION_PER_DAY;
        totalPayable = Math.round((netBaseSalary + lateCompensation) * 100) / 100;
    } else {
        computedStatus = "pending";
    }

    return {
        computed_status: computedStatus,
        attendance_deduction: attendanceDeduction,
        net_base_salary: netBaseSalary,
        overdue_days: overdueDays,
        late_compensation: lateCompensation,
        total_payable: totalPayable,
        payment_window_start: window.windowStart,
        payment_window_end: window.windowEnd,
        payment_window_start_display: window.windowStartDisplay,
        payment_window_end_display: window.windowEndDisplay,
        payment_deadline: window.windowEnd,
        payment_deadline_display: window.windowEndDisplay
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
            if (!colNames.has("overdue_days")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN overdue_days INT NOT NULL DEFAULT 0 AFTER monthly_salary"
                );
            }
            if (!colNames.has("late_compensation")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN late_compensation DECIMAL(10,2) NOT NULL DEFAULT 0.00 AFTER overdue_days"
                );
            }
            if (!colNames.has("total_payable")) {
                await db.query(
                    "ALTER TABLE salary ADD COLUMN total_payable DECIMAL(10,2) NULL AFTER late_compensation"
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
                    "'overdue_alert'"
                )
            ) {
                await db.query(
                    "ALTER TABLE salary_notifications MODIFY COLUMN notification_type ENUM('due','paid','monthly_generated','payment_reminder','overdue_alert') NOT NULL"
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
 * Generate previous working month's salary records for eligible active staff & rectors.
 * Idempotent & concurrency-safe via unique_monthly_salary constraint.
 */
async function generateMonthlySalaryRecords({ force = false, referenceDate = new Date() } = {}) {
    await ensureSalarySchema();

    const {
        salaryMonth: month,
        salaryYear: year,
        salaryPeriodKey: periodKey
    } = getPreviousWorkingPeriod(referenceDate);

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

            // Reconcile any unpaid 0.00 rows in the active working month if employee salary was configured (> 0)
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
                [`Your salary for ${label} is ready for the monthly payment cycle.`, month, year]
            );

            const totalPendingCount = Number(pendingSummary[0]?.cnt || 0);
            const totalPayable = Number(pendingSummary[0]?.total_amount || 0);

            if (totalPendingCount > 0) {
                const win = getPaymentWindowForSalaryPeriod(month, year);
                await connection.query(
                    `INSERT IGNORE INTO salary_notifications
                        (person_id, person_type, salary_id, notification_type, title, message, link, period_key)
                     VALUES (0, 'admin', NULL, 'monthly_generated', 'Monthly Salary Due', ?, '/admin/salary/pending', ?)`,
                    [
                        `Staff and Rector salaries for ${label} are ready (${totalPendingCount} employees, ${formatInr(
                            totalPayable
                        )}). Payment window: ${win.windowStartDisplay} – ${win.windowEndDisplay}.`,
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
 * Evaluate and dispatch automated Admin salary reminders:
 * - 5th to 10th at/after 9:00 AM IST: daily reminder if unpaid payable salaries exist
 * - 11th+: overdue alert if unpaid payable salaries remain
 */
async function processAdminSalaryReminders(referenceDate = new Date()) {
    await ensureSalarySchema();
    const {
        salaryMonth,
        salaryYear,
        payMonth,
        payYear,
        windowStartDisplay,
        windowEndDisplay,
        now
    } = (() => {
        const p = getPreviousWorkingPeriod(referenceDate);
        const w = getPaymentWindowForSalaryPeriod(p.salaryMonth, p.salaryYear);
        return { ...p, ...w };
    })();

    const [summaryRows] = await db.query(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(s.monthly_salary), 0) AS total_amount
         FROM salary s
         LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
         LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
         WHERE s.salary_month = ? AND s.salary_year = ? AND s.payment_status = 'pending'
           AND COALESCE(s.is_archived, 0) = 0
           AND COALESCE(s.monthly_salary, 0) > 0
           AND ((s.person_type = 'staff' AND st.id IS NOT NULL) OR (s.person_type = 'rector' AND r.id IS NOT NULL))`,
        [salaryMonth, salaryYear]
    );

    const unpaidCount = Number(summaryRows[0]?.cnt || 0);
    const unpaidAmount = Number(summaryRows[0]?.total_amount || 0);

    if (unpaidCount === 0) {
        return { skipped: true, reason: "no_unpaid_salaries" };
    }

    const label = `${getMonthName(salaryMonth, salaryYear)} ${salaryYear}`;

    // 5th to 10th daily reminder at/after 9:00 AM IST
    if (now.day >= 5 && now.day <= 10 && now.hour >= 9) {
        const dailyKey = `rem-${payYear}-${pad2(payMonth)}-${pad2(now.day)}`;
        const [res] = await db.query(
            `INSERT IGNORE INTO salary_notifications
                (person_id, person_type, salary_id, notification_type, title, message, link, period_key)
             VALUES (0, 'admin', NULL, 'payment_reminder', 'Salary Payment Reminder', ?, '/admin/salary/pending', ?)`,
            [
                `${label} salaries pending: ${unpaidCount} employee(s), total ${formatInr(
                    unpaidAmount
                )}. Payment deadline: ${windowEndDisplay}.`,
                dailyKey
            ]
        );
        return { sent: res.affectedRows > 0, type: "payment_reminder", key: dailyKey, unpaidCount, unpaidAmount };
    }

    // 11th+ consolidated daily overdue notification with compensation details
    if (now.day >= 11) {
        const overdueKey = `overdue-${payYear}-${pad2(payMonth)}-${pad2(now.day)}`;
        const overdueDays = diffCalendarDays(
            now.isoDate,
            `${payYear}-${pad2(payMonth)}-10`
        );
        const totalCompensation = unpaidCount * overdueDays * LATE_COMPENSATION_PER_DAY;
        const totalPayable = unpaidAmount + totalCompensation;
        const [res] = await db.query(
            `INSERT IGNORE INTO salary_notifications
                (person_id, person_type, salary_id, notification_type, title, message, link, period_key)
             VALUES (0, 'admin', NULL, 'overdue_alert', 'Overdue Salary Alert', ?, '/admin/salary/pending', ?)`,
            [
                `${label} salaries are overdue by ${overdueDays} day(s): ${unpaidCount} employee(s) unpaid. Base: ${formatInr(
                    unpaidAmount
                )}, Late Compensation: ${formatInr(
                    totalCompensation
                )}, Total Payable: ${formatInr(totalPayable)}.`,
                overdueKey
            ]
        );
        return {
            sent: res.affectedRows > 0,
            type: "overdue_alert",
            key: overdueKey,
            unpaidCount,
            unpaidAmount,
            overdueDays,
            totalCompensation,
            totalPayable
        };
    }

    return { skipped: true, reason: "outside_reminder_window" };
}

/**
 * Start reliable monthly salary cycle scheduler + startup catch-up (Asia/Kolkata).
 */
function startSalaryScheduler() {
    const runCycle = () =>
        generateMonthlySalaryRecords()
            .then(() => processAdminSalaryReminders())
            .catch((err) => {
                console.warn("Salary cycle scheduler warning:", err.message);
            });

    runCycle();

    if (schedulerHandle) return schedulerHandle;

    // Check every 15 minutes so 1st-of-month generation and 9:00 AM IST reminders fire reliably
    schedulerHandle = setInterval(runCycle, 15 * 60 * 1000);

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
    const baseAmount = Number(salary.monthly_salary || 0);
    const lateComp = Number(salary.late_compensation || 0);
    const totalPaid =
        salary.total_payable !== null && salary.total_payable !== undefined
            ? Number(salary.total_payable)
            : baseAmount + lateComp;
    const amountText = formatInr(totalPaid);
    const compNote =
        lateComp > 0
            ? ` (includes ${formatInr(lateComp)} late salary compensation for ${Number(
                  salary.overdue_days || 0
              )} overdue day(s))`
            : "";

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
            `Your ${label} salary of ${amountText}${compNote} has been processed${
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

    const baseAmount = Number(receipt.monthly_salary || 0);
    const scheduledDays = Number(receipt.scheduled_working_days || 0);
    const presentDays = Number(receipt.present_days || 0);
    const paidLeaveDays = Number(receipt.paid_leave_days || 0);
    const unpaidLeaveDays = Number(receipt.unpaid_leave_days || 0);
    const absentDays = Number(receipt.absent_days || 0);
    const halfDayDeductions = Number(receipt.half_day_deductions || 0);
    const attendanceDeduction = Number(receipt.attendance_deduction || 0);
    const overdueDays = Number(receipt.overdue_days || 0);
    const lateComp = Number(receipt.late_compensation || 0);
    const totalPaid = Number(
        receipt.total_payable ??
            receipt.paid_amount ??
            Math.max(0, baseAmount - attendanceDeduction) + lateComp
    );

    const fmtInr = (val) =>
        `INR ${Number(val || 0).toLocaleString("en-IN", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        })}`;

    const baseStr = fmtInr(baseAmount);
    const dedStr = fmtInr(attendanceDeduction);
    const compStr = fmtInr(lateComp);
    const totalStr = fmtInr(totalPaid);
    const periodStr = `${getMonthName(
        receipt.salary_month,
        receipt.salary_year
    )} ${receipt.salary_year}`;

    const lines = [
        { text: "HOSTEL MANAGEMENT SYSTEM", size: 16, bold: true, y: 760, color: "0.06 0.46 0.43" },
        { text: "Official Salary Payment Receipt", size: 12, bold: false, y: 740, color: "0.28 0.33 0.41" },
        { text: `Receipt Number: ${receipt.receipt_number}`, size: 11, bold: true, y: 706, color: "0.06 0.09 0.16" },
        { text: `Payment Status: Paid (Simulated Payment)`, size: 10, bold: false, y: 690, color: "0.09 0.64 0.29" },
        { text: "--------------------------------------------------------------------------------", size: 10, bold: false, y: 672, color: "0.80 0.84 0.89" },
        { text: `Employee Name            : ${receipt.person_name}`, size: 10.5, bold: false, y: 652, color: "0.06 0.09 0.16" },
        { text: `Employee ID              : ${receipt.person_code}`, size: 10.5, bold: false, y: 634, color: "0.06 0.09 0.16" },
        { text: `Employee Type/Role       : ${receipt.person_role}`, size: 10.5, bold: false, y: 616, color: "0.06 0.09 0.16" },
        { text: `Salary Period            : ${periodStr}`, size: 10.5, bold: false, y: 598, color: "0.06 0.09 0.16" },
        { text: `Base Monthly Salary      : ${baseStr}`, size: 10.5, bold: false, y: 576, color: "0.06 0.09 0.16" },
        { text: `Scheduled Working Days   : ${scheduledDays} | Present: ${presentDays} | Paid Leave: ${paidLeaveDays}`, size: 10, bold: false, y: 558, color: "0.28 0.33 0.41" },
        { text: `Unpaid Leave: ${unpaidLeaveDays} | Absent: ${absentDays} | Half-Day Ded: ${halfDayDeductions}`, size: 10, bold: false, y: 540, color: "0.28 0.33 0.41" },
        { text: `Total Attendance Ded.    : - ${dedStr}`, size: 10.5, bold: false, y: 520, color: "0.75 0.16 0.16" },
        { text: `Overdue Days             : ${overdueDays} day(s)`, size: 10.5, bold: false, y: 502, color: "0.06 0.09 0.16" },
        { text: `Late Salary Compensation : + ${compStr} (INR 50/day)`, size: 10.5, bold: false, y: 484, color: "0.06 0.09 0.16" },
        { text: `Final Payable Salary     : ${totalStr}`, size: 11.5, bold: true, y: 462, color: "0.06 0.46 0.43" },
        { text: `Payment Date             : ${receipt.payment_date_display}`, size: 10.5, bold: false, y: 438, color: "0.06 0.09 0.16" },
        { text: `Payment Method           : ${receipt.payment_method || "Simulated Payment"}`, size: 10.5, bold: false, y: 420, color: "0.06 0.09 0.16" },
        { text: `Payment Reference        : ${receipt.transaction_reference}`, size: 10.5, bold: false, y: 402, color: "0.06 0.09 0.16" },
        { text: "--------------------------------------------------------------------------------", size: 10, bold: false, y: 380, color: "0.80 0.84 0.89" },
        { text: "Note: This is a system-generated Simulated Payment receipt.", size: 9, bold: false, y: 360, color: "0.39 0.45 0.55" }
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
        }
    };
}

async function syncEmployeeCurrentMonthSalary(
    connectionOrDb,
    { personId, personType, salary, status }
) {
    await ensureSalarySchema();
    const numericSalary = Number(salary || 0);
    const { salaryMonth: month, salaryYear: year } = getPreviousWorkingPeriod();

    const [existing] = await connectionOrDb.query(
        `SELECT id, monthly_salary, payment_status, razorpay_status, is_archived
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
        // Only sync unpaid 0.00 (Not Configured) records in the active working month;
        // do not overwrite existing positive historical/configured monthly salaries retroactively.
        if (
            Number(row.is_archived || 0) === 0 &&
            Number(row.monthly_salary || 0) <= 0 &&
            numericSalary > 0
        ) {
            await connectionOrDb.query(
                `UPDATE salary
                 SET monthly_salary = ?
                 WHERE id = ? AND payment_status = 'pending'`,
                [numericSalary, row.id]
            );
        }
        return;
    }

    // Do not auto-create previous working month's salary for newly joined employees;
    // their configured salary will be generated on the 1st of the next month.
    if (String(status || "").toLowerCase() === "active" && numericSalary < 0) {
        return;
    }
}

module.exports = {
    LATE_COMPENSATION_PER_DAY,
    diffCalendarDays,
    ensureSalarySchema,
    generateMonthlySalaryRecords,
    processAdminSalaryReminders,
    startSalaryScheduler,
    createPaidNotification,
    generateTransactionReference,
    generateReceiptNumber,
    getKolkataDateParts,
    getPreviousWorkingPeriod,
    getPaymentWindowForSalaryPeriod,
    computeSalaryCycleStatus,
    getMonthName,
    buildSalaryReceiptPdfBuffer,
    fetchOwnedSalaryReceipt,
    syncEmployeeCurrentMonthSalary
};
