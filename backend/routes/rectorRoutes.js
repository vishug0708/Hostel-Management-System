const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const router = express.Router();

const { getRectorDashboard, getRectorProfile, getRectorStudentById } = require("../controllers/rectorController");
const {
  getMyLeaves,
  applyLeave,
  cancelMyLeave,
  getMyAttendance,
  checkInAttendance,
  checkOutAttendance,
} = require("../controllers/employeeLeaveAttendanceController");

const leaveDocsDir = path.join(__dirname, "../uploads/leave-docs");
if (!fs.existsSync(leaveDocsDir)) {
  fs.mkdirSync(leaveDocsDir, { recursive: true });
}
const uploadLeaveDoc = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, leaveDocsDir),
    filename: (_req, file, cb) =>
      cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`),
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
});

router.get("/dashboard", getRectorDashboard);

router.get("/profile/:id", getRectorProfile);

router.get("/students/:id", getRectorStudentById);

router.get("/leaves", getMyLeaves("rector"));
router.post("/leaves", uploadLeaveDoc.single("document"), applyLeave("rector"));
router.patch("/leaves/:id/cancel", cancelMyLeave("rector"));

router.get("/attendance", getMyAttendance("rector"));
router.post("/attendance/check-in", checkInAttendance("rector"));
router.post("/attendance/check-out", checkOutAttendance("rector"));

module.exports = router;
