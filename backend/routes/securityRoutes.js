const express = require("express");

const {
  getSecurityProfile,
  getSecurityDashboard,
  getSecurityGatePassSummary,
} = require("../controllers/securityController");

const router = express.Router();
router.use(require("../middleware/authMiddleware"), (req, res, next) => {
  if (req.user?.role !== "security" || req.user.userType === "staff")
    return res.status(403).json({ success: false, message: "Security account required" });
  next();
});
router.param("id", (req, res, next, id) =>
  Number(req.user.id) === Number(id)
    ? next()
    : res.status(403).json({ success: false, message: "Access denied" }),
);

// ===============================
// SECURITY PROFILE
// ===============================

router.get("/profile/:id", getSecurityProfile);

// ===============================
// SECURITY DASHBOARD
// ===============================

router.get("/dashboard/:id", getSecurityDashboard);

// ===============================
// SECURITY GATE PASS SUMMARY
// ===============================

router.get("/gatepass", getSecurityGatePassSummary);

module.exports = router;
