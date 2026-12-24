const operations = require("../operations/adminController");
const bcrypt = require("bcryptjs");
const db = require("../config/database");

// =====================================================
// GET ADMIN PROFILE
// =====================================================
const getAdminProfile = async (req, res) => {
  try {
    const adminId = req.user.id;

    const [results] = await db.run(operations.readAdmins1, [adminId]);
    if (results.length === 0) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }
    return res.status(200).json({ success: true, admin: results[0] });
  } catch (error) {
    console.error("Admin Profile Database Error:", error);
    return res.status(500).json({ success: false, message: "Database error", error: error.message });
  }
};

// =====================================================
// UPDATE ADMIN PROFILE
// =====================================================
const updateAdminProfile = async (req, res) => {
  try {
    const adminId = req.user.id;
    const { name, email, phone } = req.body;

    if (!name || !email || !phone) {
      return res.status(400).json({ success: false, message: "Name, email and phone are required" });
    }

    const values = [name.trim(), email.trim(), phone.trim()];

    if (req.file) {
      values.push(`/uploads/admins/${req.file.filename}`);
    }

    values.push(adminId);

    const [result] = await db.run(operations.updateAdmins1, values);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    const [rows] = await db.run(operations.readAdmins2, [adminId]);

    return res.status(200).json({
      success: true,
      message: "Admin profile updated successfully",
      admin: rows[0],
    });
  } catch (error) {
    console.error("Admin Profile Update Error:", error);
    return res.status(500).json({ success: false, message: "Database error", error: error.message });
  }
};

// =====================================================
// CHANGE ADMIN PASSWORD
// =====================================================
const changeAdminPassword = async (req, res) => {
  try {
    const adminId = req.user.id;
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
      return res.status(400).json({ success: false, message: "All password fields are required" });
    }
    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
    }
    if (newPassword !== confirmPassword) {
      return res
        .status(400)
        .json({ success: false, message: "New password and confirm password do not match" });
    }

    const [results] = await db.run(operations.readAdmins3, [adminId]);
    if (results.length === 0) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }

    const passwordMatch = await bcrypt.compare(currentPassword, results[0].password);
    if (!passwordMatch) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    const [updateResult] = await db.run(operations.updateAdmins2, [hashedPassword, adminId]);
    if (updateResult.affectedRows === 0) {
      return res.status(404).json({ success: false, message: "Admin not found" });
    }
    return res.status(200).json({ success: true, message: "Password changed successfully" });
  } catch (error) {
    console.error("Change Admin Password Error:", error);
    return res.status(500).json({ success: false, message: "Server error", error: error.message });
  }
};

// =====================================================
// GET ADMIN DASHBOARD (REAL-TIME DATABASE INTEGRATION)
// =====================================================
const getAdminDashboard = async (req, res) => {
  try {
    if (!req.user || String(req.user.role || "").toLowerCase() !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Access denied. Admin authorization required.",
      });
    }

    const [studentCols] = await db.run(operations.modelInfo1, []);
    const studentColSet = new Set(studentCols.map((col) => col.Field));
    const hasStudentCreatedAt = studentColSet.has("created_at");
    const studentRegCol = studentColSet.has("registration_number")
      ? "registration_number"
      : studentColSet.has("reg_no")
        ? "reg_no"
        : null;

    const [
      [studentRows],
      [roomRows],
      [feePaymentRows],
      [feeInvoiceRows],
      [recentFeePayments],
      [recentRoomCreations],
      [recentRoomAllocations],
      [recentAnnouncements],
      [recentInvoices],
      [recentComplaints],
      [recentGatePasses],
      [recentStaff],
      [recentStudents],
    ] = await Promise.all([
      db.run(operations.readStudents1, []),
      db.run(operations.readRooms1, []),
      db.run(operations.readFeePayments1, []),
      db.run(operations.readFeeInvoices1, []),
      db.run(operations.readFeePayments2, []),
      db.run(operations.readRooms2, []),
      db.run(operations.readRoomAllocation1, []),
      db.run(operations.readAnnouncements10, []),
      db.run(operations.readFeeInvoices2, []),
      db.run(operations.readComplaints4, []),
      db.run(operations.readGatePass1, []),
      db.run(operations.readStaff1, []),
      hasStudentCreatedAt ? db.run(operations.readStudents2, []) : Promise.resolve([[]]),
    ]);

    const totalStudents = Number(studentRows[0]?.totalStudents || 0);
    const newStudentsThisMonth = hasStudentCreatedAt ? Number(studentRows[0]?.newStudentsThisMonth || 0) : null;
    const totalRooms = Number(roomRows[0]?.totalRooms || 0);
    const occupiedRooms = Number(roomRows[0]?.occupiedRooms || 0);
    const vacantRooms = Number(roomRows[0]?.vacantRooms || 0);
    const maintenanceRooms = Number(roomRows[0]?.maintenanceRooms || 0);
    const totalBeds = Number(roomRows[0]?.totalBeds || 0);
    const allocatedBeds = Number(roomRows[0]?.allocatedBeds || 0);

    const collectedFees = Number(feePaymentRows[0]?.collectedFees || 0);
    const currentMonthCollected = Number(feePaymentRows[0]?.currentMonthCollected || 0);
    const previousMonthCollected = Number(feePaymentRows[0]?.previousMonthCollected || 0);
    const monthlyCollectionGrowth =
      previousMonthCollected > 0
        ? Number((((currentMonthCollected - previousMonthCollected) / previousMonthCollected) * 100).toFixed(1))
        : null;

    const pendingFees = Number(feeInvoiceRows[0]?.pendingFees || 0);
    const pendingInvoices = Number(feeInvoiceRows[0]?.pendingInvoices || 0);

    const occupancyPercentage = totalRooms > 0 ? Number(((occupiedRooms / totalRooms) * 100).toFixed(1)) : 0;
    const vacancyPercentage = totalRooms > 0 ? Number(((vacantRooms / totalRooms) * 100).toFixed(1)) : 0;
    const maintenancePercentage =
      totalRooms > 0 ? Number(((maintenanceRooms / totalRooms) * 100).toFixed(1)) : 0;

    // Build unified activity stream solely from verified database timestamps
    const activities = [];
    const seenIds = new Set();

    const pushActivity = ({ id, type, title, description, meta, timestamp }) => {
      if (!id || !timestamp || seenIds.has(id)) return;
      const parsed = new Date(timestamp);
      if (Number.isNaN(parsed.getTime())) return;
      seenIds.add(id);
      activities.push({
        id,
        type,
        title,
        description,
        meta,
        timestamp: parsed.toISOString(),
      });
    };

    for (const row of recentFeePayments) {
      const amt = Number(row.amount || 0).toLocaleString("en-IN");
      const sem = row.semester_number ? `Semester ${row.semester_number}` : "Hostel Fee";
      pushActivity({
        id: `fee-pay-${row.id}`,
        type: "fee_payment",
        title: "Fee Payment Received",
        description: `${row.student_name || `Student #${row.student_id}`} paid ₹${amt} (${sem})`,
        meta: row.receipt_no ? `Receipt ${row.receipt_no} · Test Mode` : "Test Mode",
        timestamp: row.timestamp,
      });
    }

    for (const row of recentInvoices) {
      const amt = Number(row.total_amount || 0).toLocaleString("en-IN");
      const sem = row.semester_number ? `Semester ${row.semester_number}` : "Semester Fee";
      pushActivity({
        id: `fee-inv-${row.id}`,
        type: "fee_invoice",
        title: "Fee Invoice Generated",
        description: `${row.invoice_no} (₹${amt}) issued to ${row.student_name || `Student #${row.student_id}`}`,
        meta: sem,
        timestamp: row.timestamp,
      });
    }

    for (const row of recentRoomCreations) {
      pushActivity({
        id: `room-create-${row.id}`,
        type: "room_created",
        title: "Hostel Room Added",
        description: `Room ${row.room_no} added in Block ${row.block}`,
        meta: `${row.total_beds} beds`,
        timestamp: row.timestamp,
      });
    }

    for (const row of recentRoomAllocations) {
      pushActivity({
        id: `room-alloc-${row.id}`,
        type: "room_allocated",
        title: "Room Allocated",
        description: `Room ${row.room_no} (Bed ${row.bed_no}) assigned to ${row.student_name || `Student #${row.student_id}`}`,
        meta: `Block ${row.block}`,
        timestamp: row.timestamp,
      });
    }

    for (const row of recentAnnouncements) {
      pushActivity({
        id: `announce-${row.id}`,
        type: "announcement",
        title: "Announcement Published",
        description: row.title,
        meta: "Notice Board",
        timestamp: row.timestamp,
      });
    }

    for (const row of recentComplaints) {
      pushActivity({
        id: `complaint-${row.id}`,
        type: "complaint",
        title: "Complaint Submitted",
        description: `${row.subject || "Maintenance request"} by ${row.student_name || "Student"}`,
        meta: row.complaint_code || row.category || "Complaint",
        timestamp: row.timestamp,
      });
    }

    for (const row of recentGatePasses) {
      pushActivity({
        id: `gatepass-${row.id}`,
        type: "gate_pass",
        title: "Gate Pass Requested",
        description: `${row.student_name || "Student"} requested pass to ${row.destination || "outside"}`,
        meta: row.status || "Pending",
        timestamp: row.timestamp,
      });
    }

    for (const row of recentStaff) {
      pushActivity({
        id: `staff-add-${row.id}`,
        type: "staff_added",
        title: "New Staff Added",
        description: `${row.name || `Staff #${row.id}`} joined as ${row.role || "Staff"}`,
        meta: row.staff_id || `#${row.id}`,
        timestamp: row.timestamp,
      });
    }

    for (const row of recentStudents) {
      pushActivity({
        id: `student-reg-${row.id}`,
        type: "student_registered",
        title: "New Student Registered",
        description: `${row.name || `Student #${row.id}`} registered successfully`,
        meta: row.registration_number || `#${row.id}`,
        timestamp: row.timestamp,
      });
    }

    try {
      const [hcEvents] = await db.run(operations.readHostelCancellationActivityLogs2, []);
      for (const row of hcEvents) {
        pushActivity({
          id: `hc-event-${row.id}`,
          type: "hostel_cancellation",
          title: row.title || "Hostel Cancellation Event",
          description: `${row.student_name || "Student"} (${row.cancellation_code}) · ${row.description || ""}`,
          meta: row.status_badge || row.cancellation_code,
          timestamp: row.timestamp,
        });
      }
    } catch (hcErr) {
      if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
        throw hcErr;
      }
    }

    try {
      const [salaryPayments] = await db.run(operations.readSalary1, []);
      for (const row of salaryPayments) {
        const monthLabel = new Date(Number(row.salary_year), Number(row.salary_month) - 1, 1).toLocaleString(
          "en-IN",
          { month: "long" },
        );
        const lateComp = Number(row.late_compensation || 0);
        const totalPaid =
          row.total_payable !== null && row.total_payable !== undefined
            ? Number(row.total_payable)
            : Number(row.monthly_salary || 0) + lateComp;
        const amt = totalPaid.toLocaleString("en-IN");
        const compNote = lateComp > 0 ? ` (incl. ₹${lateComp.toLocaleString("en-IN")} late compensation)` : "";
        const name = row.person_name || `Employee #${row.person_id}`;
        const code = row.person_code ? ` (${row.person_code})` : "";
        const receipt = row.receipt_number || `SAL-RCP-${row.salary_year}-${String(row.id).padStart(5, "0")}`;
        pushActivity({
          id: `salary-pay-${row.id}`,
          type: "salary_payment",
          title: "Salary Payment Completed",
          description: `${monthLabel} ${row.salary_year} salary of ₹${amt}${compNote} processed for ${name}${code}.`,
          meta: receipt,
          timestamp: row.timestamp,
        });
      }
    } catch (salErr) {
      if (salErr.code !== "ER_NO_SUCH_TABLE" && salErr.code !== "ER_BAD_FIELD_ERROR") {
        throw salErr;
      }
    }

    activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

    return res.status(200).json({
      success: true,
      data: {
        statistics: {
          totalStudents,
          newStudentsThisMonth,
          totalRooms,
          occupiedRooms,
          vacantRooms,
          maintenanceRooms,
          totalBeds,
          allocatedBeds,
          collectedFees,
          pendingFees,
          pendingInvoices,
          monthlyCollectionGrowth,
          isTestModePayments: true,
        },
        hostelOverview: {
          totalRooms,
          occupiedRooms,
          vacantRooms,
          maintenanceRooms,
          occupancyPercentage,
          vacancyPercentage,
          maintenancePercentage,
        },
        recentActivities: activities.slice(0, 25),
        lastUpdated: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error("Admin Dashboard Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load admin dashboard statistics.",
      error: error.message,
    });
  }
};

module.exports = { getAdminProfile, updateAdminProfile, changeAdminPassword, getAdminDashboard };
