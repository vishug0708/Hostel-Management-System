const express = require("express");
const authMiddleware = require("../middleware/authMiddleware");
const {
    getComplaints,
    getComplaintHistory,
    getComplaintById
} = require("../controllers/adminComplaintController");

const router = express.Router();

const requireAdmin = (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Access denied. Please login first."
        });
    }

    if (String(req.user.role || "").toLowerCase() !== "admin") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Admin authorization required."
        });
    }

    return next();
};

// Strictly read-only endpoints for Admin monitoring
// Static routes must remain registered before dynamic :id route
router.get("/", authMiddleware, requireAdmin, getComplaints);
router.get("/history", authMiddleware, requireAdmin, getComplaintHistory);
router.get("/:id", authMiddleware, requireAdmin, getComplaintById);

module.exports = router;
