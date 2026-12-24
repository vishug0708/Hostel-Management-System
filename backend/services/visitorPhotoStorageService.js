const operations = require("../operations/visitorPhotoStorageService");
const db = require("../config/database");
const { verifySignedPhotoToken } = require("../utils/visitorHelpers");

/**
 * Persists a validated visitor photo buffer directly into MongoDB (`visitor_member_photos`)
 * so photos never depend on ephemeral container filesystems like Render's local disk.
 */
const saveVisitorMemberPhoto = async (executor, memberId, photo) => {
  await executor.run(operations.createVisitorMemberPhotos1, [
    memberId,
    photo.mimeType,
    photo.size,
    photo.sha256,
    photo.buffer,
  ]);

  await executor.run(operations.updateVisitorMembers9, [photo.mimeType, photo.size, photo.sha256, memberId]);
};

const getVisitorMemberPhotoBinary = async (executor, memberId) => {
  const [rows] = await executor.run(operations.readVisitorMemberPhotos1, [memberId]);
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
        message: "Invalid visitor photo ID.",
      });
    }

    if (!verifySignedPhotoToken(memberId, exp, sig)) {
      return res.status(403).json({
        success: false,
        message: "Invalid or expired visitor photo link.",
      });
    }

    const photo = await getVisitorMemberPhotoBinary(db, memberId);
    if (!photo || !photo.image_data) {
      return res.status(404).json({
        success: false,
        message: "Visitor photo not found.",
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
      message: "Failed to load visitor photo.",
    });
  }
};

module.exports = {
  saveVisitorMemberPhoto,
  getVisitorMemberPhotoBinary,
  serveSignedVisitorPhoto,
};
