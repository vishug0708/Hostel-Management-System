const express = require("express");
const fs = require("fs");
const path = require("path");
const multer = require("multer");
const authMiddleware = require("../middleware/staffAuthMiddleware");
const uploadStaffPhoto = require("../middleware/uploadStaffPhoto");
const { getStaffProfile, updateStaffProfile, changeStaffPassword } = require("../controllers/staffController");
const {
    getMyLeaves,
    applyLeave,
    cancelMyLeave,
    getMyAttendance,
    checkInAttendance,
    checkOutAttendance
} = require("../controllers/employeeLeaveAttendanceController");

const leaveDocsDir = path.join(__dirname, "../uploads/leave-docs");
if (!fs.existsSync(leaveDocsDir)) {
    fs.mkdirSync(leaveDocsDir, { recursive: true });
}
const uploadLeaveDoc = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, cb) => cb(null, leaveDocsDir),
        filename: (_req, file, cb) => cb(null, `${Date.now()}-${file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`)
    }),
    limits: { fileSize: 5 * 1024 * 1024 }
});

const router = express.Router();
router.get("/profile", authMiddleware, getStaffProfile);
router.put("/profile", authMiddleware, uploadStaffPhoto.single("photo"), updateStaffProfile);
router.put("/change-password", authMiddleware, changeStaffPassword);

router.get("/leaves", authMiddleware, getMyLeaves("staff"));
router.post("/leaves", authMiddleware, uploadLeaveDoc.single("document"), applyLeave("staff"));
router.patch("/leaves/:id/cancel", authMiddleware, cancelMyLeave("staff"));

router.get("/attendance", authMiddleware, getMyAttendance("staff"));
router.post("/attendance/check-in", authMiddleware, checkInAttendance("staff"));
router.post("/attendance/check-out", authMiddleware, checkOutAttendance("staff"));

module.exports = router;