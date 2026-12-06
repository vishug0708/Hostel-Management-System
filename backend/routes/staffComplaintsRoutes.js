const express = require("express");

const {
    requireStaff,
    getAssignedComplaints,
    getAssignedSummary,
    getComplaintHistory,
    getRatingOverview,
    getComplaintDetail,
    setExpectedResolutionDate,
    startComplaintWork,
    updateComplaintStatus,
    markResolutionDone,
    addResolutionNote,
    sendOTPToRecipient,
    resendOTPToRecipient,
    verifyOTP,
    closeComplaint
} = require("../controllers/staffComplaintsController.js");

const authMiddleware = require("../middleware/authMiddleware.js");

const router = express.Router();

// Static routes MUST be registered before parameterized /:complaintId routes
router.get("/", authMiddleware, requireStaff, getAssignedComplaints);
router.get("/summary", authMiddleware, requireStaff, getAssignedSummary);
router.get("/history", authMiddleware, requireStaff, getComplaintHistory);
router.get("/ratings/overview", authMiddleware, requireStaff, getRatingOverview);
router.get("/:complaintId", authMiddleware, requireStaff, getComplaintDetail);

// Controlled workflow endpoints (PATCH) + backward-compatible PUT aliases
router.patch("/:complaintId/expected-resolution", authMiddleware, requireStaff, setExpectedResolutionDate);
router.put("/:complaintId/expected-date", authMiddleware, requireStaff, setExpectedResolutionDate);

router.patch("/:complaintId/start-work", authMiddleware, requireStaff, startComplaintWork);
router.put("/:complaintId/status", authMiddleware, requireStaff, updateComplaintStatus);

router.patch("/:complaintId/mark-resolved", authMiddleware, requireStaff, markResolutionDone);
router.put("/:complaintId/resolution-note", authMiddleware, requireStaff, addResolutionNote);

// OTP dispatch, verification, and atomic complaint closure
router.post("/:complaintId/send-otp", authMiddleware, requireStaff, sendOTPToRecipient);
router.post("/:complaintId/resend-otp", authMiddleware, requireStaff, resendOTPToRecipient);
router.post("/:complaintId/verify-otp", authMiddleware, requireStaff, verifyOTP);
router.post("/:complaintId/close", authMiddleware, requireStaff, closeComplaint);

module.exports = router;
