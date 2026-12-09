const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../config/database");
const {
    getRectorAnnouncements,
    getRectorUnreadCount,
    getRectorAnnouncementById,
    markRectorAnnouncementRead,
    markAllRectorAnnouncementsRead,
    downloadRectorAttachment
} = require("../controllers/rectorAnnouncementController");

const router = express.Router();

const requireRector = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization || "";
        const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Rector authentication required."
            });
        }

        let rectorId = null;
        const legacyMatch = token.match(/^rector-(\d+)$/);
        if (legacyMatch) {
            rectorId = Number(legacyMatch[1]);
        } else {
            const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_KEY;
            if (!secret) {
                return res.status(500).json({
                    success: false,
                    message: "JWT_SECRET is not configured."
                });
            }
            const decoded = jwt.verify(token, secret);
            if (String(decoded.role || "").toLowerCase() && String(decoded.role || "").toLowerCase() !== "rector") {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Rector authorization required."
                });
            }
            rectorId = Number(decoded.id || decoded.rector_id || 0);
        }

        if (!Number.isInteger(rectorId) || rectorId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid Rector authentication token."
            });
        }

        const [rows] = await db.query(
            `SELECT id, name, email, status FROM rectors WHERE id = ? LIMIT 1`,
            [rectorId]
        );
        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Rector account not found."
            });
        }

        if (String(rows[0].status || "").toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your Rector account is inactive."
            });
        }

        req.rector = rows[0];
        return next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired Rector token."
        });
    }
};

// Static routes registered before dynamic :id routes
router.get("/", requireRector, getRectorAnnouncements);
router.get("/unread-count", requireRector, getRectorUnreadCount);
router.patch("/read-all", requireRector, markAllRectorAnnouncementsRead);

router.get("/:id/attachments/:attachmentId", requireRector, downloadRectorAttachment);
router.get("/:id", requireRector, getRectorAnnouncementById);
router.patch("/:id/read", requireRector, markRectorAnnouncementRead);

module.exports = router;
