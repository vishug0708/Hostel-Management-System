const express = require("express");
const { requireSecurity, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    verifyVisitorQr,
    confirmVisitorEntry,
    confirmVisitorExit,
    getVisitorsInside,
    getVisitorHistory
} = require("../controllers/securityVisitorController");

const router = express.Router();

const scanVerifyLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 45,
    message: "Too many QR verification attempts. Please wait a minute before scanning again.",
    keyFn: (req) => `sec-verify:${req.security?.id || req.ip}`
});

const scanActionLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 45,
    message: "Too many gate scan requests. Please wait a moment.",
    keyFn: (req) => `sec-action:${req.security?.id || req.ip}`
});

// Static routes registered cleanly
router.post("/verify", requireSecurity, scanVerifyLimiter, verifyVisitorQr);
router.post("/entry", requireSecurity, scanActionLimiter, confirmVisitorEntry);
router.post("/exit", requireSecurity, scanActionLimiter, confirmVisitorExit);
router.get("/inside", requireSecurity, getVisitorsInside);
router.get("/history", requireSecurity, getVisitorHistory);

module.exports = router;
