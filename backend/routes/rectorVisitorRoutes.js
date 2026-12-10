const express = require("express");
const { requireRector, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    getRectorVisitors,
    getRectorVisitorById,
    approveRectorVisitorRequest,
    rejectRectorVisitorRequest,
    resendRectorVisitorEmails
} = require("../controllers/rectorVisitorController");

const router = express.Router();

const rectorActionLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 40,
    message: "Too many visitor moderation actions. Please wait a moment.",
    keyFn: (req) => `rector-visitor-act:${req.rector?.id || req.ip}`
});

router.get("/", requireRector, getRectorVisitors);
router.get("/:id", requireRector, getRectorVisitorById);
router.post("/:id/approve", requireRector, rectorActionLimiter, approveRectorVisitorRequest);
router.post("/:id/reject", requireRector, rectorActionLimiter, rejectRectorVisitorRequest);
router.post("/:id/resend-emails", requireRector, rectorActionLimiter, resendRectorVisitorEmails);

module.exports = router;
