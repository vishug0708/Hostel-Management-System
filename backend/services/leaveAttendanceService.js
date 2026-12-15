const db = require("../config/database");
const {
    getKolkataDateParts,
    computeSalaryCycleStatus
} = require("./salaryService");

const KOLKATA_TZ = "Asia/Kolkata";
let schemaReady = false;
let schemaPromise = null;

function round2(n) {
    return Math.round((Number(n || 0) + Number.EPSILON) * 100) / 100;
}

function pad2(n) {
    return String(n).padStart(2, "0");
}

function getKolkataTimeParts(date = new Date()) {
    const formatter = new Intl.DateTimeFormat("en-GB", {
        timeZone: KOLKATA_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    });
    const parts = formatter.formatToParts(date);
    const map = {};
    for (const p of parts) map[p.type] = p.value;
    const hour = Number(map.hour) % 24;
    const minute = Number(map.minute);
    const second = Number(map.second);
    return {
        isoDate: `${map.year}-${map.month}-${map.day}`,
        timeStr: `${pad2(hour)}:${pad2(minute)}:${pad2(second)}`,
        year: Number(map.year),
        month: Number(map.month),
        day: Number(map.day),
        hour,
        minute,
        totalMinutes: hour * 60 + minute
    };
}

function addDaysIso(isoDate, deltaDays) {
    const [y, m, d] = String(isoDate).split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
    return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function getDayOfWeekFromIso(isoDate) {
    const [y, m, d] = String(isoDate).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

function enumerateDatesInclusive(fromIso, toIso) {
    const dates = [];
    let cur = fromIso;
    let guard = 0;
    while (cur <= toIso && guard < 370) {
        dates.push(cur);
        cur = addDaysIso(cur, 1);
        guard += 1;
    }
    return dates;
}

function parseTimeToMinutes(timeStr) {
    if (!timeStr) return 0;
    const [h, m] = String(timeStr).split(":").map(Number);
    return (Number(h) || 0) * 60 + (Number(m) || 0);
}

function computeWorkingMinutes(checkInTime, checkOutTime, isOvernight = false) {
    if (!checkInTime || !checkOutTime) return 0;
    const inMin = parseTimeToMinutes(checkInTime);
    const outMin = parseTimeToMinutes(checkOutTime);
    if (outMin >= inMin) return outMin - inMin;
    if (isOvernight) return 1440 - inMin + outMin;
    return Math.max(0, 1440 - inMin + outMin);
}

async function ensureLeaveAttendanceSchema() {
    if (schemaReady) return;
    if (schemaPromise) return schemaPromise;

    schemaPromise = (async () => {
        try {
            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_leave_policies (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    casual_days_per_year DECIMAL(5,2) NOT NULL DEFAULT 12.00,
                    sick_days_per_year DECIMAL(5,2) NOT NULL DEFAULT 12.00,
                    emergency_policy ENUM('admin_decision','paid','unpaid') NOT NULL DEFAULT 'admin_decision',
                    personal_policy ENUM('unpaid','paid','admin_decision') NOT NULL DEFAULT 'unpaid',
                    allow_half_day TINYINT(1) NOT NULL DEFAULT 1,
                    allow_negative_balance TINYINT(1) NOT NULL DEFAULT 0,
                    excess_paid_becomes_unpaid TINYINT(1) NOT NULL DEFAULT 1,
                    exclude_weekly_offs_and_holidays TINYINT(1) NOT NULL DEFAULT 1,
                    deduct_unauthorized_absence TINYINT(1) NOT NULL DEFAULT 1,
                    deduct_late_arrival TINYINT(1) NOT NULL DEFAULT 0,
                    default_weekly_off TINYINT NOT NULL DEFAULT 0,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
                )
            `);
            await db.query(`INSERT IGNORE INTO employee_leave_policies (id) VALUES (1)`);

            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_schedules (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    person_type ENUM('staff','rector') NOT NULL,
                    person_id INT NOT NULL,
                    shift_name VARCHAR(64) NOT NULL DEFAULT 'General Shift',
                    shift_start TIME NOT NULL DEFAULT '09:00:00',
                    shift_end TIME NOT NULL DEFAULT '18:00:00',
                    is_overnight TINYINT(1) NOT NULL DEFAULT 0,
                    weekly_off_day TINYINT NOT NULL DEFAULT 0,
                    grace_minutes INT NOT NULL DEFAULT 15,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY unique_employee_schedule (person_type, person_id)
                )
            `);

            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_holidays (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    holiday_date DATE NOT NULL,
                    title VARCHAR(150) NOT NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    UNIQUE KEY unique_holiday_date (holiday_date)
                )
            `);

            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_leave_balances (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    person_type ENUM('staff','rector') NOT NULL,
                    person_id INT NOT NULL,
                    leave_year INT NOT NULL,
                    casual_allocated DECIMAL(5,2) NOT NULL DEFAULT 12.00,
                    casual_used DECIMAL(5,2) NOT NULL DEFAULT 0.00,
                    sick_allocated DECIMAL(5,2) NOT NULL DEFAULT 12.00,
                    sick_used DECIMAL(5,2) NOT NULL DEFAULT 0.00,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    UNIQUE KEY unique_employee_leave_balance (person_type, person_id, leave_year)
                )
            `);

            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_leave_requests (
                    id INT AUTO_INCREMENT PRIMARY KEY,
                    person_type ENUM('staff','rector') NOT NULL,
                    person_id INT NOT NULL,
                    leave_type ENUM('Casual','Sick','Emergency','Personal') NOT NULL,
                    from_date DATE NOT NULL,
                    to_date DATE NOT NULL,
                    day_mode ENUM('Full Day','Half Day') NOT NULL DEFAULT 'Full Day',
                    half_day_portion ENUM('First Half','Second Half') NULL,
                    total_days DECIMAL(5,2) NOT NULL,
                    paid_days DECIMAL(5,2) NOT NULL DEFAULT 0.00,
                    unpaid_days DECIMAL(5,2) NOT NULL DEFAULT 0.00,
                    is_paid TINYINT(1) NOT NULL DEFAULT 0,
                    reason TEXT NOT NULL,
                    document_path VARCHAR(255) NULL,
                    status ENUM('Pending','Approved','Rejected','Cancelled') NOT NULL DEFAULT 'Pending',
                    admin_decision_reason VARCHAR(500) NULL,
                    policy_override_reason VARCHAR(500) NULL,
                    reviewed_by INT NULL,
                    reviewed_at DATETIME NULL,
                    cancelled_at DATETIME NULL,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    INDEX idx_emp_leave_person (person_type, person_id, status),
                    INDEX idx_emp_leave_dates (from_date, to_date)
                )
            `);

            await db.query(`
                CREATE TABLE IF NOT EXISTS employee_attendance_audit_logs (
                    id BIGINT AUTO_INCREMENT PRIMARY KEY,
                    attendance_id BIGINT NULL,
                    person_type ENUM('staff','rector') NOT NULL,
                    person_id INT NOT NULL,
                    attendance_date DATE NOT NULL,
                    action_type VARCHAR(50) NOT NULL,
                    old_status VARCHAR(50) NULL,
                    new_status VARCHAR(50) NULL,
                    reason VARCHAR(500) NULL,
                    acted_by_role VARCHAR(32) NOT NULL,
                    acted_by_id INT NOT NULL DEFAULT 0,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    INDEX idx_att_audit_person_date (person_type, person_id, attendance_date)
                )
            `);

            // Extend existing staff_attendance table safely
            const [saCols] = await db.query("SHOW COLUMNS FROM staff_attendance");
            const saColMap = Object.fromEntries(saCols.map((c) => [c.Field, c]));

            if (!saColMap.person_type) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN person_type ENUM('staff','rector') NOT NULL DEFAULT 'staff' AFTER id"
                );
            }
            if (saColMap.status && !String(saColMap.status.Type).includes("'Paid Leave'")) {
                await db.query(
                    "ALTER TABLE staff_attendance MODIFY COLUMN status ENUM('Present','Absent','Paid Leave','Unpaid Leave','Half Day','Late','Weekly Off','Holiday','Not Marked','Leave') NOT NULL DEFAULT 'Not Marked'"
                );
            }
            if (!saColMap.shift_name) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN shift_name VARCHAR(64) NOT NULL DEFAULT 'General Shift' AFTER status"
                );
            }
            if (!saColMap.is_overnight) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN is_overnight TINYINT(1) NOT NULL DEFAULT 0 AFTER shift_name"
                );
            }
            if (!saColMap.working_minutes) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN working_minutes INT NOT NULL DEFAULT 0 AFTER check_out_time"
                );
            }
            if (!saColMap.verification_status) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN verification_status ENUM('unverified','verified','corrected') NOT NULL DEFAULT 'unverified' AFTER working_minutes"
                );
            }
            if (!saColMap.verified_by) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN verified_by INT NULL AFTER verification_status"
                );
            }
            if (!saColMap.verified_at) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN verified_at DATETIME NULL AFTER verified_by"
                );
            }
            if (!saColMap.correction_reason) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN correction_reason VARCHAR(500) NULL AFTER verified_at"
                );
            }
            if (!saColMap.leave_request_id) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN leave_request_id INT NULL AFTER correction_reason"
                );
            }
            if (!saColMap.leave_day_portion) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN leave_day_portion ENUM('First Half','Second Half') NULL AFTER leave_request_id"
                );
            }
            if (!saColMap.leave_is_paid) {
                await db.query(
                    "ALTER TABLE staff_attendance ADD COLUMN leave_is_paid TINYINT(1) NULL AFTER leave_day_portion"
                );
            }

            const [saIdx] = await db.query("SHOW INDEX FROM staff_attendance");
            const saIdxNames = new Set(saIdx.map((i) => i.Key_name));
            if (saIdxNames.has("uq_staff_attendance_day")) {
                await db.query("ALTER TABLE staff_attendance DROP INDEX uq_staff_attendance_day");
            }
            if (!saIdxNames.has("uq_employee_attendance_day")) {
                await db.query(
                    "CREATE UNIQUE INDEX uq_employee_attendance_day ON staff_attendance (person_type, staff_id, attendance_date)"
                );
            }

            // Extend salary table with attendance & leave breakdown columns
            const [salCols] = await db.query("SHOW COLUMNS FROM salary");
            const salColNames = new Set(salCols.map((c) => c.Field));
            const salaryAdditions = [
                ["scheduled_working_days", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["present_days", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["paid_leave_days", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["unpaid_leave_days", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["absent_days", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["half_day_deductions", "DECIMAL(6,2) NOT NULL DEFAULT 0.00"],
                ["per_day_salary", "DECIMAL(10,2) NOT NULL DEFAULT 0.00"],
                ["attendance_deduction", "DECIMAL(10,2) NOT NULL DEFAULT 0.00"]
            ];
            for (const [col, def] of salaryAdditions) {
                if (!salColNames.has(col)) {
                    await db.query(`ALTER TABLE salary ADD COLUMN ${col} ${def}`);
                }
            }

            schemaReady = true;
        } finally {
            schemaPromise = null;
        }
    })();

    return schemaPromise;
}

async function getLeavePolicy(conn = db) {
    await ensureLeaveAttendanceSchema();
    const [rows] = await conn.query("SELECT * FROM employee_leave_policies WHERE id = 1 LIMIT 1");
    return rows[0];
}

async function getEmployeeSchedule(personType, personId, conn = db) {
    await ensureLeaveAttendanceSchema();
    const [rows] = await conn.query(
        "SELECT * FROM employee_schedules WHERE person_type = ? AND person_id = ? LIMIT 1",
        [personType, Number(personId)]
    );
    if (rows[0]) return rows[0];
    const policy = await getLeavePolicy(conn);
    return {
        person_type: personType,
        person_id: Number(personId),
        shift_name: "General Shift",
        shift_start: "09:00:00",
        shift_end: "18:00:00",
        is_overnight: 0,
        weekly_off_day: Number(policy?.default_weekly_off ?? 0),
        grace_minutes: 15
    };
}

async function getHolidaySet(fromIso, toIso, conn = db) {
    const [rows] = await conn.query(
        "SELECT DATE_FORMAT(holiday_date, '%Y-%m-%d') AS hd, title FROM employee_holidays WHERE holiday_date BETWEEN ? AND ?",
        [fromIso, toIso]
    );
    const map = new Map();
    for (const r of rows) map.set(r.hd, r.title);
    return map;
}

async function getOrCreateLeaveBalance(personType, personId, leaveYear, conn = db) {
    await ensureLeaveAttendanceSchema();
    const policy = await getLeavePolicy(conn);
    await conn.query(
        `INSERT IGNORE INTO employee_leave_balances
            (person_type, person_id, leave_year, casual_allocated, sick_allocated)
         VALUES (?, ?, ?, ?, ?)`,
        [
            personType,
            Number(personId),
            Number(leaveYear),
            Number(policy.casual_days_per_year || 12),
            Number(policy.sick_days_per_year || 12)
        ]
    );
    const [rows] = await conn.query(
        `SELECT * FROM employee_leave_balances WHERE person_type = ? AND person_id = ? AND leave_year = ? LIMIT 1`,
        [personType, Number(personId), Number(leaveYear)]
    );
    const b = rows[0];
    return {
        ...b,
        casual_remaining: round2(Number(b.casual_allocated) - Number(b.casual_used)),
        sick_remaining: round2(Number(b.sick_allocated) - Number(b.sick_used))
    };
}

async function computeWorkingLeaveDates({ personType, personId, fromDate, toDate, dayMode, conn = db }) {
    const policy = await getLeavePolicy(conn);
    const schedule = await getEmployeeSchedule(personType, personId, conn);
    const holidayMap = await getHolidaySet(fromDate, toDate, conn);
    const allDates = enumerateDatesInclusive(fromDate, toDate);
    const excludeOffs = Boolean(policy.exclude_weekly_offs_and_holidays);
    const workingDates = [];

    for (const d of allDates) {
        const dow = getDayOfWeekFromIso(d);
        const isWeeklyOff = dow === Number(schedule.weekly_off_day);
        const isHoliday = holidayMap.has(d);
        if (excludeOffs && (isWeeklyOff || isHoliday)) {
            continue;
        }
        workingDates.push(d);
    }

    const totalDays =
        dayMode === "Half Day"
            ? workingDates.length > 0
                ? 0.5
                : 0
            : workingDates.length;

    return { workingDates, totalDays, schedule, policy, holidayMap };
}

async function createEmployeeNotification(
    conn,
    { personId, personType, notificationType = "due", title, message, link, periodKey = null }
) {
    // Reuse salary_notifications for staff/rector/admin notifications without duplicate periodKey collisions
    await conn.query(
        `INSERT IGNORE INTO salary_notifications
            (person_id, person_type, salary_id, notification_type, title, message, link, period_key)
         VALUES (?, ?, NULL, ?, ?, ?, ?, ?)`,
        [Number(personId || 0), personType, notificationType, title, message, link, periodKey]
    );
}

/**
 * Recalculate attendance & leave salary deductions for an UNPAID salary record.
 * Never modifies already-paid salary records.
 */
async function recalculateUnpaidSalaryForEmployeePeriod(
    personType,
    personId,
    month,
    year,
    conn = db
) {
    await ensureLeaveAttendanceSchema();

    const [salRows] = await conn.query(
        `SELECT * FROM salary
         WHERE person_type = ? AND person_id = ? AND salary_month = ? AND salary_year = ?
           AND COALESCE(is_archived, 0) = 0
         LIMIT 1`,
        [personType, Number(personId), Number(month), Number(year)]
    );

    const salary = salRows[0];
    if (!salary || String(salary.payment_status).toLowerCase() === "paid") {
        return null;
    }

    const baseSalary = Number(salary.monthly_salary || 0);
    const policy = await getLeavePolicy(conn);
    const schedule = await getEmployeeSchedule(personType, personId, conn);

    const daysInMonth = new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate();
    const startIso = `${year}-${pad2(month)}-01`;
    const endIso = `${year}-${pad2(month)}-${pad2(daysInMonth)}`;
    const holidayMap = await getHolidaySet(startIso, endIso, conn);

    let scheduledWorkingDays = 0;
    for (let day = 1; day <= daysInMonth; day += 1) {
        const iso = `${year}-${pad2(month)}-${pad2(day)}`;
        const dow = getDayOfWeekFromIso(iso);
        if (dow === Number(schedule.weekly_off_day) || holidayMap.has(iso)) continue;
        scheduledWorkingDays += 1;
    }

    const [attRows] = await conn.query(
        `SELECT
            DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
            status,
            verification_status,
            leave_request_id,
            leave_is_paid
         FROM staff_attendance
         WHERE person_type = ? AND staff_id = ?
           AND attendance_date BETWEEN ? AND ?`,
        [personType, Number(personId), startIso, endIso]
    );

    let presentDays = 0;
    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;
    let absentDays = 0;
    let halfDayDeductions = 0;

    for (const r of attRows) {
        const dow = getDayOfWeekFromIso(r.attendance_date);
        const isOffOrHoliday = dow === Number(schedule.weekly_off_day) || holidayMap.has(r.attendance_date);
        if (isOffOrHoliday) continue;

        const st = String(r.status || "");
        if (st === "Present" || st === "Late") {
            presentDays += 1;
        } else if (st === "Paid Leave") {
            paidLeaveDays += 1;
        } else if (st === "Unpaid Leave") {
            unpaidLeaveDays += 1;
        } else if (st === "Absent") {
            // Do not deduct for unverified/incomplete attendance unless Admin verified/corrected it
            if (r.verification_status === "verified" || r.verification_status === "corrected") {
                absentDays += 1;
            }
        } else if (st === "Half Day") {
            presentDays += 0.5;
            if (r.leave_request_id) {
                if (Number(r.leave_is_paid) === 1) {
                    paidLeaveDays += 0.5;
                } else {
                    unpaidLeaveDays += 0.5;
                    halfDayDeductions += 0.5;
                }
            } else if (r.verification_status === "verified" || r.verification_status === "corrected") {
                halfDayDeductions += 0.5;
            }
        }
    }

    const perDaySalary =
        scheduledWorkingDays > 0 && baseSalary > 0
            ? round2(baseSalary / scheduledWorkingDays)
            : 0;

    const deductibleAbsent = Number(policy.deduct_unauthorized_absence) === 1 ? absentDays : 0;
    const deductibleDays = round2(unpaidLeaveDays + deductibleAbsent + halfDayDeductions);
    const attendanceDeduction =
        baseSalary > 0
            ? Math.min(baseSalary, round2(perDaySalary * deductibleDays))
            : 0;

    const cycle = computeSalaryCycleStatus({
        ...salary,
        monthly_salary: baseSalary,
        attendance_deduction: attendanceDeduction
    });

    await conn.query(
        `UPDATE salary
         SET
            scheduled_working_days = ?,
            present_days = ?,
            paid_leave_days = ?,
            unpaid_leave_days = ?,
            absent_days = ?,
            half_day_deductions = ?,
            per_day_salary = ?,
            attendance_deduction = ?,
            overdue_days = ?,
            late_compensation = ?,
            total_payable = ?
         WHERE id = ? AND payment_status = 'pending'`,
        [
            scheduledWorkingDays,
            presentDays,
            paidLeaveDays,
            unpaidLeaveDays,
            absentDays,
            halfDayDeductions,
            perDaySalary,
            attendanceDeduction,
            cycle.overdue_days,
            cycle.late_compensation,
            cycle.total_payable,
            salary.id
        ]
    );

    return {
        salary_id: salary.id,
        scheduledWorkingDays,
        presentDays,
        paidLeaveDays,
        unpaidLeaveDays,
        absentDays,
        halfDayDeductions,
        perDaySalary,
        attendanceDeduction,
        totalPayable: cycle.total_payable
    };
}

/**
 * Determine which shift date an employee belongs to right now (supports overnight shifts).
 */
function resolveShiftDateForCheckIn(schedule, nowDate = new Date()) {
    const now = getKolkataTimeParts(nowDate);
    if (!Number(schedule.is_overnight)) {
        return { shiftDate: now.isoDate, now };
    }
    const endMin = parseTimeToMinutes(schedule.shift_end);
    // If current time is before shift end + 2h grace on an overnight shift, it belongs to yesterday's shift start
    if (now.totalMinutes <= endMin + 120) {
        return { shiftDate: addDaysIso(now.isoDate, -1), now };
    }
    return { shiftDate: now.isoDate, now };
}

module.exports = {
    KOLKATA_TZ,
    round2,
    pad2,
    getKolkataTimeParts,
    addDaysIso,
    getDayOfWeekFromIso,
    enumerateDatesInclusive,
    parseTimeToMinutes,
    computeWorkingMinutes,
    ensureLeaveAttendanceSchema,
    getLeavePolicy,
    getEmployeeSchedule,
    getHolidaySet,
    getOrCreateLeaveBalance,
    computeWorkingLeaveDates,
    createEmployeeNotification,
    recalculateUnpaidSalaryForEmployeePeriod,
    resolveShiftDateForCheckIn
};
