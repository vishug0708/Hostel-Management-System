const express = require("express");
const router = express.Router();
const { requireCricketBoxStaff } = require("../middleware/cricketStaffMiddleware");
const {
    getCricketDashboard,
    getCricketStats,
    previewCricketQr,
    verifyCricketQr,
    scanCricketQr,
    getAssignedGroundBookings,
    getAssignedGroundBookingById,
    getScanHistory,
    getMyAttendance
} = require("../controllers/staffCricketController");

router.use(requireCricketBoxStaff);

router.get("/dashboard", getCricketDashboard);
router.get("/stats", getCricketStats);

router.post("/qr/preview", previewCricketQr);
router.post("/qr/verify", verifyCricketQr);
router.post("/scan", scanCricketQr);

router.get("/bookings", getAssignedGroundBookings);
router.get("/bookings/:id", getAssignedGroundBookingById);

router.get("/history", getScanHistory);
router.get("/attendance", getMyAttendance);

module.exports = router;
