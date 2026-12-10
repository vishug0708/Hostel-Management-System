const db = require("../config/database");
const { verifySignedPhotoToken } = require("../utils/visitorHelpers");

/**
 * Persists a validated visitor photo buffer directly into MySQL (`visitor_member_photos`)
 * so photos never depend on ephemeral container filesystems like Render's local disk.
 */
const saveVisitorMemberPhoto = async (executor, memberId, photo) => {
    await executor.query(
        `INSERT INTO visitor_member_photos
            (visitor_member_id, mime_type, file_size, sha256_hash, image_data)
         VALUES (?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
            mime_type = VALUES(mime_type),
            file_size = VALUES(file_size),
            sha256_hash = VALUES(sha256_hash),
            image_data = VALUES(image_data)`,
        [memberId, photo.mimeType, photo.size, photo.sha256, photo.buffer]
    );

    await executor.query(
        `UPDATE visitor_members
         SET photo_mime = ?,
             photo_size = ?,
             photo_sha256 = ?,
             photo_storage = 'database'
         WHERE id = ?`,
        [photo.mimeType, photo.size, photo.sha256, memberId]
    );
};

const getVisitorMemberPhotoBinary = async (executor, memberId) => {
    const [rows] = await executor.query(
        `SELECT mime_type, file_size, sha256_hash, image_data
         FROM visitor_member_photos
         WHERE visitor_member_id = ?
         LIMIT 1`,
        [memberId]
    );
    return rows.length > 0 ? rows[0] : null;
};

/**
 * Signed media endpoint: GET /api/visitor-media/photo/:memberId?exp=...&sig=...
 */
const serveSignedVisitorPhoto = async (req, res) => {
    try {
        const memberId = Number(req.params.memberId);
        const { exp, sig } = req.query;

        if (!Number.isInteger(memberId) || memberId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid visitor photo ID."
            });
        }

        if (!verifySignedPhotoToken(memberId, exp, sig)) {
            return res.status(403).json({
                success: false,
                message: "Invalid or expired visitor photo link."
            });
        }

        const photo = await getVisitorMemberPhotoBinary(db, memberId);
        if (!photo || !photo.image_data) {
            return res.status(404).json({
                success: false,
                message: "Visitor photo not found."
            });
        }

        res.setHeader("Content-Type", photo.mime_type || "image/jpeg");
        res.setHeader("Content-Length", String(photo.file_size || photo.image_data.length));
        res.setHeader("Cache-Control", "private, max-age=300");
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.status(200).send(photo.image_data);
    } catch (error) {
        console.error("Serve Visitor Photo Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load visitor photo."
        });
    }
};

module.exports = {
    saveVisitorMemberPhoto,
    getVisitorMemberPhotoBinary,
    serveSignedVisitorPhoto
};
