const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const authMiddleware = require("../middleware/authMiddleware");
const {
    getStudentComplaintProfile,
    getBackupStudents,
    getStudentSummary,
    getStudentComplaints,
    getStudentComplaintHistory,
    getStudentComplaintDetails,
    createComplaint,
    submitAuthenticatedRating,
    getComplaintRating,
    submitComplaintRating
} = require("../controllers/studentComplaintController");

const router = express.Router();

const uploadDirectory = path.join(__dirname, "../uploads/complaints");
if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadDirectory),
    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname).toLowerCase();
        const safeName = `complaint-${Date.now()}-${Math.round(Math.random() * 1e9)}${extension}`;
        cb(null, safeName);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
        "application/pdf"
    ];
    if (allowedTypes.includes(file.mimetype)) {
        return cb(null, true);
    }
    return cb(new Error("Only JPG, JPEG, PNG, WEBP and PDF files are allowed."), false);
};

const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: 5 * 1024 * 1024 }
});

const handleAttachmentUpload = (req, res, next) => {
    upload.single("attachment")(req, res, (err) => {
        if (!err) return next();
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Attachment must be 5 MB or smaller."
            });
        }
        return res.status(400).json({
            success: false,
            message: err.message || "Invalid attachment file."
        });
    });
};

// Public signed-token rating links (static prefix BEFORE dynamic routes)
router.get("/rating/:token", getComplaintRating);
router.post("/rating/:token", submitComplaintRating);

// Authenticated student static routes BEFORE dynamic parameter routes
router.get("/profile", authMiddleware, getStudentComplaintProfile);
router.get("/summary", authMiddleware, getStudentSummary);
router.get("/history", authMiddleware, getStudentComplaintHistory);
router.get("/backup-students", authMiddleware, getBackupStudents);
router.get("/backup-students/:studentId", authMiddleware, getBackupStudents);

// Student complaints CRUD (strictly ownership-scoped)
router.get("/", authMiddleware, getStudentComplaints);
router.post("/", authMiddleware, handleAttachmentUpload, createComplaint);
router.post("/:complaintId/rating", authMiddleware, submitAuthenticatedRating);
router.get("/:complaintId", authMiddleware, getStudentComplaintDetails);
router.get("/:studentId/:complaintId", authMiddleware, getStudentComplaintDetails);

module.exports = router;
