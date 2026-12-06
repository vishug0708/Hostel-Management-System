const express = require("express");
const {
    requireRector,
    getAllComplaints,
    getComplaintHistory,
    getComplaintDetails,
    getComplaintsByStatus,
    getComplaintsByCategory,
    getComplaintStatistics,
    getStaffPerformance,
    getStudentComplaints,
    getPendingResolutions,
    getOverdueComplaints,
    getClosedComplaintsWithRatings,
    exportComplaintReport,
    getResolutionTimeByCategory,
    getComplaintsTrend
} = require("../controllers/rectorComplaintController");

const router = express.Router();

// Rector is strictly read-only monitoring for complaints.
// All static routes are registered before dynamic parameter routes.
router.get("/complaints", requireRector, getAllComplaints);
router.get("/complaints/history", requireRector, getComplaintHistory);
router.get("/complaints/details/:complaintId", requireRector, getComplaintDetails);
router.get("/complaints/status/:status", requireRector, getComplaintsByStatus);
router.get("/complaints/category/:category", requireRector, getComplaintsByCategory);
router.get("/complaints/statistics", requireRector, getComplaintStatistics);
router.get("/complaints/staff-performance", requireRector, getStaffPerformance);
router.get("/complaints/student/:studentId", requireRector, getStudentComplaints);
router.get("/complaints/pending-resolutions", requireRector, getPendingResolutions);
router.get("/complaints/overdue", requireRector, getOverdueComplaints);
router.get("/complaints/closed-with-ratings", requireRector, getClosedComplaintsWithRatings);
router.get("/complaints/report/export", requireRector, exportComplaintReport);
router.get("/complaints/analytics/resolution-time", requireRector, getResolutionTimeByCategory);
router.get("/complaints/analytics/trends", requireRector, getComplaintsTrend);
router.get("/complaints/:complaintId", requireRector, getComplaintDetails);

module.exports = router;
