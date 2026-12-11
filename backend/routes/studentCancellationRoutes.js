const express = require("express");
const { requireStudent, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    getStudentPortalRestrictionState,
    getStudentCancellationOverview,
    sendParentOtp,
    verifyParentOtp,
    submitCancellationApplication
} = require("../controllers/studentCancellationController");

const router = express.Router();

const otpSendLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 5,
    message: "Too many OTP requests. Please wait a minute before trying again.",
    keyFn: (req) => `hc-otp-send:${req.student?.id || req.ip}`
});

const otpVerifyLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 12,
    message: "Too many OTP verification attempts. Please wait a minute.",
    keyFn: (req) => `hc-otp-verify:${req.student?.id || req.ip}`
});

const submitLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 10,
    message: "Too many submission attempts. Please wait a moment.",
    keyFn: (req) => `hc-submit:${req.student?.id || req.ip}`
});

router.get("/portal-state", requireStudent, getStudentPortalRestrictionState);
router.get("/", requireStudent, getStudentCancellationOverview);
router.post("/send-otp", requireStudent, otpSendLimiter, sendParentOtp);
router.post("/verify-otp", requireStudent, otpVerifyLimiter, verifyParentOtp);
router.post("/", requireStudent, submitLimiter, submitCancellationApplication);

module.exports = router;
