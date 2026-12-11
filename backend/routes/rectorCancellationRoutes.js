const express = require("express");
const { requireRector, createRateLimiter } = require("../middleware/visitorAuthMiddleware");
const {
    getRectorCancellations,
    getRectorCancellationById,
    saveRectorRoomInspection,
    saveRectorKeySubmission,
    approveRectorCancellation,
    rejectRectorCancellation
} = require("../controllers/rectorCancellationController");

const router = express.Router();

const rectorLimiter = createRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 50,
    message: "Too many cancellation actions. Please wait a moment.",
    keyFn: (req) => `rector-hc:${req.rector?.id || req.ip}`
});

router.get("/", requireRector, getRectorCancellations);
router.get("/:id", requireRector, getRectorCancellationById);
router.post("/:id/inspection", requireRector, rectorLimiter, saveRectorRoomInspection);
router.post("/:id/key-submission", requireRector, rectorLimiter, saveRectorKeySubmission);
router.post("/:id/approve", requireRector, rectorLimiter, approveRectorCancellation);
router.post("/:id/reject", requireRector, rectorLimiter, rejectRectorCancellation);

module.exports = router;
