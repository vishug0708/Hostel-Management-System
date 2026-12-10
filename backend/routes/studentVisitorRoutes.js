const express = require("express");
const { requireStudent, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const { handleVisitorPhotoUpload } = require("../middleware/visitorUploadMiddleware");
const {
    getStudentVisitorEligibility,
    createStudentVisitorRequest,
    getStudentVisitors,
    getStudentVisitorById,
    downloadStudentVisitorMemberQrPng,
    downloadStudentVisitorPass
} = require("../controllers/studentVisitorController");

const router = express.Router();

const createVisitorLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 20,
    message: "Too many visitor request submissions. Please wait a minute and try again.",
    keyFn: (req) => `student-visitor-create:${req.student?.id || req.ip}`
});

// Static routes registered before dynamic :id routes
router.get("/eligibility", requireStudent, getStudentVisitorEligibility);
router.get("/", requireStudent, getStudentVisitors);
router.post("/", requireStudent, createVisitorLimiter, handleVisitorPhotoUpload, createStudentVisitorRequest);

router.get("/:id/pass", requireStudent, downloadStudentVisitorPass);
router.get("/:id/members/:memberId/qr.png", requireStudent, downloadStudentVisitorMemberQrPng);
router.get("/:id", requireStudent, getStudentVisitorById);

module.exports = router;
