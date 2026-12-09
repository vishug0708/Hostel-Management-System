const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
    getStudentAnnouncements,
    getStudentUnreadCount,
    getStudentAnnouncementById,
    markStudentAnnouncementRead,
    markAllStudentAnnouncementsRead,
    downloadStudentAttachment
} = require("../controllers/studentAnnouncementController");

const router = express.Router();

const requireStudent = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Student authentication required."
        });
    }

    if (String(req.user.role || "").toLowerCase() !== "student") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Student authorization required."
        });
    }

    return next();
};

// Static routes registered before dynamic :id routes
router.get("/", authMiddleware, requireStudent, getStudentAnnouncements);
router.get("/unread-count", authMiddleware, requireStudent, getStudentUnreadCount);
router.patch("/read-all", authMiddleware, requireStudent, markAllStudentAnnouncementsRead);

router.get("/:id/attachments/:attachmentId", authMiddleware, requireStudent, downloadStudentAttachment);
router.get("/:id", authMiddleware, requireStudent, getStudentAnnouncementById);
router.patch("/:id/read", authMiddleware, requireStudent, markStudentAnnouncementRead);

module.exports = router;
