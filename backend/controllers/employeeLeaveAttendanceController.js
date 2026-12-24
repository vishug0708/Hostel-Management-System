const operations = require("../operations/employeeLeaveAttendanceController");
const jwt = require("jsonwebtoken");
const db = require("../config/database");
const {
  round2,
  pad2,
  getKolkataTimeParts,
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
} = require("../services/leaveAttendanceService");

const requireAdmin = (req, res) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const secret = process.env.JWT_SECRET;
  if (!token || !secret) {
    res.status(401).json({ success: false, message: "Unauthorized. Admin token required." });
    return null;
  }
  try {
    const decoded = jwt.verify(token, secret);
    if (String(decoded.role || "").toLowerCase() !== "admin") {
      res.status(403).json({ success: false, message: "Admin access only." });
      return null;
    }
    return decoded;
  } catch {
    res.status(401).json({ success: false, message: "Invalid or expired admin token." });
    return null;
  }
};

const resolveRectorFromRequest = async (req, res) => {
  const rectorId = Number(req.user?.id);
  const [rows] = await db.run(operations.readRectors5, [rectorId]);
  if (!rows[0]) {
    res.status(401).json({ success: false, message: "Rector account not found." });
    return null;
  }
  if (String(rows[0].status || "").toLowerCase() !== "active") {
    res.status(403).json({ success: false, message: "Your account has been deactivated." });
    return null;
  }
  return { personType: "rector", personId: rows[0].id, employee: rows[0] };
};

const resolveStaffFromRequest = async (req, res) => {
  const staffId = Number(req.user?.id);
  if (!Number.isInteger(staffId) || staffId <= 0) {
    res.status(401).json({ success: false, message: "Invalid staff authentication." });
    return null;
  }
  const [rows] = await db.run(operations.readStaff7, [staffId]);
  if (!rows[0]) {
    res.status(401).json({ success: false, message: "Staff account not found." });
    return null;
  }
  if (String(rows[0].status || "").toLowerCase() !== "active") {
    res.status(403).json({ success: false, message: "Your account has been deactivated." });
    return null;
  }
  return { personType: "staff", personId: rows[0].id, employee: rows[0] };
};

const resolveEmployee = async (req, res, forcedType) => {
  if (forcedType === "rector") return resolveRectorFromRequest(req, res);
  return resolveStaffFromRequest(req, res);
};

// ============================================================================
// EMPLOYEE LEAVE ENDPOINTS (STAFF & RECTOR)
// ============================================================================

const getMyLeaves = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const { year } = getKolkataTimeParts();
    const policy = await getLeavePolicy();
    const schedule = await getEmployeeSchedule(actor.personType, actor.personId);
    const balance = await getOrCreateLeaveBalance(actor.personType, actor.personId, year);

    const [leaves] = await db.run(operations.readEmployeeLeaveRequests1, [actor.personType, actor.personId]);

    return res.json({
      success: true,
      leaves,
      balance,
      policy,
      schedule,
    });
  } catch (error) {
    console.error("Get my leaves error:", error);
    return res.status(500).json({ success: false, message: "Failed to load leave history." });
  }
};

const applyLeave = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const {
      leave_type: leaveType,
      from_date: fromDate,
      to_date: toDate,
      day_mode: dayMode = "Full Day",
      half_day_portion: halfDayPortion = null,
      reason,
    } = req.body || {};

    if (!["Casual", "Sick", "Emergency", "Personal"].includes(leaveType)) {
      return res
        .status(400)
        .json({ success: false, field: "leave_type", message: "Please select a valid leave type." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromDate || ""))) {
      return res
        .status(400)
        .json({ success: false, field: "from_date", message: "Valid From Date is required." });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(toDate || ""))) {
      return res.status(400).json({ success: false, field: "to_date", message: "Valid To Date is required." });
    }
    if (fromDate > toDate) {
      return res
        .status(400)
        .json({ success: false, field: "to_date", message: "To Date cannot be earlier than From Date." });
    }
    if (!["Full Day", "Half Day"].includes(dayMode)) {
      return res.status(400).json({ success: false, field: "day_mode", message: "Invalid day mode." });
    }
    if (dayMode === "Half Day") {
      if (fromDate !== toDate) {
        return res.status(400).json({
          success: false,
          field: "to_date",
          message: "Half-day leave must be for a single date.",
        });
      }
      if (!["First Half", "Second Half"].includes(halfDayPortion)) {
        return res.status(400).json({
          success: false,
          field: "half_day_portion",
          message: "Please select the applicable shift portion for half-day leave.",
        });
      }
    }
    const cleanReason = String(reason || "").trim();
    if (cleanReason.length < 5) {
      return res.status(400).json({
        success: false,
        field: "reason",
        message: "Please enter a valid leave reason (minimum 5 characters).",
      });
    }

    const policy = await getLeavePolicy();
    if (dayMode === "Half Day" && !Number(policy.allow_half_day)) {
      return res.status(400).json({
        success: false,
        field: "day_mode",
        message: "Half-day leave is currently disabled by Admin policy.",
      });
    }

    const [overlaps] = await db.run(operations.readEmployeeLeaveRequests2, [
      actor.personType,
      actor.personId,
      fromDate,
      toDate,
    ]);
    if (overlaps[0]) {
      return res.status(409).json({
        success: false,
        field: "from_date",
        message: `You already have a ${overlaps[0].status.toLowerCase()} leave request overlapping these dates.`,
      });
    }

    const { totalDays } = await computeWorkingLeaveDates({
      personType: actor.personType,
      personId: actor.personId,
      fromDate,
      toDate,
      dayMode,
    });

    if (totalDays <= 0) {
      return res.status(400).json({
        success: false,
        field: "from_date",
        message: "Selected dates fall entirely on scheduled weekly offs or holidays.",
      });
    }

    const docPath = req.file ? `/uploads/leave-docs/${req.file.filename}` : null;

    const [insertRes] = await db.run(operations.createEmployeeLeaveRequests1, [
      actor.personType,
      actor.personId,
      leaveType,
      fromDate,
      toDate,
      dayMode,
      dayMode === "Half Day" ? halfDayPortion : null,
      totalDays,
      cleanReason,
      docPath,
    ]);

    const empCode = actor.personType === "staff" ? actor.employee.staff_id : actor.employee.rector_id;
    await createEmployeeNotification(db, {
      personId: 0,
      personType: "admin",
      notificationType: "due",
      title: "New Leave Request",
      message: `${actor.employee.name} (${empCode}) requested ${totalDays} day(s) of ${leaveType} leave (${fromDate} to ${toDate}).`,
      link: "/admin/leaves",
      periodKey: `emp-leave-req-${insertRes.insertId}`,
    });

    return res.status(201).json({
      success: true,
      message: "Leave request submitted successfully.",
      leaveId: insertRes.insertId,
    });
  } catch (error) {
    console.error("Apply leave error:", error);
    return res.status(500).json({ success: false, message: "Failed to submit leave request." });
  }
};

const cancelMyLeave = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const leaveId = Number(req.params.id);
    const [rows] = await db.run(operations.readEmployeeLeaveRequests3, [
      leaveId,
      actor.personType,
      actor.personId,
    ]);

    const leave = rows[0];
    if (!leave) {
      return res.status(404).json({ success: false, message: "Leave request not found." });
    }
    if (leave.status === "Approved") {
      return res.status(403).json({
        success: false,
        message: "Approved leave cancellation requires Admin authorization.",
      });
    }
    if (leave.status !== "Pending") {
      return res.status(400).json({
        success: false,
        message: `Cannot cancel a leave request with status ${leave.status}.`,
      });
    }

    await db.run(operations.updateEmployeeLeaveRequests1, [leave.id]);

    return res.json({ success: true, message: "Pending leave request cancelled successfully." });
  } catch (error) {
    console.error("Cancel leave error:", error);
    return res.status(500).json({ success: false, message: "Failed to cancel leave request." });
  }
};

// ============================================================================
// EMPLOYEE ATTENDANCE ENDPOINTS (STAFF & RECTOR)
// ============================================================================

const getMyAttendance = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const nowParts = getKolkataTimeParts();
    const month = Number(req.query.month) || nowParts.month;
    const year = Number(req.query.year) || nowParts.year;

    const schedule = await getEmployeeSchedule(actor.personType, actor.personId);
    const { shiftDate } = resolveShiftDateForCheckIn(schedule);

    const [todayRows] = await db.run(operations.readStaffAttendance1, [
      actor.personType,
      actor.personId,
      shiftDate,
    ]);

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startIso = `${year}-${pad2(month)}-01`;
    const endIso = `${year}-${pad2(month)}-${pad2(daysInMonth)}`;

    const [records] = await db.run(operations.readStaffAttendance2, [
      actor.personType,
      actor.personId,
      startIso,
      endIso,
    ]);

    const holidayMap = await getHolidaySet(startIso, endIso);
    const summary = {
      month,
      year,
      scheduledWorkingDays: 0,
      presentDays: 0,
      paidLeaveDays: 0,
      unpaidLeaveDays: 0,
      absentDays: 0,
      halfDays: 0,
      lateDays: 0,
    };

    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = `${year}-${pad2(month)}-${pad2(d)}`;
      if (getDayOfWeekFromIso(iso) !== Number(schedule.weekly_off_day) && !holidayMap.has(iso)) {
        summary.scheduledWorkingDays += 1;
      }
    }
    for (const r of records) {
      const st = String(r.status || "");
      if (st === "Present") summary.presentDays += 1;
      else if (st === "Late") {
        summary.presentDays += 1;
        summary.lateDays += 1;
      } else if (st === "Paid Leave") summary.paidLeaveDays += 1;
      else if (st === "Unpaid Leave") summary.unpaidLeaveDays += 1;
      else if (st === "Absent") summary.absentDays += 1;
      else if (st === "Half Day") summary.halfDays += 1;
    }

    return res.json({
      success: true,
      todayDate: shiftDate,
      today: todayRows[0] || null,
      schedule,
      summary,
      records,
    });
  } catch (error) {
    console.error("Get my attendance error:", error);
    return res.status(500).json({ success: false, message: "Failed to load attendance." });
  }
};

const checkInAttendance = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const schedule = await getEmployeeSchedule(actor.personType, actor.personId);
    const { shiftDate, now } = resolveShiftDateForCheckIn(schedule);

    const [existingRows] = await db.run(operations.readStaffAttendance3, [
      actor.personType,
      actor.personId,
      shiftDate,
    ]);
    const existing = existingRows[0];

    if (existing) {
      if (existing.status === "Paid Leave" || existing.status === "Unpaid Leave") {
        return res.status(400).json({
          success: false,
          message: "Check-in is disabled during an approved full-day leave.",
        });
      }
      if (existing.check_in_time) {
        return res.status(409).json({
          success: false,
          message: "You have already checked in for today's shift.",
        });
      }
    }

    const shiftStartMin = parseTimeToMinutes(schedule.shift_start);
    const isHalfDayLeave = existing && existing.status === "Half Day" && existing.leave_request_id;
    const isLate =
      !isHalfDayLeave &&
      !Number(schedule.is_overnight) &&
      now.totalMinutes > shiftStartMin + Number(schedule.grace_minutes || 15);
    const targetStatus = isHalfDayLeave ? "Half Day" : isLate ? "Late" : "Present";

    if (existing) {
      await db.run(operations.updateStaffAttendance1, [
        targetStatus,
        now.timeStr,
        schedule.shift_name,
        Number(schedule.is_overnight || 0),
        existing.id,
      ]);
    } else {
      await db.run(operations.createStaffAttendance1, [
        actor.personType,
        actor.personId,
        shiftDate,
        targetStatus,
        schedule.shift_name,
        Number(schedule.is_overnight || 0),
        now.timeStr,
      ]);
    }

    return res.json({
      success: true,
      message: `Checked in at ${now.timeStr} IST.`,
      check_in_time: now.timeStr,
      attendance_date: shiftDate,
      status: targetStatus,
    });
  } catch (error) {
    console.error("Check-in error:", error);
    return res.status(500).json({ success: false, message: "Failed to check in." });
  }
};

const checkOutAttendance = (forcedType) => async (req, res) => {
  try {
    const actor = await resolveEmployee(req, res, forcedType);
    if (!actor) return;
    await ensureLeaveAttendanceSchema();

    const schedule = await getEmployeeSchedule(actor.personType, actor.personId);
    const { shiftDate, now } = resolveShiftDateForCheckIn(schedule);

    const [existingRows] = await db.run(operations.readStaffAttendance4, [
      actor.personType,
      actor.personId,
      shiftDate,
    ]);
    const existing = existingRows[0];

    if (!existing || !existing.check_in_time) {
      return res.status(400).json({
        success: false,
        message: "Cannot check out before checking in for today's shift.",
      });
    }
    if (existing.check_out_time) {
      return res.status(409).json({
        success: false,
        message: "You have already checked out for today's shift.",
      });
    }

    const workingMinutes = computeWorkingMinutes(
      existing.check_in_time,
      now.timeStr,
      Boolean(existing.is_overnight || schedule.is_overnight),
    );

    await db.run(operations.updateStaffAttendance2, [now.timeStr, workingMinutes, existing.id]);

    return res.json({
      success: true,
      message: `Checked out at ${now.timeStr} IST.`,
      check_out_time: now.timeStr,
      working_minutes: workingMinutes,
    });
  } catch (error) {
    console.error("Check-out error:", error);
    return res.status(500).json({ success: false, message: "Failed to check out." });
  }
};

// ============================================================================
// ADMIN LEAVE MANAGEMENT ENDPOINTS
// ============================================================================

const adminListLeaves = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const conditions = ["all;"];
    const params = [];

    if (req.query.person_type === "staff" || req.query.person_type === "rector") {
      conditions.push("person_type;");
      params.push(req.query.person_type);
    }
    if (["Pending", "Approved", "Rejected", "Cancelled"].includes(req.query.status)) {
      conditions.push("status;");
      params.push(req.query.status);
    }

    const [rows] = await db.run(operations.readEmployeeLeaveRequests4, params, { flags: conditions });

    return res.json({ success: true, leaves: rows });
  } catch (error) {
    console.error("Admin list leaves error:", error);
    return res.status(500).json({ success: false, message: "Failed to load leave requests." });
  }
};

const adminGetLeaveDetails = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const leaveId = Number(req.params.id);
    const [rows] = await db.run(operations.readEmployeeLeaveRequests5, [leaveId]);
    const leave = rows[0];
    if (!leave) return res.status(404).json({ success: false, message: "Leave request not found." });

    const leaveYear = Number(String(leave.from_date).slice(0, 4));
    const balance = await getOrCreateLeaveBalance(leave.person_type, leave.person_id, leaveYear);
    const policy = await getLeavePolicy();
    const [recentAttendance] = await db.run(operations.readStaffAttendance5, [
      leave.person_type,
      leave.person_id,
    ]);

    return res.json({ success: true, leave, balance, policy, recentAttendance });
  } catch (error) {
    console.error("Admin get leave details error:", error);
    return res.status(500).json({ success: false, message: "Failed to load leave details." });
  }
};

const adminApproveLeave = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const leaveId = Number(req.params.id);
  const {
    decision_mode: decisionMode = "auto", // auto | paid | unpaid
    admin_decision_reason: decisionReason = "",
    policy_override_reason: overrideReason = "",
  } = req.body || {};

  let conn;
  try {
    await ensureLeaveAttendanceSchema();
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.run(operations.readEmployeeLeaveRequests6, [leaveId]);
    const leave = rows[0];
    if (!leave) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Leave request not found." });
    }
    if (leave.status !== "Pending") {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Leave is already ${leave.status}.` });
    }

    const policy = await getLeavePolicy(conn);
    const leaveYear = Number(String(leave.from_iso).slice(0, 4));
    const balance = await getOrCreateLeaveBalance(leave.person_type, leave.person_id, leaveYear, conn);
    const { workingDates, totalDays, schedule } = await computeWorkingLeaveDates({
      personType: leave.person_type,
      personId: leave.person_id,
      fromDate: leave.from_iso,
      toDate: leave.to_iso,
      dayMode: leave.day_mode,
      conn,
    });

    let paidDays = 0;
    let unpaidDays = 0;
    let usedOverride = false;

    if (decisionMode === "unpaid") {
      paidDays = 0;
      unpaidDays = totalDays;
      if (leave.leave_type === "Casual" || leave.leave_type === "Sick") usedOverride = true;
    } else if (decisionMode === "paid") {
      if (leave.leave_type === "Personal" && policy.personal_policy === "unpaid") usedOverride = true;
      paidDays = totalDays;
      unpaidDays = 0;
    } else {
      // Auto policy calculation
      if (leave.leave_type === "Personal") {
        if (policy.personal_policy === "paid") paidDays = totalDays;
        else unpaidDays = totalDays;
      } else if (leave.leave_type === "Emergency") {
        if (policy.emergency_policy === "paid") paidDays = totalDays;
        else if (policy.emergency_policy === "unpaid") unpaidDays = totalDays;
        else {
          // Admin decision required — default to unpaid unless paid explicitly chosen
          unpaidDays = totalDays;
        }
      } else {
        const avail =
          leave.leave_type === "Casual" ? Number(balance.casual_remaining) : Number(balance.sick_remaining);
        if (avail >= totalDays) {
          paidDays = totalDays;
        } else if (avail > 0 && Number(policy.excess_paid_becomes_unpaid)) {
          paidDays = round2(avail);
          unpaidDays = round2(totalDays - paidDays);
        } else if (Number(policy.allow_negative_balance)) {
          paidDays = totalDays;
        } else if (Number(policy.excess_paid_becomes_unpaid)) {
          unpaidDays = totalDays;
        } else {
          await conn.rollback();
          return res.status(400).json({
            success: false,
            message: `Insufficient ${leave.leave_type} leave balance (${avail} remaining).`,
          });
        }
      }
    }

    if (usedOverride && String(overrideReason || "").trim().length < 3) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        field: "policy_override_reason",
        message: "A policy override reason is required for exceptional approvals.",
      });
    }

    // Deduct leave balance if paidDays > 0 on Casual/Sick
    if (paidDays > 0 && (leave.leave_type === "Casual" || leave.leave_type === "Sick")) {
      const col = leave.leave_type === "Casual" ? "casual_used" : "sick_used";
      await conn.run(
        operations.updateEmployeeLeaveBalances1,
        [paidDays, leave.person_type, leave.person_id, leaveYear],
        { col },
      );
    }

    await conn.run(operations.updateEmployeeLeaveRequests2, [
      totalDays,
      paidDays,
      unpaidDays,
      paidDays > 0 ? 1 : 0,
      String(decisionReason || "").trim() || null,
      String(overrideReason || "").trim() || null,
      Number(admin.id || 0),
      leave.id,
    ]);

    // Synchronize attendance for each working date
    const touchedPeriods = new Set();
    let remainingPaidUnits = paidDays;

    for (const isoDate of workingDates) {
      const unit = leave.day_mode === "Half Day" ? 0.5 : 1;
      const dateIsPaid = remainingPaidUnits >= unit ? 1 : 0;
      if (dateIsPaid) remainingPaidUnits = round2(remainingPaidUnits - unit);

      const targetStatus =
        leave.day_mode === "Half Day" ? "Half Day" : dateIsPaid ? "Paid Leave" : "Unpaid Leave";

      const [attRows] = await conn.run(operations.readStaffAttendance6, [
        leave.person_type,
        leave.person_id,
        isoDate,
      ]);
      const curAtt = attRows[0];

      // Do not silently overwrite verified physical check-in/out conflicts
      if (
        curAtt &&
        curAtt.verification_status === "verified" &&
        (curAtt.status === "Present" || curAtt.status === "Late")
      ) {
        await conn.run(operations.createEmployeeAttendanceAuditLogs1, [
          curAtt.id,
          leave.person_type,
          leave.person_id,
          isoDate,
          curAtt.status,
          curAtt.status,
          `Verified attendance preserved during leave #${leave.id} approval`,
          Number(admin.id || 0),
        ]);
      } else if (curAtt) {
        await conn.run(operations.updateStaffAttendance3, [
          targetStatus,
          leave.id,
          leave.day_mode === "Half Day" ? leave.half_day_portion : null,
          dateIsPaid,
          Number(admin.id || 0),
          `Approved ${leave.leave_type} Leave (#${leave.id})`,
          curAtt.id,
        ]);
        await conn.run(operations.createEmployeeAttendanceAuditLogs2, [
          curAtt.id,
          leave.person_type,
          leave.person_id,
          isoDate,
          curAtt.status,
          targetStatus,
          `Leave #${leave.id} approved`,
          Number(admin.id || 0),
        ]);
      } else {
        const [insAtt] = await conn.run(operations.createStaffAttendance2, [
          leave.person_type,
          leave.person_id,
          isoDate,
          targetStatus,
          schedule.shift_name,
          Number(schedule.is_overnight || 0),
          Number(admin.id || 0),
          leave.id,
          leave.day_mode === "Half Day" ? leave.half_day_portion : null,
          dateIsPaid,
          `Approved ${leave.leave_type} Leave (#${leave.id})`,
        ]);
        await conn.run(operations.createEmployeeAttendanceAuditLogs3, [
          insAtt.insertId,
          leave.person_type,
          leave.person_id,
          isoDate,
          targetStatus,
          `Leave #${leave.id} approved`,
          Number(admin.id || 0),
        ]);
      }

      const [yStr, mStr] = isoDate.split("-");
      touchedPeriods.add(`${Number(yStr)}-${Number(mStr)}`);
    }

    for (const p of touchedPeriods) {
      const [yNum, mNum] = p.split("-").map(Number);
      await recalculateUnpaidSalaryForEmployeePeriod(leave.person_type, leave.person_id, mNum, yNum, conn);
    }

    await createEmployeeNotification(conn, {
      personId: leave.person_id,
      personType: leave.person_type,
      notificationType: "due",
      title: "Leave Approved",
      message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) has been approved (${paidDays} paid, ${unpaidDays} unpaid day(s)).`,
      link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
      periodKey: `emp-leave-dec-${leave.id}-approved`,
    });

    await conn.commit();
    return res.json({
      success: true,
      message: "Leave approved and synchronized with attendance and salary.",
      paid_days: paidDays,
      unpaid_days: unpaidDays,
    });
  } catch (error) {
    if (conn) await conn.rollback();
    console.error("Admin approve leave error:", error);
    return res.status(500).json({ success: false, message: "Failed to approve leave request." });
  } finally {
    if (conn) conn.release();
  }
};

const adminRejectLeave = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;
  try {
    await ensureLeaveAttendanceSchema();
    const leaveId = Number(req.params.id);
    const reason = String(req.body?.reason || req.body?.admin_decision_reason || "").trim();
    if (reason.length < 3) {
      return res.status(400).json({
        success: false,
        field: "reason",
        message: "Rejection reason is required.",
      });
    }

    const [rows] = await db.run(operations.readEmployeeLeaveRequests7, [leaveId]);
    const leave = rows[0];
    if (!leave) return res.status(404).json({ success: false, message: "Leave request not found." });
    if (leave.status !== "Pending") {
      return res.status(400).json({ success: false, message: `Leave is already ${leave.status}.` });
    }

    await db.run(operations.updateEmployeeLeaveRequests3, [reason, Number(admin.id || 0), leave.id]);

    await createEmployeeNotification(db, {
      personId: leave.person_id,
      personType: leave.person_type,
      notificationType: "due",
      title: "Leave Rejected",
      message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) was rejected. Reason: ${reason}`,
      link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
      periodKey: `emp-leave-dec-${leave.id}-rejected`,
    });

    return res.json({ success: true, message: "Leave request rejected." });
  } catch (error) {
    console.error("Admin reject leave error:", error);
    return res.status(500).json({ success: false, message: "Failed to reject leave request." });
  }
};

const adminCancelApprovedLeave = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const leaveId = Number(req.params.id);
  const reason = String(req.body?.reason || "Cancelled by Admin").trim();

  let conn;
  try {
    await ensureLeaveAttendanceSchema();
    conn = await db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.run(operations.readEmployeeLeaveRequests8, [leaveId]);
    const leave = rows[0];
    if (!leave) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Leave request not found." });
    }
    if (leave.status !== "Approved" && leave.status !== "Pending") {
      await conn.rollback();
      return res.status(400).json({ success: false, message: `Leave is already ${leave.status}.` });
    }

    const wasApproved = leave.status === "Approved";
    await conn.run(operations.updateEmployeeLeaveRequests4, [reason, leave.id]);

    if (wasApproved) {
      // Restore Casual/Sick balance
      const leaveYear = Number(String(leave.from_iso).slice(0, 4));
      if (Number(leave.paid_days || 0) > 0 && (leave.leave_type === "Casual" || leave.leave_type === "Sick")) {
        const col = leave.leave_type === "Casual" ? "casual_used" : "sick_used";
        await conn.run(
          operations.updateEmployeeLeaveBalances2,
          [Number(leave.paid_days), leave.person_type, leave.person_id, leaveYear],
          { col },
        );
      }

      // Recalculate attendance rows linked to this leave
      const [attRows] = await conn.run(operations.readStaffAttendance7, [leave.id]);
      const touchedPeriods = new Set();
      for (const att of attRows) {
        const [yStr, mStr] = att.att_iso.split("-");
        touchedPeriods.add(`${Number(yStr)}-${Number(mStr)}`);

        if (att.check_in_time) {
          await conn.run(operations.updateStaffAttendance4, [att.id]);
        } else {
          await conn.run(operations.removeStaffAttendance1, [att.id]);
        }

        await conn.run(operations.createEmployeeAttendanceAuditLogs4, [
          att.id,
          leave.person_type,
          leave.person_id,
          att.att_iso,
          att.status,
          att.check_in_time ? "Present" : "Not Marked",
          reason,
          Number(admin.id || 0),
        ]);
      }

      for (const p of touchedPeriods) {
        const [yNum, mNum] = p.split("-").map(Number);
        await recalculateUnpaidSalaryForEmployeePeriod(leave.person_type, leave.person_id, mNum, yNum, conn);
      }
    }

    await createEmployeeNotification(conn, {
      personId: leave.person_id,
      personType: leave.person_type,
      notificationType: "due",
      title: "Leave Cancelled",
      message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) has been cancelled by Admin. Reason: ${reason}`,
      link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
      periodKey: `emp-leave-dec-${leave.id}-cancelled`,
    });

    await conn.commit();
    return res.json({
      success: true,
      message: "Leave cancelled, balances restored, and attendance/salary recalculated.",
    });
  } catch (error) {
    if (conn) await conn.rollback();
    console.error("Admin cancel leave error:", error);
    return res.status(500).json({ success: false, message: "Failed to cancel leave." });
  } finally {
    if (conn) conn.release();
  }
};

// ============================================================================
// ADMIN POLICY & HOLIDAY SETTINGS
// ============================================================================

const adminGetLeaveSettings = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    const policy = await getLeavePolicy();
    const [holidays] = await db.run(operations.readEmployeeHolidays1, []);
    return res.json({ success: true, policy, holidays });
  } catch (error) {
    console.error("Get leave settings error:", error);
    return res.status(500).json({ success: false, message: "Failed to load leave settings." });
  }
};

const adminUpdateLeavePolicy = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const b = req.body || {};
    await db.run(operations.updateEmployeeLeavePolicies1, [
      Number(b.casual_days_per_year ?? 12),
      Number(b.sick_days_per_year ?? 12),
      b.emergency_policy || "admin_decision",
      b.personal_policy || "unpaid",
      b.allow_half_day ? 1 : 0,
      b.allow_negative_balance ? 1 : 0,
      b.excess_paid_becomes_unpaid ? 1 : 0,
      b.exclude_weekly_offs_and_holidays ? 1 : 0,
      b.deduct_unauthorized_absence ? 1 : 0,
      b.deduct_late_arrival ? 1 : 0,
      Number(b.default_weekly_off ?? 0),
    ]);
    const policy = await getLeavePolicy();
    return res.json({ success: true, message: "Leave policy updated.", policy });
  } catch (error) {
    console.error("Update leave policy error:", error);
    return res.status(500).json({ success: false, message: "Failed to update leave policy." });
  }
};

const adminAddHoliday = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const { holiday_date: holidayDate, title } = req.body || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(holidayDate || "")) || !String(title || "").trim()) {
      return res.status(400).json({ success: false, message: "Valid date and title are required." });
    }
    await db.run(operations.createEmployeeHolidays1, [holidayDate, String(title).trim()]);
    return res.json({ success: true, message: "Holiday saved." });
  } catch (error) {
    console.error("Add holiday error:", error);
    return res.status(500).json({ success: false, message: "Failed to save holiday." });
  }
};

const adminDeleteHoliday = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await db.run(operations.removeEmployeeHolidays1, [Number(req.params.id)]);
    return res.json({ success: true, message: "Holiday removed." });
  } catch (error) {
    console.error("Delete holiday error:", error);
    return res.status(500).json({ success: false, message: "Failed to remove holiday." });
  }
};

// ============================================================================
// ADMIN ATTENDANCE MANAGEMENT ENDPOINTS
// ============================================================================

const adminGetAttendance = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const nowParts = getKolkataTimeParts();
    const dateFilter = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || "")) ? req.query.date : null;
    const month = Number(req.query.month) || nowParts.month;
    const year = Number(req.query.year) || nowParts.year;
    const personTypeFilter =
      req.query.person_type === "staff" || req.query.person_type === "rector" ? req.query.person_type : null;

    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const startIso = dateFilter || `${year}-${pad2(month)}-01`;
    const endIso = dateFilter || `${year}-${pad2(month)}-${pad2(daysInMonth)}`;

    const conditions = ["attendance_date;"];
    const params = [startIso, endIso];
    if (personTypeFilter) {
      conditions.push("person_type_1209;");
      params.push(personTypeFilter);
    }

    const [records] = await db.run(operations.readStaffAttendance8, params, { flags: conditions });

    // Include active employees list for Daily Attendance / Missing Attendance review
    const [staffRows] = await db.run(operations.readStaff8, []);
    const [rectorRows] = await db.run(operations.readRectors6, []);
    const employees = [...staffRows, ...rectorRows].filter(
      (e) => !personTypeFilter || e.person_type === personTypeFilter,
    );

    const [schedules] = await db.run(operations.readEmployeeSchedules1, []);
    const [auditLogs] = await db.run(operations.readEmployeeAttendanceAuditLogs1, []);

    return res.json({
      success: true,
      records,
      employees,
      schedules,
      auditLogs,
    });
  } catch (error) {
    console.error("Admin get attendance error:", error);
    return res.status(500).json({ success: false, message: "Failed to load attendance records." });
  }
};

const adminVerifyOrCorrectAttendance = async (req, res) => {
  const admin = requireAdmin(req, res);
  if (!admin) return;

  const {
    person_type: personType,
    person_id: personId,
    attendance_date: attendanceDate,
    status,
    check_in_time: checkInTime = null,
    check_out_time: checkOutTime = null,
    reason,
  } = req.body || {};

  if (!["staff", "rector"].includes(personType) || !Number(personId)) {
    return res.status(400).json({ success: false, message: "Valid employee is required." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(attendanceDate || ""))) {
    return res.status(400).json({ success: false, message: "Valid attendance date is required." });
  }
  const validStatuses = [
    "Present",
    "Absent",
    "Paid Leave",
    "Unpaid Leave",
    "Half Day",
    "Late",
    "Weekly Off",
    "Holiday",
    "Not Marked",
  ];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid attendance status." });
  }
  const cleanReason = String(reason || "").trim();
  if (cleanReason.length < 3) {
    return res.status(400).json({
      success: false,
      field: "reason",
      message: "A reason is required when verifying or correcting attendance.",
    });
  }

  let conn;
  try {
    await ensureLeaveAttendanceSchema();
    conn = await db.getConnection();
    await conn.beginTransaction();

    const schedule = await getEmployeeSchedule(personType, personId, conn);
    const [rows] = await conn.run(operations.readStaffAttendance9, [
      personType,
      Number(personId),
      attendanceDate,
    ]);
    const existing = rows[0];
    const finalIn = checkInTime || existing?.check_in_time || null;
    const finalOut = checkOutTime || existing?.check_out_time || null;
    const workingMin = computeWorkingMinutes(finalIn, finalOut, Boolean(schedule.is_overnight));

    let attId;
    const oldStatus = existing ? existing.status : "Not Marked";
    const verStatus = existing && existing.status !== status ? "corrected" : "verified";

    if (existing) {
      attId = existing.id;
      await conn.run(operations.updateStaffAttendance5, [
        status,
        finalIn,
        finalOut,
        workingMin,
        verStatus,
        Number(admin.id || 0),
        cleanReason,
        cleanReason,
        attId,
      ]);
    } else {
      const [ins] = await conn.run(operations.createStaffAttendance3, [
        personType,
        Number(personId),
        attendanceDate,
        status,
        schedule.shift_name,
        Number(schedule.is_overnight || 0),
        finalIn,
        finalOut,
        workingMin,
        Number(admin.id || 0),
        cleanReason,
        cleanReason,
      ]);
      attId = ins.insertId;
    }

    await conn.run(operations.createEmployeeAttendanceAuditLogs5, [
      attId,
      personType,
      Number(personId),
      attendanceDate,
      verStatus,
      oldStatus,
      status,
      cleanReason,
      Number(admin.id || 0),
    ]);

    const [yStr, mStr] = attendanceDate.split("-");
    await recalculateUnpaidSalaryForEmployeePeriod(
      personType,
      Number(personId),
      Number(mStr),
      Number(yStr),
      conn,
    );

    await createEmployeeNotification(conn, {
      personId: Number(personId),
      personType,
      notificationType: "due",
      title: "Attendance Updated",
      message: `Your attendance for ${attendanceDate} was marked as ${status} by Admin. Reason: ${cleanReason}`,
      link: personType === "staff" ? "/staff/attendance" : "/rector/attendance",
      periodKey: `emp-att-${personType}-${personId}-${attendanceDate}-${Date.now()}`,
    });

    await conn.commit();
    return res.json({ success: true, message: "Attendance updated and salary recalculated." });
  } catch (error) {
    if (conn) await conn.rollback();
    console.error("Admin verify attendance error:", error);
    return res.status(500).json({ success: false, message: "Failed to update attendance." });
  } finally {
    if (conn) conn.release();
  }
};

const adminUpsertSchedule = async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await ensureLeaveAttendanceSchema();
    const {
      person_type: personType,
      person_id: personId,
      shift_name: shiftName = "General Shift",
      shift_start: shiftStart = "09:00:00",
      shift_end: shiftEnd = "18:00:00",
      is_overnight: isOvernight = 0,
      weekly_off_day: weeklyOffDay = 0,
      grace_minutes: graceMinutes = 15,
    } = req.body || {};

    if (!["staff", "rector"].includes(personType) || !Number(personId)) {
      return res.status(400).json({ success: false, message: "Valid employee is required." });
    }

    await db.run(operations.createEmployeeSchedules1, [
      personType,
      Number(personId),
      String(shiftName).trim() || "General Shift",
      shiftStart,
      shiftEnd,
      isOvernight ? 1 : 0,
      Number(weeklyOffDay),
      Number(graceMinutes),
    ]);
    return res.json({ success: true, message: "Employee shift & weekly off saved." });
  } catch (error) {
    console.error("Upsert schedule error:", error);
    return res.status(500).json({ success: false, message: "Failed to save schedule." });
  }
};

module.exports = {
  getMyLeaves,
  applyLeave,
  cancelMyLeave,
  getMyAttendance,
  checkInAttendance,
  checkOutAttendance,
  adminListLeaves,
  adminGetLeaveDetails,
  adminApproveLeave,
  adminRejectLeave,
  adminCancelApprovedLeave,
  adminGetLeaveSettings,
  adminUpdateLeavePolicy,
  adminAddHoliday,
  adminDeleteHoliday,
  adminGetAttendance,
  adminVerifyOrCorrectAttendance,
  adminUpsertSchedule,
};
