const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");

const authMiddleware = require("../middleware/authMiddleware");

const {
    getStudentProfile,
    updateStudentProfile,
    getStudentDashboard,
    getStudentRoom,
    getStudentLeaves,
    createStudentLeave,
    getStudentNotifications,
    getStudentNotificationsUnreadCount,
    markStudentNotificationRead,
    markAllStudentNotificationsRead,
    getStudentAttendance
} = require("../controllers/studentController");

const router = express.Router();

// ===============================
// MULTER STORAGE
// ===============================

const uploadDirectory = path.join(
    __dirname,
    "../uploads/students"
);

if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, {
        recursive: true
    });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDirectory);
    },
    filename: (req, file, cb) => {
        const extension = path.extname(file.originalname || "").toLowerCase();
        const authId = req.user?.student_id || req.user?.id || req.params.id || "student";
        const fileName = `student-${authId}-${Date.now()}${extension}`;
        cb(null, fileName);
    }
});

// ===============================
// FILE FILTER
// ===============================

const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp"
    ];
    const allowedExtensions = new Set([".jpg", ".jpeg", ".png", ".webp"]);
    const ext = path.extname(file.originalname || "").toLowerCase();

    if (allowedTypes.includes(file.mimetype) && allowedExtensions.has(ext)) {
        cb(null, true);
    } else {
        cb(
            new Error(
                "Only JPG, JPEG, PNG and WEBP images are allowed."
            ),
            false
        );
    }
};

const upload = multer({
    storage,
    fileFilter,
    limits: {
        fileSize: 5 * 1024 * 1024
    }
});

const handleProfilePhotoUpload = (req, res, next) => {
    upload.single("photo")(req, res, (err) => {
        if (!err) return next();
        if (err.code === "LIMIT_FILE_SIZE") {
            return res.status(400).json({
                success: false,
                message: "Photo size must be 5 MB or less."
            });
        }
        return res.status(400).json({
            success: false,
            message: err.message || "Invalid image file."
        });
    });
};

// ===============================
// STUDENT DASHBOARD (AUTHENTICATED)
// ===============================

router.get(
    "/dashboard",
    authMiddleware,
    getStudentDashboard
);

router.get(
    "/dashboard/:id",
    authMiddleware,
    getStudentDashboard
);

// ===============================
// STUDENT PROFILE (AUTHENTICATED)
// ===============================

router.get(
    "/profile",
    authMiddleware,
    getStudentProfile
);

router.get(
    "/profile/:id",
    authMiddleware,
    getStudentProfile
);

// ===============================
// UPDATE STUDENT PROFILE (AUTHENTICATED)
// ===============================

router.put(
    "/profile",
    authMiddleware,
    handleProfilePhotoUpload,
    updateStudentProfile
);

router.put(
    "/profile/:id",
    authMiddleware,
    handleProfilePhotoUpload,
    updateStudentProfile
);

// ===============================
// STUDENT ROOM (AUTHENTICATED)
// ===============================

router.get(
    "/room",
    authMiddleware,
    getStudentRoom
);

router.get(
    "/room/:id",
    authMiddleware,
    getStudentRoom
);

// ===============================
// STUDENT LEAVE REQUESTS
// ===============================

router.get(
    "/leaves",
    authMiddleware,
    getStudentLeaves
);

router.post(
    "/leaves",
    authMiddleware,
    createStudentLeave
);

router.get(
    "/leaves/:id",
    authMiddleware,
    getStudentLeaves
);

// ===============================
// STUDENT NOTIFICATIONS
// ===============================

router.get(
    "/notifications/unread-count",
    authMiddleware,
    getStudentNotificationsUnreadCount
);

router.patch(
    "/notifications/read-all",
    authMiddleware,
    markAllStudentNotificationsRead
);

router.patch(
    "/notifications/:id/read",
    authMiddleware,
    markStudentNotificationRead
);

router.get(
    "/notifications",
    authMiddleware,
    getStudentNotifications
);

// ===============================
// STUDENT ATTENDANCE
// ===============================

router.get(
    "/attendance/:id",
    getStudentAttendance
);

module.exports = router;
