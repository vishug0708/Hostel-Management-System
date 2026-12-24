const express = require("express");
const cors = require("cors");
require("dotenv").config({ quiet: true });
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
  throw Error("Set JWT_SECRET (32+ characters)");

const path = require("path");

const db = require("./config/database");

// =====================================================
// salary PROTECTED ROUTES
// =====================================================

const { startSalaryScheduler } = require("./services/salaryService");
const { initFeeTables } = require("./services/feeService");
const {
  startAnnouncementScheduler,
} = require("./services/announcementScheduler");
const salaryAccountRoutes = require("./routes/salaryAccountRoutes");

const razorpayWebhookRoutes = require("./routes/razorpayWebhookRoutes");

// =====================================================
// ADMIN PROTECTED ROUTES
// =====================================================

const adminAuthRoutes = require("./routes/adminAuthRoutes");
const adminRoutes = require("./routes/adminRoutes");
const adminStudentRoutes = require("./routes/adminStudentRoutes");
const adminRoomRoutes = require("./routes/adminRoomRoutes");
const adminFeeRoutes = require("./routes/adminFeeRoutes");
const adminComplaintRoutes = require("./routes/adminComplaintRoutes");
const adminCricketGroundRoutes = require("./routes/adminCricketGroundRoutes");
const adminCricketBookingRoutes = require("./routes/adminCricketBookingRoutes");
const adminCricketReportRoutes = require("./routes/adminCricketReportRoutes");
const adminStaffRoutes = require("./routes/adminStaffRoutes");
const adminRectorRoutes = require("./routes/adminRectorRoutes");
const adminSalaryRoutes = require("./routes/adminSalaryRoutes");
const adminAnnouncementRoutes = require("./routes/adminAnnouncementRoutes");
const adminCancellationRoutes = require("./routes/adminCancellationRoutes");
const adminLeaveRoutes = require("./routes/adminLeaveRoutes");
const adminAttendanceRoutes = require("./routes/adminAttendanceRoutes");

// =====================================================
// RECTOR PROTECTED ROUTES
// =====================================================

const rectorRoutes = require("./routes/rectorRoutes");
const rectorAuthRoutes = require("./routes/rectorAuthRoutes");
const rectorRoomRoutes = require("./routes/rectorRoomRoutes");
const rectorRoomAllocationRoutes = require("./routes/rectorRoomAllocationRoutes");
const rectorRoomDeAllocationRoutes = require("./routes/rectorRoomDeAllocationRoutes");
const rectorCricketRoutes = require("./routes/rectorCricketRoutes");
const rectorGatePassRoutes = require("./routes/rectorGatePassRoutes");
const rectorSalaryRoutes = require("./routes/rectorSalaryRoutes");
const rectorComplaintRoutes = require("./routes/rectorComplaintRoutes");
const rectorAnnouncementRoutes = require("./routes/rectorAnnouncementRoutes");
const rectorVisitorRoutes = require("./routes/rectorVisitorRoutes");
const rectorCancellationRoutes = require("./routes/rectorCancellationRoutes");

// =====================================================
// STUDENT PROTECTED ROUTES
// =====================================================

const studentAuthRoutes = require("./routes/studentAuthRoutes");
const studentRoutes = require("./routes/studentRoutes");
const studentCricketRoutes = require("./routes/studentCricketRoutes");
const studentGatePassRoutes = require("./routes/studentGatePassRoutes");
const parentGatePassRoutes = require("./routes/parentGatePassRoutes");
const studentComplaintRoutes = require("./routes/studentComplaintRoutes");
const studentFeeRoutes = require("./routes/studentFeeRoutes");
const studentAnnouncementRoutes = require("./routes/studentAnnouncementRoutes");
const studentVisitorRoutes = require("./routes/studentVisitorRoutes");
const studentCancellationRoutes = require("./routes/studentCancellationRoutes");

// =====================================================
// STAFF PROTECTED ROUTES
// =====================================================

const staffAuthRoutes = require("./routes/staffAuthRoutes");
const staffRoutes = require("./routes/staffRoutes");
const staffSalaryRoutes = require("./routes/staffSalaryRoutes");
const staffCricketRoutes = require("./routes/staffCricketRoutes");
const staffComplaintsRoutes = require("./routes/staffComplaintsRoutes");
const staffAnnouncementRoutes = require("./routes/staffAnnouncementRoutes");

// =====================================================
// SECURITY PROTECTED ROUTES
// =====================================================

const securityAuthRoutes = require("./routes/securityAuthRoutes");
const securityRoutes = require("./routes/securityRoutes");
const securityGatePassRoutes = require("./routes/securityGatePassRoutes");
const securityVisitorRoutes = require("./routes/securityVisitorRoutes");
const securityCancellationRoutes = require("./routes/securityCancellationRoutes");
const visitorMediaRoutes = require("./routes/visitorMediaRoutes");

const app = express();

// =====================================================
// MIDDLEWARE
// =====================================================

app.use(cors());

app.use(
  express.json({
    verify: (req, _res, buf) => {
      if (req.originalUrl && req.originalUrl.startsWith("/api/webhooks")) {
        req.rawBody = buf;
      }
    },
  }),
);

app.use(
  express.urlencoded({
    extended: true,
  }),
);

app.use(
  "/api/webhooks/razorpayx",
  express.raw({
    type: "application/json",
  }),
);

// =====================================================
// TEST API
// =====================================================

app.get("/", (req, res) => {
  res.json({
    success: true,

    message: "Hostel Management API is running 🚀",
  });
});

// =====================================================
// DATABASE TEST
// =====================================================

app.get("/api/test-db", async (req, res) => {
  try {
    const result = await (await db.connect()).command({ ping: 1 });

    res.json({
      success: true,
      message: "MongoDB connection working ✅",
      result: result,
    });
  } catch (error) {
    console.error("❌ Database query error:", error.message);

    res.status(500).json({
      success: false,
      message: "Database connection failed",
      error: error.message,
    });
  }
});

// Photo Upload kar ne ke liye

app.use("/uploads", express.static(path.join(__dirname, "uploads")));

app.use("/api/visitor-media", visitorMediaRoutes);

app.use("/api/webhooks", razorpayWebhookRoutes);

// =====================================================
// ADMIN AUTH ROUTES
// =====================================================

app.use("/api/auth/admin", adminAuthRoutes);

// =====================================================
// ADMIN PROTECTED ROUTES
// =====================================================

app.use(
  "/api/admin",
  require("./middleware/authMiddleware"),
  (req, res, next) => {
    if (req.user?.role !== "admin" || req.user?.userType === "staff")
      return res
        .status(403)
        .json({ success: false, message: "Admin access required" });
    next();
  },
);

app.use("/api/admin", adminRoutes);

app.use("/api/admin/students", adminStudentRoutes);

app.use("/api/admin/rooms", adminRoomRoutes);

app.use("/api/admin/fees", adminFeeRoutes);

app.use("/api/admin/complaints", adminComplaintRoutes);

app.use("/api/admin/cricket-grounds", adminCricketGroundRoutes);

app.use("/api/admin/cricket-bookings", adminCricketBookingRoutes);

app.use("/api/admin/cricket-reports", adminCricketReportRoutes);

app.use("/api/admin/staff", adminStaffRoutes);

app.use("/api/admin/rectors", adminRectorRoutes);

app.use("/api/admin/salary", adminSalaryRoutes);

app.use("/api/admin/salary-accounts", salaryAccountRoutes);

app.use("/api/admin/announcements", adminAnnouncementRoutes);

app.use("/api/admin/hostel-cancellation", adminCancellationRoutes);

app.use("/api/admin/leaves", adminLeaveRoutes);

app.use("/api/admin/attendance", adminAttendanceRoutes);

// =====================================================
// RECTOR PROTECTED ROUTES
// =====================================================

app.use("/api/rector", rectorAuthRoutes);
app.use(
  "/api/rector",
  require("./middleware/authMiddleware"),
  async (req, res, next) => {
    if (req.user?.role !== "rector" || req.user.userType !== "rector")
      return res.sendStatus(403);
    const account = await (await db.connect())
      .collection("rectors")
      .findOne({ _id: req.user.id }, { projection: { status: 1 } });
    if (account?.status?.toLowerCase() !== "active") return res.sendStatus(403);
    next();
  },
);
app.use("/api/rector", rectorRoutes);

app.use("/api/rector/rooms", rectorRoomRoutes);

app.use("/api/rector/room-allocation", rectorRoomAllocationRoutes);

app.use("/api/rector/room_allocation", rectorRoomDeAllocationRoutes);

app.use("/api/rector/cricket-box", rectorCricketRoutes);

app.use("/api/rector/gatepass", rectorGatePassRoutes);

app.use("/api/rector/salary", rectorSalaryRoutes);

app.use("/api/rector", rectorComplaintRoutes);

app.use("/api/rector/announcements", rectorAnnouncementRoutes);
app.use("/api/rector/visitors", rectorVisitorRoutes);
app.use("/api/rector/hostel-cancellation", rectorCancellationRoutes);

// =====================================================
// STUDENT PROTECTED ROUTES
// =====================================================

app.use("/api/student/auth", studentAuthRoutes);

app.use("/api/student", studentRoutes);

app.use("/api/student/gatepass", studentGatePassRoutes);

app.use("/api/parent/gatepass", parentGatePassRoutes);

app.use("/api/student/cricket", studentCricketRoutes);

app.use("/api/student/complaints", studentComplaintRoutes);

app.use("/api/student/fees", studentFeeRoutes);

app.use("/api/student/announcements", studentAnnouncementRoutes);

app.use("/api/student/visitors", studentVisitorRoutes);

app.use("/api/student/hostel-cancellation", studentCancellationRoutes);

// =====================================================
// STAFF PROTECTED ROUTES
// =====================================================
app.use("/api/staff", staffRoutes);

app.use("/api/staff/auth", staffAuthRoutes);

app.use("/api/staff/cricket-box", staffCricketRoutes);

app.use("/api/staff/complaints", staffComplaintsRoutes);

app.use("/api/staff/salary", staffSalaryRoutes);

app.use("/api/staff/announcements", staffAnnouncementRoutes);

// =====================================================
// SECURITY PROTECTED ROUTES
// =====================================================

app.use("/api/security/auth", securityAuthRoutes);

app.use("/api/security", securityRoutes);

app.use("/api/security/gatepass", securityGatePassRoutes);
app.use("/api/security/visitors", securityVisitorRoutes);
app.use("/api/security/hostel-checkout", securityCancellationRoutes);

// =====================================================
// SERVER
// =====================================================

const PORT = process.env.PORT || 5000;

async function start() {
  await db.connect();
  await initFeeTables();
  if (process.env.ENABLE_SCHEDULERS === "true") {
    startAnnouncementScheduler();
    startSalaryScheduler();
  }
  return app.listen(PORT, process.env.HOST || "127.0.0.1", () =>
    console.log("API listening on port", PORT),
  );
}
if (require.main === module)
  start().catch(async (e) => {
    console.error("Startup failed", e.message);
    await db.close();
    process.exitCode = 1;
  });
module.exports = app;
