const jwt = require("jsonwebtoken");
const db = require("../config/database");

const checkStudentAccountState = async (studentId) => {
    try {
        const [rows] = await db.query(
            `SELECT id, status, admission_status, portal_restricted, session_version
             FROM students
             WHERE id = ?
             LIMIT 1`,
            [studentId]
        );
        return rows[0] || null;
    } catch (err) {
        if (err.code === "ER_BAD_FIELD_ERROR") {
            const [fallbackRows] = await db.query(
                `SELECT id FROM students WHERE id = ? LIMIT 1`,
                [studentId]
            );
            return fallbackRows[0] ? { id: fallbackRows[0].id, status: "Active", admission_status: "Active", portal_restricted: 0, session_version: 1 } : null;
        }
        throw err;
    }
};

const authMiddleware = async (req, res, next) => {

    try {

        // Authorization header
        const authHeader = req.headers.authorization;

        if (!authHeader) {

            return res.status(401).json({
                success: false,
                message: "Access denied. Please login first."
            });

        }


        // Expected:
        // Authorization: Bearer TOKEN

        const parts = authHeader.split(" ");

        if (
            parts.length !== 2 ||
            parts[0] !== "Bearer"
        ) {

            return res.status(401).json({
                success: false,
                message: "Invalid authorization format"
            });

        }


        const token = parts[1];


        // Verify JWT
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || "hostel_management_secret"
        );

        // Enforce active session & portal restriction checks for student sessions
        if (String(decoded.role || "").toLowerCase() === "student") {
            const studentId = Number(decoded.student_id || decoded.id || 0);
            const studentRow = studentId > 0 ? await checkStudentAccountState(studentId) : null;

            if (!studentRow) {
                return res.status(401).json({
                    success: false,
                    code: "ACCOUNT_DEACTIVATED",
                    message: "Student account not found or deactivated."
                });
            }

            if (
                String(studentRow.status || "").toLowerCase() === "cancelled" ||
                String(studentRow.admission_status || "").toLowerCase() === "cancelled" ||
                String(studentRow.status || "active").toLowerCase() !== "active"
            ) {
                return res.status(401).json({
                    success: false,
                    code: "ACCOUNT_DEACTIVATED",
                    message:
                        "Your hostel admission has been successfully cancelled. Your student hostel portal account is no longer active."
                });
            }

            if (
                decoded.session_version !== undefined &&
                Number(decoded.session_version) !== Number(studentRow.session_version || 1)
            ) {
                return res.status(401).json({
                    success: false,
                    code: "ACCOUNT_DEACTIVATED",
                    message: "Session expired or invalidated. Please sign in again."
                });
            }

            const urlPath = String(req.originalUrl || "");
            const isCancellationOrAuth =
                urlPath.startsWith("/api/student/hostel-cancellation") ||
                urlPath.startsWith("/api/student/auth");

            if (Boolean(studentRow.portal_restricted) && urlPath.startsWith("/api/student") && !isCancellationOrAuth) {
                return res.status(403).json({
                    success: false,
                    code: "PORTAL_RESTRICTED",
                    message:
                        "Your hostel cancellation is approved for final checkout. Only Hostel Cancellation tracking and Logout are accessible."
                });
            }
        }

        // Store user information
        req.user = decoded;


        // Continue
        next();


    } catch (error) {

        console.error("JWT Error:", error.message);

        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });

    }

};


module.exports = authMiddleware;