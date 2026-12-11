const express = require("express");
const { requireSecurity, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    verifyCheckoutQr,
    confirmFinalCheckout,
    getSecurityCheckoutHistory
} = require("../controllers/securityCancellationController");

const router = express.Router();

const checkoutLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 45,
    message: "Too many checkout scan requests. Please wait a moment.",
    keyFn: (req) => `sec-hc:${req.security?.id || req.ip}`
});

router.post("/verify", requireSecurity, checkoutLimiter, verifyCheckoutQr);
router.post("/confirm", requireSecurity, checkoutLimiter, confirmFinalCheckout);
router.get("/history", requireSecurity, getSecurityCheckoutHistory);

module.exports = router;
