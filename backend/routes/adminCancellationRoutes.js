const express = require("express");
const { requireAdmin } = require("../middleware/cancellationAuthMiddleware");
const { createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    getAdminCancellations,
    getAdminCancellationById,
    verifyAdminFinancialClearance,
    approveAdminFinalCheckout,
    rejectAdminCancellation,
    completeAdminZeroRefundCancellation,
    initiateAdminTestRefund,
    verifyAdminTestRefundStatus,
    retryCompletionEmail
} = require("../controllers/adminCancellationController");

const router = express.Router();

const adminActionLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 50,
    message: "Too many cancellation moderation requests. Please wait a moment.",
    keyFn: (req) => `admin-hc:${req.admin?.id || req.ip}`
});

router.get("/", requireAdmin, getAdminCancellations);
router.get("/:id", requireAdmin, getAdminCancellationById);
router.post("/:id/financial-clearance", requireAdmin, adminActionLimiter, verifyAdminFinancialClearance);
router.post("/:id/approve", requireAdmin, adminActionLimiter, approveAdminFinalCheckout);
router.post("/:id/reject", requireAdmin, adminActionLimiter, rejectAdminCancellation);
router.post("/:id/complete", requireAdmin, adminActionLimiter, completeAdminZeroRefundCancellation);
router.post("/:id/refund", requireAdmin, adminActionLimiter, initiateAdminTestRefund);
router.post("/:id/refund/verify", requireAdmin, adminActionLimiter, verifyAdminTestRefundStatus);
router.post("/:id/email/retry", requireAdmin, adminActionLimiter, retryCompletionEmail);

module.exports = router;
