const operations = require("../operations/leaveAttendanceService");
const db = require("../config/database");
const { getKolkataDateParts, computeSalaryCycleStatus } = require("./salaryService");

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
    hour12: false,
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
    totalMinutes: hour * 60 + minute,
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
      await db.run(operations.createEmployeeLeavePolicies1, []);
      schemaReady = true;
    } finally {
      schemaPromise = null;
    }
  })();

  return schemaPromise;
}

async function getLeavePolicy(conn = db) {
  await ensureLeaveAttendanceSchema();
  const [rows] = await conn.run(operations.readEmployeeLeavePolicies1, []);
  return rows[0];
}

async function getEmployeeSchedule(personType, personId, conn = db) {
  await ensureLeaveAttendanceSchema();
  const [rows] = await conn.run(operations.readEmployeeSchedules2, [personType, Number(personId)]);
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
    grace_minutes: 15,
  };
}

async function getHolidaySet(fromIso, toIso, conn = db) {
  const [rows] = await conn.run(operations.readEmployeeHolidays2, [fromIso, toIso]);
  const map = new Map();
  for (const r of rows) map.set(r.hd, r.title);
  return map;
}

async function getOrCreateLeaveBalance(personType, personId, leaveYear, conn = db) {
  await ensureLeaveAttendanceSchema();
  const policy = await getLeavePolicy(conn);
  await conn.run(operations.createEmployeeLeaveBalances1, [
    personType,
    Number(personId),
    Number(leaveYear),
    Number(policy.casual_days_per_year || 12),
    Number(policy.sick_days_per_year || 12),
  ]);
  const [rows] = await conn.run(operations.readEmployeeLeaveBalances1, [
    personType,
    Number(personId),
    Number(leaveYear),
  ]);
  const b = rows[0];
  return {
    ...b,
    casual_remaining: round2(Number(b.casual_allocated) - Number(b.casual_used)),
    sick_remaining: round2(Number(b.sick_allocated) - Number(b.sick_used)),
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

  const totalDays = dayMode === "Half Day" ? (workingDates.length > 0 ? 0.5 : 0) : workingDates.length;

  return { workingDates, totalDays, schedule, policy, holidayMap };
}

async function createEmployeeNotification(
  conn,
  { personId, personType, notificationType = "due", title, message, link, periodKey = null },
) {
  // Reuse salary_notifications for staff/rector/admin notifications without duplicate periodKey collisions
  await conn.run(operations.createSalaryNotifications3, [
    Number(personId || 0),
    personType,
    notificationType,
    title,
    message,
    link,
    periodKey,
  ]);
}

/**
 * Recalculate attendance & leave salary deductions for an UNPAID salary record.
 * Never modifies already-paid salary records.
 */
async function recalculateUnpaidSalaryForEmployeePeriod(personType, personId, month, year, conn = db) {
  await ensureLeaveAttendanceSchema();

  const [salRows] = await conn.run(operations.readSalary22, [
    personType,
    Number(personId),
    Number(month),
    Number(year),
  ]);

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

  const [attRows] = await conn.run(operations.readStaffAttendance11, [
    personType,
    Number(personId),
    startIso,
    endIso,
  ]);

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
    scheduledWorkingDays > 0 && baseSalary > 0 ? round2(baseSalary / scheduledWorkingDays) : 0;

  const deductibleAbsent = Number(policy.deduct_unauthorized_absence) === 1 ? absentDays : 0;
  const deductibleDays = round2(unpaidLeaveDays + deductibleAbsent + halfDayDeductions);
  const attendanceDeduction = baseSalary > 0 ? Math.min(baseSalary, round2(perDaySalary * deductibleDays)) : 0;

  const cycle = computeSalaryCycleStatus({
    ...salary,
    monthly_salary: baseSalary,
    attendance_deduction: attendanceDeduction,
  });

  await conn.run(operations.updateSalary8, [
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
    salary.id,
  ]);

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
    totalPayable: cycle.total_payable,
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
  resolveShiftDateForCheckIn,
};
