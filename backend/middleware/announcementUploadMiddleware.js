const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const multer = require("multer");

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_ATTACHMENT_FILES = 5;

const ALLOWED_MIME_TYPES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
]);

const ALLOWED_EXTENSIONS = new Set([".pdf", ".jpg", ".jpeg", ".png", ".webp"]);

const getAnnouncementUploadRoot = () => {
    if (process.env.ANNOUNCEMENT_UPLOAD_DIR) {
        return path.resolve(process.env.ANNOUNCEMENT_UPLOAD_DIR);
    }
    return path.resolve(__dirname, "..", "private_uploads", "announcements");
};

const ensureUploadDir = () => {
    const dir = getAnnouncementUploadRoot();
    fs.mkdirSync(dir, { recursive: true });
    return dir;
};

const matchesSignature = (buffer, mimetype) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
        return false;
    }

    if (mimetype === "application/pdf") {
        return buffer.subarray(0, 5).toString("ascii") === "%PDF-";
    }

    if (mimetype === "image/jpeg" || mimetype === "image/jpg") {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }

    if (mimetype === "image/png") {
        const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
        return pngSig.every((byte, idx) => buffer[idx] === byte);
    }

    if (mimetype === "image/webp") {
        return (
            buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
            buffer.subarray(8, 12).toString("ascii") === "WEBP"
        );
    }

    return false;
};

const normalizeMime = (mimetype, ext) => {
    if (mimetype === "image/jpg") return "image/jpeg";
    if (!mimetype && ext === ".pdf") return "application/pdf";
    return mimetype;
};

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_FILE_SIZE_BYTES,
        files: MAX_ATTACHMENT_FILES
    },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        const mime = String(file.mimetype || "").toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
            return cb(
                new Error("Only PDF, JPG, JPEG, PNG, and WEBP attachments are allowed.")
            );
        }
        return cb(null, true);
    }
});

const handleAnnouncementAttachments = (req, res, next) => {
    upload.array("attachments", MAX_ATTACHMENT_FILES)(req, res, (err) => {
        if (err) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({
                    success: false,
                    message: "Each attachment must be 5 MB or smaller."
                });
            }
            if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
                return res.status(400).json({
                    success: false,
                    message: `At most ${MAX_ATTACHMENT_FILES} attachments can be uploaded at once.`
                });
            }
            return res.status(400).json({
                success: false,
                message: err.message || "Invalid attachment upload."
            });
        }

        const files = Array.isArray(req.files) ? req.files : [];
        for (const file of files) {
            const ext = path.extname(file.originalname || "").toLowerCase();
            const mime = normalizeMime(String(file.mimetype || "").toLowerCase(), ext);

            if (!matchesSignature(file.buffer, mime)) {
                return res.status(400).json({
                    success: false,
                    message: `Attachment "${file.originalname}" failed file signature verification.`
                });
            }
        }

        return next();
    });
};

const persistValidatedAttachment = async (file) => {
    const dir = ensureUploadDir();
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : ".bin";
    const storedName = `ann-${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    const fullPath = path.join(dir, storedName);

    await fs.promises.writeFile(fullPath, file.buffer);

    return {
        original_name: path.basename(String(file.originalname || storedName)).slice(0, 240),
        stored_name: storedName,
        storage_path: fullPath,
        storage_provider: process.env.ANNOUNCEMENT_UPLOAD_DIR ? "persistent_disk" : "local",
        mime_type: normalizeMime(String(file.mimetype || "").toLowerCase(), safeExt),
        file_size: Number(file.size || file.buffer?.length || 0)
    };
};

const resolveSafeAttachmentPath = (storagePath) => {
    if (!storagePath) return null;
    const baseDir = getAnnouncementUploadRoot();
    const resolved = path.resolve(String(storagePath));
    const relative = path.relative(baseDir, resolved);

    if (relative.startsWith("..") || path.isAbsolute(relative)) {
        return null;
    }
    return resolved;
};

const deleteStoredAttachmentFile = async (storagePath) => {
    const safePath = resolveSafeAttachmentPath(storagePath);
    if (!safePath) return;
    try {
        await fs.promises.unlink(safePath);
    } catch (err) {
        if (err.code !== "ENOENT") {
            console.warn("Attachment delete warning:", err.message);
        }
    }
};

module.exports = {
    MAX_FILE_SIZE_BYTES,
    MAX_ATTACHMENT_FILES,
    handleAnnouncementAttachments,
    persistValidatedAttachment,
    resolveSafeAttachmentPath,
    deleteStoredAttachmentFile
};
