const jwt = require("jsonwebtoken");
const db = require("../config/database");

const extractBearerToken = (req) => {
    const authHeader = req.headers.authorization || "";
    if (!authHeader.startsWith("Bearer ")) return "";
    return authHeader.slice(7).trim();
};

const getJwtSecret = () => process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || "";

const requireStudent = async (req, res, next) => {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const secret = getJwtSecret();
        if (!secret) {
            return res.status(500).json({
                success: false,
                message: "JWT secret is not configured."
            });
        }

        const decoded = jwt.verify(token, secret);
        const role = String(decoded.role || "").toLowerCase();
        if (role && role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Student authorization required."
            });
        }

        const studentId = Number(decoded.student_id || decoded.id || 0);
        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid student authentication token."
            });
        }

        let rows;
        try {
            [rows] = await db.query(
                `SELECT id, name, email, mobile, hostel, photo, status, admission_status, portal_restricted, session_version
                 FROM students
                 WHERE id = ?
                 LIMIT 1`,
                [studentId]
            );
        } catch (colErr) {
            if (colErr.code !== "ER_BAD_FIELD_ERROR") throw colErr;
            [rows] = await db.query(
                `SELECT id, name, email, mobile, hostel, photo
                 FROM students
                 WHERE id = ?
                 LIMIT 1`,
                [studentId]
            );
        }

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Student account not found."
            });
        }

        const student = rows[0];

        if (
            String(student.status || "").toLowerCase() === "cancelled" ||
            String(student.admission_status || "").toLowerCase() === "cancelled" ||
            (student.status && String(student.status).toLowerCase() !== "active")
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
            Number(decoded.session_version) !== Number(student.session_version || 1)
        ) {
            return res.status(401).json({
                success: false,
                code: "ACCOUNT_DEACTIVATED",
                message: "Session expired or invalidated."
            });
        }

        const urlPath = String(req.originalUrl || "");
        const isCancellationOrAuth =
            urlPath.startsWith("/api/student/hostel-cancellation") ||
            urlPath.startsWith("/api/student/auth");

        if (Boolean(student.portal_restricted) && urlPath.startsWith("/api/student") && !isCancellationOrAuth) {
            return res.status(403).json({
                success: false,
                code: "PORTAL_RESTRICTED",
                message:
                    "Your hostel cancellation is approved for final checkout. Only Hostel Cancellation tracking and Logout are accessible."
            });
        }

        req.user = decoded;
        req.student = student;
        return next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired student token."
        });
    }
};

const requireRector = async (req, res, next) => {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Rector authentication required."
            });
        }

        let rectorId = null;
        const legacyMatch = token.match(/^rector-(\d+)$/i);
        if (legacyMatch) {
            rectorId = Number(legacyMatch[1]);
        } else {
            const secret = getJwtSecret();
            if (!secret) {
                return res.status(500).json({
                    success: false,
                    message: "JWT secret is not configured."
                });
            }
            const decoded = jwt.verify(token, secret);
            const role = String(decoded.role || "").toLowerCase();
            if (role && role !== "rector") {
                return res.status(403).json({
                    success: false,
                    message: "Access denied. Rector authorization required."
                });
            }
            rectorId = Number(decoded.id || decoded.rector_id || 0);
        }

        if (!Number.isInteger(rectorId) || rectorId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid Rector authentication token."
            });
        }

        const [rows] = await db.query(
            `SELECT id, rector_id, name, email, phone, status, photo
             FROM rectors
             WHERE id = ?
             LIMIT 1`,
            [rectorId]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Rector account not found."
            });
        }

        if (String(rows[0].status || "").toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your Rector account is inactive."
            });
        }

        req.rector = rows[0];
        return next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired Rector token."
        });
    }
};

const requireSecurity = async (req, res, next) => {
    try {
        const token = extractBearerToken(req);
        if (!token) {
            return res.status(401).json({
                success: false,
                message: "Security authentication required."
            });
        }

        const secret = getJwtSecret() || "hostel_management_secret";
        const decoded = jwt.verify(token, secret);
        const role = String(decoded.role || "").toLowerCase();

        if (role && role !== "security") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Security authorization required."
            });
        }

        const securityId = Number(decoded.id || decoded.security_id || 0);
        if (!Number.isInteger(securityId) || securityId <= 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid Security authentication token."
            });
        }

        const [rows] = await db.query(
            `SELECT id, name, email, mobile, hostel_name, shift, status, photo
             FROM security
             WHERE id = ?
             LIMIT 1`,
            [securityId]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Security account not found."
            });
        }

        if (String(rows[0].status || "").toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your Security account is inactive."
            });
        }

        req.user = decoded;
        req.security = rows[0];
        return next();
    } catch {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired Security token."
        });
    }
};

const createRateLimiter = ({
    windowMs = 60 * 1000,
    maxRequests = 40,
    message = "Too many requests. Please wait a moment and try again.",
    keyFn = null
} = {}) => {
    const buckets = new Map();

    return (req, res, next) => {
        const now = Date.now();
        const key = String(
            (typeof keyFn === "function" ? keyFn(req) : null) ||
            req.security?.id ||
            req.user?.id ||
            req.ip ||
            "anon"
        );

        const timestamps = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
        if (timestamps.length >= maxRequests) {
            const oldest = timestamps[0] || now;
            const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
            res.setHeader("Retry-After", String(retryAfterSec));
            return res.status(429).json({
                success: false,
                message
            });
        }

        timestamps.push(now);
        buckets.set(key, timestamps);

        // Periodic pruning so memory stays bounded
        if (buckets.size > 5000) {
            for (const [k, vals] of buckets.entries()) {
                if (vals.every((ts) => now - ts >= windowMs)) {
                    buckets.delete(k);
                }
            }
        }

        return next();
    };
};

module.exports = {
    requireStudent,
    requireRector,
    requireSecurity,
    createRateLimiter
};
