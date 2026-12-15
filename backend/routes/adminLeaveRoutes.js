const express = require("express");
const router = express.Router();
const {
    adminListLeaves,
    adminGetLeaveDetails,
    adminApproveLeave,
    adminRejectLeave,
    adminCancelApprovedLeave,
    adminGetLeaveSettings,
    adminUpdateLeavePolicy,
    adminAddHoliday,
    adminDeleteHoliday
} = require("../controllers/employeeLeaveAttendanceController");

router.get("/settings", adminGetLeaveSettings);
router.put("/settings/policy", adminUpdateLeavePolicy);
router.post("/settings/holidays", adminAddHoliday);
router.delete("/settings/holidays/:id", adminDeleteHoliday);

router.get("/", adminListLeaves);
router.get("/:id/details", adminGetLeaveDetails);
router.patch("/:id/approve", adminApproveLeave);
router.patch("/:id/reject", adminRejectLeave);
router.patch("/:id/cancel", adminCancelApprovedLeave);

module.exports = router;
