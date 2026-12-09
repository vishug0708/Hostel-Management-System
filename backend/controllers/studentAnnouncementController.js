const fs = require("fs");
const db = require("../config/database");
const {
    getRecipientFeed,
    getRecipientUnreadCount,
    getRecipientAnnouncementDetails,
    markRecipientAnnouncementRead,
    markAllRecipientAnnouncementsRead
} = require("../services/announcementService");
const { ensureFreshAnnouncementState } = require("../services/announcementScheduler");
const { resolveSafeAttachmentPath } = require("../middleware/announcementUploadMiddleware");

const getStudentAnnouncements = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();
        const studentId = Number(req.user.id);
        const announcements = await getRecipientFeed({
            recipientRole: "student",
            userId: studentId
        });

        return res.status(200).json({
            success: true,
            announcements
        });
    } catch (error) {
        console.error("Student Get Announcements Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcements."
        });
    }
};

const getStudentUnreadCount = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();
        const studentId = Number(req.user.id);
        const unreadCount = await getRecipientUnreadCount({
            recipientRole: "student",
            userId: studentId
        });

        return res.status(200).json({
            success: true,
            unreadCount
        });
    } catch (error) {
        console.error("Student Unread Count Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load unread announcement count."
        });
    }
};

const getStudentAnnouncementById = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();
        const studentId = Number(req.user.id);
        const announcementId = Number(req.params.id);

        if (!Number.isInteger(announcementId) || announcementId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement ID."
            });
        }

        const announcement = await getRecipientAnnouncementDetails({
            recipientRole: "student",
            userId: studentId,
            announcementId,
            markRead: true
        });

        if (!announcement) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found or you are not authorized to view it."
            });
        }

        return res.status(200).json({
            success: true,
            announcement
        });
    } catch (error) {
        console.error("Student Announcement Detail Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcement details."
        });
    }
};

const markStudentAnnouncementRead = async (req, res) => {
    try {
        const studentId = Number(req.user.id);
        const announcementId = Number(req.params.id);

        if (!Number.isInteger(announcementId) || announcementId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement ID."
            });
        }

        const updated = await markRecipientAnnouncementRead({
            recipientRole: "student",
            userId: studentId,
            announcementId
        });

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Announcement marked as read."
        });
    } catch (error) {
        console.error("Student Mark Read Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to mark announcement as read."
        });
    }
};

const markAllStudentAnnouncementsRead = async (req, res) => {
    try {
        const studentId = Number(req.user.id);
        const markedCount = await markAllRecipientAnnouncementsRead({
            recipientRole: "student",
            userId: studentId
        });

        return res.status(200).json({
            success: true,
            message: "All announcements marked as read.",
            markedCount
        });
    } catch (error) {
        console.error("Student Mark All Read Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to mark all announcements as read."
        });
    }
};

const downloadStudentAttachment = async (req, res) => {
    try {
        const studentId = Number(req.user.id);
        const announcementId = Number(req.params.id);
        const attachmentId = Number(req.params.attachmentId);

        if (!Number.isInteger(announcementId) || !Number.isInteger(attachmentId)) {
            return res.status(400).json({ success: false, message: "Invalid attachment request." });
        }

        const [rows] = await db.query(
            `SELECT att.original_name, att.storage_path, att.mime_type
             FROM announcement_attachments att
             INNER JOIN announcements a ON a.id = att.announcement_id
             INNER JOIN announcement_recipients ar
                 ON ar.announcement_id = a.id
                 AND ar.recipient_role = 'student'
                 AND ar.recipient_id = ?
             WHERE att.id = ?
               AND att.announcement_id = ?
               AND a.deleted_at IS NULL
               AND a.status = 'Published'
               AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())
             LIMIT 1`,
            [studentId, attachmentId, announcementId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Attachment not found or unauthorized."
            });
        }

        const att = rows[0];
        const safePath = resolveSafeAttachmentPath(att.storage_path);
        if (!safePath || !fs.existsSync(safePath)) {
            return res.status(404).json({
                success: false,
                message: "Attachment file is unavailable."
            });
        }

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Type", att.mime_type || "application/octet-stream");
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${encodeURIComponent(att.original_name)}"`
        );
        return res.sendFile(safePath);
    } catch (error) {
        console.error("Student Attachment Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load attachment."
        });
    }
};

module.exports = {
    getStudentAnnouncements,
    getStudentUnreadCount,
    getStudentAnnouncementById,
    markStudentAnnouncementRead,
    markAllStudentAnnouncementsRead,
    downloadStudentAttachment
};
