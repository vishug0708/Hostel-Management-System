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
    resolveShiftDateForCheckIn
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
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    if (!/^rector-\d+$/i.test(token)) {
        res.status(401).json({ success: false, message: "Invalid Rector authentication." });
        return null;
    }
    const rectorId = Number(token.split("-")[1]);
    const [rows] = await db.query(
        "SELECT id, rector_id, name, email, photo, status FROM rectors WHERE id = ? LIMIT 1",
        [rectorId]
    );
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
    const [rows] = await db.query(
        "SELECT id, staff_id, name, email, photo, role, status FROM staff WHERE id = ? LIMIT 1",
        [staffId]
    );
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

        const [leaves] = await db.query(
            `SELECT id, person_type, person_id, leave_type,
                    DATE_FORMAT(from_date, '%Y-%m-%d') AS from_date,
                    DATE_FORMAT(to_date, '%Y-%m-%d') AS to_date,
                    day_mode, half_day_portion, total_days, paid_days, unpaid_days, is_paid,
                    reason, document_path, status, admin_decision_reason, policy_override_reason,
                    reviewed_at, cancelled_at, created_at
             FROM employee_leave_requests
             WHERE person_type = ? AND person_id = ?
             ORDER BY created_at DESC, id DESC`,
            [actor.personType, actor.personId]
        );

        return res.json({
            success: true,
            leaves,
            balance,
            policy,
            schedule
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
            reason
        } = req.body || {};

        if (!["Casual", "Sick", "Emergency", "Personal"].includes(leaveType)) {
            return res.status(400).json({ success: false, field: "leave_type", message: "Please select a valid leave type." });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fromDate || ""))) {
            return res.status(400).json({ success: false, field: "from_date", message: "Valid From Date is required." });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(String(toDate || ""))) {
            return res.status(400).json({ success: false, field: "to_date", message: "Valid To Date is required." });
        }
        if (fromDate > toDate) {
            return res.status(400).json({ success: false, field: "to_date", message: "To Date cannot be earlier than From Date." });
        }
        if (!["Full Day", "Half Day"].includes(dayMode)) {
            return res.status(400).json({ success: false, field: "day_mode", message: "Invalid day mode." });
        }
        if (dayMode === "Half Day") {
            if (fromDate !== toDate) {
                return res.status(400).json({
                    success: false,
                    field: "to_date",
                    message: "Half-day leave must be for a single date."
                });
            }
            if (!["First Half", "Second Half"].includes(halfDayPortion)) {
                return res.status(400).json({
                    success: false,
                    field: "half_day_portion",
                    message: "Please select the applicable shift portion for half-day leave."
                });
            }
        }
        const cleanReason = String(reason || "").trim();
        if (cleanReason.length < 5) {
            return res.status(400).json({
                success: false,
                field: "reason",
                message: "Please enter a valid leave reason (minimum 5 characters)."
            });
        }

        const policy = await getLeavePolicy();
        if (dayMode === "Half Day" && !Number(policy.allow_half_day)) {
            return res.status(400).json({
                success: false,
                field: "day_mode",
                message: "Half-day leave is currently disabled by Admin policy."
            });
        }

        const [overlaps] = await db.query(
            `SELECT id, status FROM employee_leave_requests
             WHERE person_type = ? AND person_id = ?
               AND status IN ('Pending', 'Approved')
               AND NOT (to_date < ? OR from_date > ?)
             LIMIT 1`,
            [actor.personType, actor.personId, fromDate, toDate]
        );
        if (overlaps[0]) {
            return res.status(409).json({
                success: false,
                field: "from_date",
                message: `You already have a ${overlaps[0].status.toLowerCase()} leave request overlapping these dates.`
            });
        }

        const { totalDays } = await computeWorkingLeaveDates({
            personType: actor.personType,
            personId: actor.personId,
            fromDate,
            toDate,
            dayMode
        });

        if (totalDays <= 0) {
            return res.status(400).json({
                success: false,
                field: "from_date",
                message: "Selected dates fall entirely on scheduled weekly offs or holidays."
            });
        }

        const docPath = req.file ? `/uploads/leave-docs/${req.file.filename}` : null;

        const [insertRes] = await db.query(
            `INSERT INTO employee_leave_requests
                (person_type, person_id, leave_type, from_date, to_date, day_mode,
                 half_day_portion, total_days, paid_days, unpaid_days, is_paid, reason, document_path, status)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, 'Pending')`,
            [
                actor.personType,
                actor.personId,
                leaveType,
                fromDate,
                toDate,
                dayMode,
                dayMode === "Half Day" ? halfDayPortion : null,
                totalDays,
                cleanReason,
                docPath
            ]
        );

        const empCode =
            actor.personType === "staff"
                ? actor.employee.staff_id
                : actor.employee.rector_id;
        await createEmployeeNotification(db, {
            personId: 0,
            personType: "admin",
            notificationType: "due",
            title: "New Leave Request",
            message: `${actor.employee.name} (${empCode}) requested ${totalDays} day(s) of ${leaveType} leave (${fromDate} to ${toDate}).`,
            link: "/admin/leaves",
            periodKey: `emp-leave-req-${insertRes.insertId}`
        });

        return res.status(201).json({
            success: true,
            message: "Leave request submitted successfully.",
            leaveId: insertRes.insertId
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
        const [rows] = await db.query(
            `SELECT * FROM employee_leave_requests
             WHERE id = ? AND person_type = ? AND person_id = ? LIMIT 1`,
            [leaveId, actor.personType, actor.personId]
        );

        const leave = rows[0];
        if (!leave) {
            return res.status(404).json({ success: false, message: "Leave request not found." });
        }
        if (leave.status === "Approved") {
            return res.status(403).json({
                success: false,
                message: "Approved leave cancellation requires Admin authorization."
            });
        }
        if (leave.status !== "Pending") {
            return res.status(400).json({
                success: false,
                message: `Cannot cancel a leave request with status ${leave.status}.`
            });
        }

        await db.query(
            `UPDATE employee_leave_requests
             SET status = 'Cancelled', cancelled_at = NOW()
             WHERE id = ? AND status = 'Pending'`,
            [leave.id]
        );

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

        const [todayRows] = await db.query(
            `SELECT id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
                    status, TIME_FORMAT(check_in_time, '%H:%i:%s') AS check_in_time,
                    TIME_FORMAT(check_out_time, '%H:%i:%s') AS check_out_time,
                    working_minutes, verification_status, remarks,
                    leave_request_id, leave_day_portion, leave_is_paid
             FROM staff_attendance
             WHERE person_type = ? AND staff_id = ? AND attendance_date = ?
             LIMIT 1`,
            [actor.personType, actor.personId, shiftDate]
        );

        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const startIso = `${year}-${pad2(month)}-01`;
        const endIso = `${year}-${pad2(month)}-${pad2(daysInMonth)}`;

        const [records] = await db.query(
            `SELECT id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
                    status, shift_name, is_overnight,
                    TIME_FORMAT(check_in_time, '%H:%i:%s') AS check_in_time,
                    TIME_FORMAT(check_out_time, '%H:%i:%s') AS check_out_time,
                    working_minutes, verification_status, correction_reason, remarks,
                    leave_request_id, leave_day_portion, leave_is_paid
             FROM staff_attendance
             WHERE person_type = ? AND staff_id = ?
               AND attendance_date BETWEEN ? AND ?
             ORDER BY attendance_date DESC, id DESC`,
            [actor.personType, actor.personId, startIso, endIso]
        );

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
            lateDays: 0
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
            records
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

        const [existingRows] = await db.query(
            `SELECT * FROM staff_attendance
             WHERE person_type = ? AND staff_id = ? AND attendance_date = ? LIMIT 1`,
            [actor.personType, actor.personId, shiftDate]
        );
        const existing = existingRows[0];

        if (existing) {
            if (existing.status === "Paid Leave" || existing.status === "Unpaid Leave") {
                return res.status(400).json({
                    success: false,
                    message: "Check-in is disabled during an approved full-day leave."
                });
            }
            if (existing.check_in_time) {
                return res.status(409).json({
                    success: false,
                    message: "You have already checked in for today's shift."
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
            await db.query(
                `UPDATE staff_attendance
                 SET status = ?, check_in_time = ?, shift_name = ?, is_overnight = ?,
                     verification_status = 'unverified'
                 WHERE id = ?`,
                [targetStatus, now.timeStr, schedule.shift_name, Number(schedule.is_overnight || 0), existing.id]
            );
        } else {
            await db.query(
                `INSERT INTO staff_attendance
                    (person_type, staff_id, attendance_date, status, shift_name, is_overnight,
                     check_in_time, verification_status, remarks)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'unverified', 'Self check-in')`,
                [
                    actor.personType,
                    actor.personId,
                    shiftDate,
                    targetStatus,
                    schedule.shift_name,
                    Number(schedule.is_overnight || 0),
                    now.timeStr
                ]
            );
        }

        return res.json({
            success: true,
            message: `Checked in at ${now.timeStr} IST.`,
            check_in_time: now.timeStr,
            attendance_date: shiftDate,
            status: targetStatus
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

        const [existingRows] = await db.query(
            `SELECT * FROM staff_attendance
             WHERE person_type = ? AND staff_id = ? AND attendance_date = ? LIMIT 1`,
            [actor.personType, actor.personId, shiftDate]
        );
        const existing = existingRows[0];

        if (!existing || !existing.check_in_time) {
            return res.status(400).json({
                success: false,
                message: "Cannot check out before checking in for today's shift."
            });
        }
        if (existing.check_out_time) {
            return res.status(409).json({
                success: false,
                message: "You have already checked out for today's shift."
            });
        }

        const workingMinutes = computeWorkingMinutes(
            existing.check_in_time,
            now.timeStr,
            Boolean(existing.is_overnight || schedule.is_overnight)
        );

        await db.query(
            `UPDATE staff_attendance
             SET check_out_time = ?, working_minutes = ?
             WHERE id = ?`,
            [now.timeStr, workingMinutes, existing.id]
        );

        return res.json({
            success: true,
            message: `Checked out at ${now.timeStr} IST.`,
            check_out_time: now.timeStr,
            working_minutes: workingMinutes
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
        const conditions = ["1=1"];
        const params = [];

        if (req.query.person_type === "staff" || req.query.person_type === "rector") {
            conditions.push("lr.person_type = ?");
            params.push(req.query.person_type);
        }
        if (["Pending", "Approved", "Rejected", "Cancelled"].includes(req.query.status)) {
            conditions.push("lr.status = ?");
            params.push(req.query.status);
        }

        const [rows] = await db.query(
            `SELECT lr.*,
                    DATE_FORMAT(lr.from_date, '%Y-%m-%d') AS from_date,
                    DATE_FORMAT(lr.to_date, '%Y-%m-%d') AS to_date,
                    CASE WHEN lr.person_type = 'staff' THEN st.name ELSE r.name END AS person_name,
                    CASE WHEN lr.person_type = 'staff' THEN st.staff_id ELSE r.rector_id END AS person_code,
                    CASE WHEN lr.person_type = 'staff' THEN st.photo ELSE r.photo END AS person_photo,
                    CASE WHEN lr.person_type = 'staff' THEN COALESCE(st.role, 'Staff') ELSE 'Rector' END AS person_role
             FROM employee_leave_requests lr
             LEFT JOIN staff st ON lr.person_type = 'staff' AND lr.person_id = st.id
             LEFT JOIN rectors r ON lr.person_type = 'rector' AND lr.person_id = r.id
             WHERE ${conditions.join(" AND ")}
             ORDER BY FIELD(lr.status, 'Pending', 'Approved', 'Rejected', 'Cancelled'), lr.created_at DESC, lr.id DESC`,
            params
        );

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
        const [rows] = await db.query(
            `SELECT lr.*,
                    DATE_FORMAT(lr.from_date, '%Y-%m-%d') AS from_date,
                    DATE_FORMAT(lr.to_date, '%Y-%m-%d') AS to_date,
                    CASE WHEN lr.person_type = 'staff' THEN st.name ELSE r.name END AS person_name,
                    CASE WHEN lr.person_type = 'staff' THEN st.staff_id ELSE r.rector_id END AS person_code,
                    CASE WHEN lr.person_type = 'staff' THEN st.photo ELSE r.photo END AS person_photo,
                    CASE WHEN lr.person_type = 'staff' THEN st.email ELSE r.email END AS email,
                    CASE WHEN lr.person_type = 'staff' THEN COALESCE(st.role, 'Staff') ELSE 'Rector' END AS person_role
             FROM employee_leave_requests lr
             LEFT JOIN staff st ON lr.person_type = 'staff' AND lr.person_id = st.id
             LEFT JOIN rectors r ON lr.person_type = 'rector' AND lr.person_id = r.id
             WHERE lr.id = ? LIMIT 1`,
            [leaveId]
        );
        const leave = rows[0];
        if (!leave) return res.status(404).json({ success: false, message: "Leave request not found." });

        const leaveYear = Number(String(leave.from_date).slice(0, 4));
        const balance = await getOrCreateLeaveBalance(leave.person_type, leave.person_id, leaveYear);
        const policy = await getLeavePolicy();
        const [recentAttendance] = await db.query(
            `SELECT id, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date, status,
                    TIME_FORMAT(check_in_time, '%H:%i:%s') AS check_in_time,
                    TIME_FORMAT(check_out_time, '%H:%i:%s') AS check_out_time,
                    verification_status
             FROM staff_attendance
             WHERE person_type = ? AND staff_id = ?
             ORDER BY attendance_date DESC LIMIT 15`,
            [leave.person_type, leave.person_id]
        );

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
        policy_override_reason: overrideReason = ""
    } = req.body || {};

    let conn;
    try {
        await ensureLeaveAttendanceSchema();
        conn = await db.getConnection();
        await conn.beginTransaction();

        const [rows] = await conn.query(
            `SELECT *, DATE_FORMAT(from_date, '%Y-%m-%d') AS from_iso,
                    DATE_FORMAT(to_date, '%Y-%m-%d') AS to_iso
             FROM employee_leave_requests WHERE id = ? FOR UPDATE`,
            [leaveId]
        );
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
            conn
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
                    leave.leave_type === "Casual"
                        ? Number(balance.casual_remaining)
                        : Number(balance.sick_remaining);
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
                        message: `Insufficient ${leave.leave_type} leave balance (${avail} remaining).`
                    });
                }
            }
        }

        if (usedOverride && String(overrideReason || "").trim().length < 3) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                field: "policy_override_reason",
                message: "A policy override reason is required for exceptional approvals."
            });
        }

        // Deduct leave balance if paidDays > 0 on Casual/Sick
        if (paidDays > 0 && (leave.leave_type === "Casual" || leave.leave_type === "Sick")) {
            const col = leave.leave_type === "Casual" ? "casual_used" : "sick_used";
            await conn.query(
                `UPDATE employee_leave_balances
                 SET ${col} = ${col} + ?
                 WHERE person_type = ? AND person_id = ? AND leave_year = ?`,
                [paidDays, leave.person_type, leave.person_id, leaveYear]
            );
        }

        await conn.query(
            `UPDATE employee_leave_requests
             SET status = 'Approved',
                 total_days = ?,
                 paid_days = ?,
                 unpaid_days = ?,
                 is_paid = ?,
                 admin_decision_reason = ?,
                 policy_override_reason = ?,
                 reviewed_by = ?,
                 reviewed_at = NOW()
             WHERE id = ?`,
            [
                totalDays,
                paidDays,
                unpaidDays,
                paidDays > 0 ? 1 : 0,
                String(decisionReason || "").trim() || null,
                String(overrideReason || "").trim() || null,
                Number(admin.id || 0),
                leave.id
            ]
        );

        // Synchronize attendance for each working date
        const touchedPeriods = new Set();
        let remainingPaidUnits = paidDays;

        for (const isoDate of workingDates) {
            const unit = leave.day_mode === "Half Day" ? 0.5 : 1;
            const dateIsPaid = remainingPaidUnits >= unit ? 1 : 0;
            if (dateIsPaid) remainingPaidUnits = round2(remainingPaidUnits - unit);

            const targetStatus =
                leave.day_mode === "Half Day"
                    ? "Half Day"
                    : dateIsPaid
                      ? "Paid Leave"
                      : "Unpaid Leave";

            const [attRows] = await conn.query(
                `SELECT * FROM staff_attendance
                 WHERE person_type = ? AND staff_id = ? AND attendance_date = ? LIMIT 1 FOR UPDATE`,
                [leave.person_type, leave.person_id, isoDate]
            );
            const curAtt = attRows[0];

            // Do not silently overwrite verified physical check-in/out conflicts
            if (
                curAtt &&
                curAtt.verification_status === "verified" &&
                (curAtt.status === "Present" || curAtt.status === "Late")
            ) {
                await conn.query(
                    `INSERT INTO employee_attendance_audit_logs
                        (attendance_id, person_type, person_id, attendance_date, action_type, old_status, new_status, reason, acted_by_role, acted_by_id)
                     VALUES (?, ?, ?, ?, 'leave_sync_conflict_skipped', ?, ?, ?, 'admin', ?)`,
                    [
                        curAtt.id,
                        leave.person_type,
                        leave.person_id,
                        isoDate,
                        curAtt.status,
                        curAtt.status,
                        `Verified attendance preserved during leave #${leave.id} approval`,
                        Number(admin.id || 0)
                    ]
                );
            } else if (curAtt) {
                await conn.query(
                    `UPDATE staff_attendance
                     SET status = ?, leave_request_id = ?, leave_day_portion = ?, leave_is_paid = ?,
                         verification_status = 'verified', verified_by = ?, verified_at = NOW(),
                         remarks = ?
                     WHERE id = ?`,
                    [
                        targetStatus,
                        leave.id,
                        leave.day_mode === "Half Day" ? leave.half_day_portion : null,
                        dateIsPaid,
                        Number(admin.id || 0),
                        `Approved ${leave.leave_type} Leave (#${leave.id})`,
                        curAtt.id
                    ]
                );
                await conn.query(
                    `INSERT INTO employee_attendance_audit_logs
                        (attendance_id, person_type, person_id, attendance_date, action_type, old_status, new_status, reason, acted_by_role, acted_by_id)
                     VALUES (?, ?, ?, ?, 'leave_approved_sync', ?, ?, ?, 'admin', ?)`,
                    [
                        curAtt.id,
                        leave.person_type,
                        leave.person_id,
                        isoDate,
                        curAtt.status,
                        targetStatus,
                        `Leave #${leave.id} approved`,
                        Number(admin.id || 0)
                    ]
                );
            } else {
                const [insAtt] = await conn.query(
                    `INSERT INTO staff_attendance
                        (person_type, staff_id, attendance_date, status, shift_name, is_overnight,
                         verification_status, verified_by, verified_at, leave_request_id, leave_day_portion, leave_is_paid, remarks)
                     VALUES (?, ?, ?, ?, ?, ?, 'verified', ?, NOW(), ?, ?, ?, ?)`,
                    [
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
                        `Approved ${leave.leave_type} Leave (#${leave.id})`
                    ]
                );
                await conn.query(
                    `INSERT INTO employee_attendance_audit_logs
                        (attendance_id, person_type, person_id, attendance_date, action_type, old_status, new_status, reason, acted_by_role, acted_by_id)
                     VALUES (?, ?, ?, ?, 'leave_approved_sync', 'Not Marked', ?, ?, 'admin', ?)`,
                    [
                        insAtt.insertId,
                        leave.person_type,
                        leave.person_id,
                        isoDate,
                        targetStatus,
                        `Leave #${leave.id} approved`,
                        Number(admin.id || 0)
                    ]
                );
            }

            const [yStr, mStr] = isoDate.split("-");
            touchedPeriods.add(`${Number(yStr)}-${Number(mStr)}`);
        }

        for (const p of touchedPeriods) {
            const [yNum, mNum] = p.split("-").map(Number);
            await recalculateUnpaidSalaryForEmployeePeriod(
                leave.person_type,
                leave.person_id,
                mNum,
                yNum,
                conn
            );
        }

        await createEmployeeNotification(conn, {
            personId: leave.person_id,
            personType: leave.person_type,
            notificationType: "due",
            title: "Leave Approved",
            message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) has been approved (${paidDays} paid, ${unpaidDays} unpaid day(s)).`,
            link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
            periodKey: `emp-leave-dec-${leave.id}-approved`
        });

        await conn.commit();
        return res.json({
            success: true,
            message: "Leave approved and synchronized with attendance and salary.",
            paid_days: paidDays,
            unpaid_days: unpaidDays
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
                message: "Rejection reason is required."
            });
        }

        const [rows] = await db.query(
            `SELECT *, DATE_FORMAT(from_date, '%Y-%m-%d') AS from_iso,
                    DATE_FORMAT(to_date, '%Y-%m-%d') AS to_iso
             FROM employee_leave_requests WHERE id = ? LIMIT 1`,
            [leaveId]
        );
        const leave = rows[0];
        if (!leave) return res.status(404).json({ success: false, message: "Leave request not found." });
        if (leave.status !== "Pending") {
            return res.status(400).json({ success: false, message: `Leave is already ${leave.status}.` });
        }

        await db.query(
            `UPDATE employee_leave_requests
             SET status = 'Rejected', admin_decision_reason = ?, reviewed_by = ?, reviewed_at = NOW()
             WHERE id = ? AND status = 'Pending'`,
            [reason, Number(admin.id || 0), leave.id]
        );

        await createEmployeeNotification(db, {
            personId: leave.person_id,
            personType: leave.person_type,
            notificationType: "due",
            title: "Leave Rejected",
            message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) was rejected. Reason: ${reason}`,
            link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
            periodKey: `emp-leave-dec-${leave.id}-rejected`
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

        const [rows] = await conn.query(
            `SELECT *, DATE_FORMAT(from_date, '%Y-%m-%d') AS from_iso,
                    DATE_FORMAT(to_date, '%Y-%m-%d') AS to_iso
             FROM employee_leave_requests WHERE id = ? FOR UPDATE`,
            [leaveId]
        );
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
        await conn.query(
            `UPDATE employee_leave_requests
             SET status = 'Cancelled', admin_decision_reason = ?, cancelled_at = NOW()
             WHERE id = ?`,
            [reason, leave.id]
        );

        if (wasApproved) {
            // Restore Casual/Sick balance
            const leaveYear = Number(String(leave.from_iso).slice(0, 4));
            if (Number(leave.paid_days || 0) > 0 && (leave.leave_type === "Casual" || leave.leave_type === "Sick")) {
                const col = leave.leave_type === "Casual" ? "casual_used" : "sick_used";
                await conn.query(
                    `UPDATE employee_leave_balances
                     SET ${col} = GREATEST(0, ${col} - ?)
                     WHERE person_type = ? AND person_id = ? AND leave_year = ?`,
                    [Number(leave.paid_days), leave.person_type, leave.person_id, leaveYear]
                );
            }

            // Recalculate attendance rows linked to this leave
            const [attRows] = await conn.query(
                `SELECT *, DATE_FORMAT(attendance_date, '%Y-%m-%d') AS att_iso
                 FROM staff_attendance
                 WHERE leave_request_id = ? FOR UPDATE`,
                [leave.id]
            );
            const touchedPeriods = new Set();
            for (const att of attRows) {
                const [yStr, mStr] = att.att_iso.split("-");
                touchedPeriods.add(`${Number(yStr)}-${Number(mStr)}`);

                if (att.check_in_time) {
                    await conn.query(
                        `UPDATE staff_attendance
                         SET status = 'Present', leave_request_id = NULL, leave_day_portion = NULL,
                             leave_is_paid = NULL, remarks = 'Restored from cancelled leave'
                         WHERE id = ?`,
                        [att.id]
                    );
                } else {
                    await conn.query(`DELETE FROM staff_attendance WHERE id = ?`, [att.id]);
                }

                await conn.query(
                    `INSERT INTO employee_attendance_audit_logs
                        (attendance_id, person_type, person_id, attendance_date, action_type, old_status, new_status, reason, acted_by_role, acted_by_id)
                     VALUES (?, ?, ?, ?, 'leave_cancelled_recalc', ?, ?, ?, 'admin', ?)`,
                    [
                        att.id,
                        leave.person_type,
                        leave.person_id,
                        att.att_iso,
                        att.status,
                        att.check_in_time ? "Present" : "Not Marked",
                        reason,
                        Number(admin.id || 0)
                    ]
                );
            }

            for (const p of touchedPeriods) {
                const [yNum, mNum] = p.split("-").map(Number);
                await recalculateUnpaidSalaryForEmployeePeriod(
                    leave.person_type,
                    leave.person_id,
                    mNum,
                    yNum,
                    conn
                );
            }
        }

        await createEmployeeNotification(conn, {
            personId: leave.person_id,
            personType: leave.person_type,
            notificationType: "due",
            title: "Leave Cancelled",
            message: `Your ${leave.leave_type} leave (${leave.from_iso} to ${leave.to_iso}) has been cancelled by Admin. Reason: ${reason}`,
            link: leave.person_type === "staff" ? "/staff/leaves" : "/rector/leaves",
            periodKey: `emp-leave-dec-${leave.id}-cancelled`
        });

        await conn.commit();
        return res.json({
            success: true,
            message: "Leave cancelled, balances restored, and attendance/salary recalculated."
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
        const [holidays] = await db.query(
            "SELECT id, DATE_FORMAT(holiday_date, '%Y-%m-%d') AS holiday_date, title FROM employee_holidays ORDER BY holiday_date ASC"
        );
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
        await db.query(
            `UPDATE employee_leave_policies
             SET casual_days_per_year = ?,
                 sick_days_per_year = ?,
                 emergency_policy = ?,
                 personal_policy = ?,
                 allow_half_day = ?,
                 allow_negative_balance = ?,
                 excess_paid_becomes_unpaid = ?,
                 exclude_weekly_offs_and_holidays = ?,
                 deduct_unauthorized_absence = ?,
                 deduct_late_arrival = ?,
                 default_weekly_off = ?
             WHERE id = 1`,
            [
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
                Number(b.default_weekly_off ?? 0)
            ]
        );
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
        await db.query(
            `INSERT INTO employee_holidays (holiday_date, title)
             VALUES (?, ?)
             ON DUPLICATE KEY UPDATE title = VALUES(title)`,
            [holidayDate, String(title).trim()]
        );
        return res.json({ success: true, message: "Holiday saved." });
    } catch (error) {
        console.error("Add holiday error:", error);
        return res.status(500).json({ success: false, message: "Failed to save holiday." });
    }
};

const adminDeleteHoliday = async (req, res) => {
    if (!requireAdmin(req, res)) return;
    try {
        await db.query("DELETE FROM employee_holidays WHERE id = ?", [Number(req.params.id)]);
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
        const dateFilter = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ""))
            ? req.query.date
            : null;
        const month = Number(req.query.month) || nowParts.month;
        const year = Number(req.query.year) || nowParts.year;
        const personTypeFilter =
            req.query.person_type === "staff" || req.query.person_type === "rector"
                ? req.query.person_type
                : null;

        const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
        const startIso = dateFilter || `${year}-${pad2(month)}-01`;
        const endIso = dateFilter || `${year}-${pad2(month)}-${pad2(daysInMonth)}`;

        const conditions = ["sa.attendance_date BETWEEN ? AND ?"];
        const params = [startIso, endIso];
        if (personTypeFilter) {
            conditions.push("sa.person_type = ?");
            params.push(personTypeFilter);
        }

        const [records] = await db.query(
            `SELECT sa.*,
                    DATE_FORMAT(sa.attendance_date, '%Y-%m-%d') AS attendance_date,
                    TIME_FORMAT(sa.check_in_time, '%H:%i:%s') AS check_in_time,
                    TIME_FORMAT(sa.check_out_time, '%H:%i:%s') AS check_out_time,
                    CASE WHEN sa.person_type = 'staff' THEN st.name ELSE r.name END AS person_name,
                    CASE WHEN sa.person_type = 'staff' THEN st.staff_id ELSE r.rector_id END AS person_code,
                    CASE WHEN sa.person_type = 'staff' THEN st.photo ELSE r.photo END AS person_photo,
                    CASE WHEN sa.person_type = 'staff' THEN COALESCE(st.role, 'Staff') ELSE 'Rector' END AS person_role
             FROM staff_attendance sa
             LEFT JOIN staff st ON sa.person_type = 'staff' AND sa.staff_id = st.id
             LEFT JOIN rectors r ON sa.person_type = 'rector' AND sa.staff_id = r.id
             WHERE ${conditions.join(" AND ")}
               AND ((sa.person_type = 'staff' AND st.id IS NOT NULL) OR (sa.person_type = 'rector' AND r.id IS NOT NULL))
             ORDER BY sa.attendance_date DESC, sa.id DESC`,
            params
        );

        // Include active employees list for Daily Attendance / Missing Attendance review
        const [staffRows] = await db.query(
            `SELECT id, 'staff' AS person_type, staff_id AS person_code, name AS person_name, photo AS person_photo, COALESCE(role, 'Staff') AS person_role
             FROM staff WHERE LOWER(status) = 'active'`
        );
        const [rectorRows] = await db.query(
            `SELECT id, 'rector' AS person_type, rector_id AS person_code, name AS person_name, photo AS person_photo, 'Rector' AS person_role
             FROM rectors WHERE LOWER(status) = 'active'`
        );
        const employees = [...staffRows, ...rectorRows].filter(
            (e) => !personTypeFilter || e.person_type === personTypeFilter
        );

        const [schedules] = await db.query("SELECT * FROM employee_schedules");
        const [auditLogs] = await db.query(
            `SELECT l.*, DATE_FORMAT(l.attendance_date, '%Y-%m-%d') AS attendance_date,
                    CASE WHEN l.person_type = 'staff' THEN st.name ELSE r.name END AS person_name
             FROM employee_attendance_audit_logs l
             LEFT JOIN staff st ON l.person_type = 'staff' AND l.person_id = st.id
             LEFT JOIN rectors r ON l.person_type = 'rector' AND l.person_id = r.id
             ORDER BY l.created_at DESC, l.id DESC LIMIT 40`
        );

        return res.json({
            success: true,
            records,
            employees,
            schedules,
            auditLogs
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
        reason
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
        "Not Marked"
    ];
    if (!validStatuses.includes(status)) {
        return res.status(400).json({ success: false, message: "Invalid attendance status." });
    }
    const cleanReason = String(reason || "").trim();
    if (cleanReason.length < 3) {
        return res.status(400).json({
            success: false,
            field: "reason",
            message: "A reason is required when verifying or correcting attendance."
        });
    }

    let conn;
    try {
        await ensureLeaveAttendanceSchema();
        conn = await db.getConnection();
        await conn.beginTransaction();

        const schedule = await getEmployeeSchedule(personType, personId, conn);
        const [rows] = await conn.query(
            `SELECT * FROM staff_attendance
             WHERE person_type = ? AND staff_id = ? AND attendance_date = ? LIMIT 1 FOR UPDATE`,
            [personType, Number(personId), attendanceDate]
        );
        const existing = rows[0];
        const finalIn = checkInTime || existing?.check_in_time || null;
        const finalOut = checkOutTime || existing?.check_out_time || null;
        const workingMin = computeWorkingMinutes(finalIn, finalOut, Boolean(schedule.is_overnight));

        let attId;
        const oldStatus = existing ? existing.status : "Not Marked";
        const verStatus = existing && existing.status !== status ? "corrected" : "verified";

        if (existing) {
            attId = existing.id;
            await conn.query(
                `UPDATE staff_attendance
                 SET status = ?, check_in_time = ?, check_out_time = ?, working_minutes = ?,
                     verification_status = ?, verified_by = ?, verified_at = NOW(),
                     correction_reason = ?, remarks = ?
                 WHERE id = ?`,
                [status, finalIn, finalOut, workingMin, verStatus, Number(admin.id || 0), cleanReason, cleanReason, attId]
            );
        } else {
            const [ins] = await conn.query(
                `INSERT INTO staff_attendance
                    (person_type, staff_id, attendance_date, status, shift_name, is_overnight,
                     check_in_time, check_out_time, working_minutes, verification_status, verified_by, verified_at, correction_reason, remarks)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'corrected', ?, NOW(), ?, ?)`,
                [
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
                    cleanReason
                ]
            );
            attId = ins.insertId;
        }

        await conn.query(
            `INSERT INTO employee_attendance_audit_logs
                (attendance_id, person_type, person_id, attendance_date, action_type, old_status, new_status, reason, acted_by_role, acted_by_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?)`,
            [attId, personType, Number(personId), attendanceDate, verStatus, oldStatus, status, cleanReason, Number(admin.id || 0)]
        );

        const [yStr, mStr] = attendanceDate.split("-");
        await recalculateUnpaidSalaryForEmployeePeriod(
            personType,
            Number(personId),
            Number(mStr),
            Number(yStr),
            conn
        );

        await createEmployeeNotification(conn, {
            personId: Number(personId),
            personType,
            notificationType: "due",
            title: "Attendance Updated",
            message: `Your attendance for ${attendanceDate} was marked as ${status} by Admin. Reason: ${cleanReason}`,
            link: personType === "staff" ? "/staff/attendance" : "/rector/attendance",
            periodKey: `emp-att-${personType}-${personId}-${attendanceDate}-${Date.now()}`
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
            grace_minutes: graceMinutes = 15
        } = req.body || {};

        if (!["staff", "rector"].includes(personType) || !Number(personId)) {
            return res.status(400).json({ success: false, message: "Valid employee is required." });
        }

        await db.query(
            `INSERT INTO employee_schedules
                (person_type, person_id, shift_name, shift_start, shift_end, is_overnight, weekly_off_day, grace_minutes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                shift_name = VALUES(shift_name),
                shift_start = VALUES(shift_start),
                shift_end = VALUES(shift_end),
                is_overnight = VALUES(is_overnight),
                weekly_off_day = VALUES(weekly_off_day),
                grace_minutes = VALUES(grace_minutes)`,
            [
                personType,
                Number(personId),
                String(shiftName).trim() || "General Shift",
                shiftStart,
                shiftEnd,
                isOvernight ? 1 : 0,
                Number(weeklyOffDay),
                Number(graceMinutes)
            ]
        );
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
    adminUpsertSchedule
};
