const express = require("express");

const router = express.Router();

const {
    getCricketReports
} = require("../controllers/adminCricketReportController");

const authMiddleware = require("../middleware/authMiddleware");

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

router.get(
    "/",
    authMiddleware,
    requireAdmin,
    getCricketReports
);

module.exports = router;