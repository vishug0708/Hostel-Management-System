const express = require("express");
const db = require("../config/database");
const staffAuthMiddleware = require("../middleware/staffAuthMiddleware");
const {
    getStaffAnnouncements,
    getStaffUnreadCount,
    getStaffAnnouncementById,
    markStaffAnnouncementRead,
    markAllStaffAnnouncementsRead,
    downloadStaffAttachment
} = require("../controllers/staffAnnouncementController");

const router = express.Router();

const requireActiveStaff = async (req, res, next) => {
    try {
        const staffId = Number(req.user?.id);
        if (!Number.isInteger(staffId) || staffId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Staff authentication required."
            });
        }

        const [rows] = await db.query(
            `SELECT id, status FROM staff WHERE id = ? LIMIT 1`,
            [staffId]
        );
        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Staff account not found."
            });
        }
        if (String(rows[0].status || "active").toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your staff account is inactive."
            });
        }
        return next();
    } catch (error) {
        console.error("Verify Active Staff Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to verify staff status."
        });
    }
};

// Static routes registered before dynamic :id routes
router.get("/", staffAuthMiddleware, requireActiveStaff, getStaffAnnouncements);
router.get("/unread-count", staffAuthMiddleware, requireActiveStaff, getStaffUnreadCount);
router.patch("/read-all", staffAuthMiddleware, requireActiveStaff, markAllStaffAnnouncementsRead);

router.get("/:id/attachments/:attachmentId", staffAuthMiddleware, requireActiveStaff, downloadStaffAttachment);
router.get("/:id", staffAuthMiddleware, requireActiveStaff, getStaffAnnouncementById);
router.patch("/:id/read", staffAuthMiddleware, requireActiveStaff, markStaffAnnouncementRead);

module.exports = router;
