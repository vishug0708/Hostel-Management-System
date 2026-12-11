const express = require("express");
const db = require("../config/database");

const {
    applyGatePass,
    getMyGatePasses,
    getGatePassById
} = require("../controllers/studentGatePassController");

const router = express.Router();

const checkStudentGatePassAccess = async (req, res, next) => {
    try {
        const studentId = Number(req.params?.student_id || req.body?.student_id || 0);
        if (!Number.isInteger(studentId) || studentId <= 0) return next();
        const [rows] = await db.query(
            `SELECT status, admission_status, portal_restricted FROM students WHERE id = ? LIMIT 1`,
            [studentId]
        );
        if (rows.length > 0) {
            const st = rows[0];
            if (String(st.status || "").toLowerCase() === "cancelled" || String(st.admission_status || "").toLowerCase() === "cancelled") {
                return res.status(403).json({
                    success: false,
                    code: "ACCOUNT_DEACTIVATED",
                    message: "Your hostel admission has been successfully cancelled. Your student hostel portal account is no longer active."
                });
            }
            if (Boolean(st.portal_restricted)) {
                return res.status(403).json({
                    success: false,
                    code: "PORTAL_RESTRICTED",
                    message: "Your hostel cancellation is approved for final checkout. Gate pass services are disabled."
                });
            }
        }
        return next();
    } catch (err) {
        if (err.code === "ER_BAD_FIELD_ERROR") return next();
        return next();
    }
};

// ======================================================
// APPLY GATE PASS
// POST /api/student/gatepass/apply
// ======================================================

router.post(
    "/apply",
    checkStudentGatePassAccess,
    applyGatePass
);

// ======================================================
// GET MY GATE PASSES
// GET /api/student/gatepass/my/:student_id
// ======================================================

router.get(
    "/my/:student_id",
    checkStudentGatePassAccess,
    getMyGatePasses
);

// ======================================================
// GET SINGLE GATE PASS
// GET /api/student/gatepass/:student_id/:gate_pass_id
// ======================================================

router.get(
    "/:student_id/:gate_pass_id",
    checkStudentGatePassAccess,
    getGatePassById
);

module.exports = router;
