const express = require("express");
const router = express.Router();
const {
    adminGetAttendance,
    adminVerifyOrCorrectAttendance,
    adminUpsertSchedule
} = require("../controllers/employeeLeaveAttendanceController");

router.get("/", adminGetAttendance);
router.post("/verify", adminVerifyOrCorrectAttendance);
router.put("/schedules", adminUpsertSchedule);

module.exports = router;
