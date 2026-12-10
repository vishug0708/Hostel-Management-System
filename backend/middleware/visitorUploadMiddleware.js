const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const MAX_VISITOR_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_VISITOR_FILES = 2;

const ALLOWED_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_MIME_TYPES = new Set([
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
]);

const matchesImageMagicBytes = (buffer) => {
    if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

    // JPEG: FF D8 FF
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
        return "image/jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    const pngSig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    if (pngSig.every((byte, idx) => buffer[idx] === byte)) {
        return "image/png";
    }

    // WEBP: RIFF....WEBP
    if (
        buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
        buffer.subarray(8, 12).toString("ascii") === "WEBP"
    ) {
        return "image/webp";
    }

    return null;
};

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: MAX_VISITOR_PHOTO_BYTES,
        files: MAX_VISITOR_FILES,
        fields: 30
    },
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname || "").toLowerCase();
        const mime = String(file.mimetype || "").toLowerCase();
        if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(mime)) {
            return cb(new Error("Only JPG, JPEG, PNG, and WEBP visitor photos are allowed."));
        }
        return cb(null, true);
    }
});

const handleVisitorPhotoUpload = (req, res, next) => {
    upload.fields([
        { name: "visitor_photo_0", maxCount: 1 },
        { name: "visitor_photo_1", maxCount: 1 },
        { name: "visitor_photos", maxCount: 2 }
    ])(req, res, (err) => {
        if (err) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({
                    success: false,
                    message: "Each visitor photo must be 2 MB or smaller."
                });
            }
            if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
                return res.status(400).json({
                    success: false,
                    message: "Maximum 2 visitor photos can be uploaded."
                });
            }
            return res.status(400).json({
                success: false,
                message: err.message || "Invalid visitor photo upload."
            });
        }

        const filesMap = {};
        const incomingFiles = [];

        if (req.files?.visitor_photo_0?.[0]) {
            filesMap[0] = req.files.visitor_photo_0[0];
            incomingFiles.push({ index: 0, file: req.files.visitor_photo_0[0] });
        }
        if (req.files?.visitor_photo_1?.[0]) {
            filesMap[1] = req.files.visitor_photo_1[0];
            incomingFiles.push({ index: 1, file: req.files.visitor_photo_1[0] });
        }
        if (Array.isArray(req.files?.visitor_photos)) {
            req.files.visitor_photos.forEach((f, idx) => {
                if (!filesMap[idx]) {
                    filesMap[idx] = f;
                    incomingFiles.push({ index: idx, file: f });
                }
            });
        }

        // Magic-byte verification for every uploaded image buffer
        const validatedPhotos = {};
        for (const { index, file } of incomingFiles) {
            if (!file.buffer || file.buffer.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${index + 1} photo file is empty.`
                });
            }

            if (file.buffer.length > MAX_VISITOR_PHOTO_BYTES) {
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${index + 1} photo must be 2 MB or smaller.`
                });
            }

            const detectedMime = matchesImageMagicBytes(file.buffer);
            if (!detectedMime) {
                return res.status(400).json({
                    success: false,
                    message: `Visitor ${index + 1} file failed security check. Upload a valid JPEG, PNG, or WEBP image.`
                });
            }

            validatedPhotos[index] = {
                buffer: file.buffer,
                mimeType: detectedMime,
                size: file.buffer.length,
                sha256: crypto.createHash("sha256").update(file.buffer).digest("hex")
            };
        }

        req.validatedVisitorPhotos = validatedPhotos;
        return next();
    });
};

module.exports = {
    MAX_VISITOR_PHOTO_BYTES,
    matchesImageMagicBytes,
    handleVisitorPhotoUpload
};
