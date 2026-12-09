const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const { handleAnnouncementAttachments } = require("../middleware/announcementUploadMiddleware");
const {
    getAnnouncements,
    getAnnouncementStats,
    getTargets,
    estimateRecipients,
    getAnnouncementById,
    createAnnouncement,
    updateAnnouncement,
    publishAnnouncement,
    scheduleAnnouncement,
    cancelSchedule,
    archiveAnnouncement,
    deleteAnnouncement,
    getAnnouncementRecipients,
    getAnnouncementReadStatus,
    getAnnouncementEmailStatus,
    downloadAttachment,
    runSchedulerEndpoint
} = require("../controllers/adminAnnouncementController");

const router = express.Router();

const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Access denied. Please login first."
        });
    }

    if (String(req.user.role || "").toLowerCase() !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Admin authorization required."
        });
    }

    return next();
};

const requireAdminOrSchedulerSecret = (req, res, next) => {
    const configuredSecret = process.env.ANNOUNCEMENT_SCHEDULER_SECRET;
    const providedSecret = req.headers["x-scheduler-secret"];
    if (configuredSecret && providedSecret && providedSecret === configuredSecret) {
        return next();
    }
    return authMiddleware(req, res, () => requireAdmin(req, res, next));
};

const sensitiveRateBuckets = new Map();
const rateLimitMutations = (req, res, next) => {
    const key = String(req.user?.id || req.ip || "anon");
    const now = Date.now();
    const windowMs = 60 * 1000;
    const limit = 40;
    const recent = (sensitiveRateBuckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= limit) {
        return res.status(429).json({
            success: false,
            message: "Too many announcement requests. Please wait a moment and try again."
        });
    }
    recent.push(now);
    sensitiveRateBuckets.set(key, recent);
    return next();
};

// Static routes registered before dynamic :id routes
router.get("/", authMiddleware, requireAdmin, getAnnouncements);
router.get("/stats", authMiddleware, requireAdmin, getAnnouncementStats);
router.get("/targets", authMiddleware, requireAdmin, getTargets);
router.post("/estimate-recipients", authMiddleware, requireAdmin, estimateRecipients);
router.post("/scheduler/run", requireAdminOrSchedulerSecret, runSchedulerEndpoint);

router.post("/", authMiddleware, requireAdmin, rateLimitMutations, handleAnnouncementAttachments, createAnnouncement);

router.get("/:id/recipients", authMiddleware, requireAdmin, getAnnouncementRecipients);
router.get("/:id/read-status", authMiddleware, requireAdmin, getAnnouncementReadStatus);
router.get("/:id/email-status", authMiddleware, requireAdmin, getAnnouncementEmailStatus);
router.get("/:id/attachments/:attachmentId", authMiddleware, requireAdmin, downloadAttachment);

router.get("/:id", authMiddleware, requireAdmin, getAnnouncementById);
router.put("/:id", authMiddleware, requireAdmin, rateLimitMutations, handleAnnouncementAttachments, updateAnnouncement);
router.delete("/:id", authMiddleware, requireAdmin, rateLimitMutations, deleteAnnouncement);

router.post("/:id/publish", authMiddleware, requireAdmin, rateLimitMutations, publishAnnouncement);
router.post("/:id/schedule", authMiddleware, requireAdmin, rateLimitMutations, scheduleAnnouncement);
router.post("/:id/cancel-schedule", authMiddleware, requireAdmin, rateLimitMutations, cancelSchedule);
router.post("/:id/archive", authMiddleware, requireAdmin, rateLimitMutations, archiveAnnouncement);

module.exports = router;
