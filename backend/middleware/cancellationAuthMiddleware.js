const jwt = require("jsonwebtoken");
const db = require("../config/database");

const extractBearer = (req) => {
    const authHeader = req.headers.authorization || "";
    return authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
};

const getSecret = () =>
    process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || "hostel_management_secret";

const requireAdmin = async (req, res, next) => {
    try {
        const token = extractBearer(req);
        if (!token) {
            return res.status(401).json({ success: false, message: "Admin authentication required." });
        }

        const decoded = jwt.verify(token, getSecret());
        if (String(decoded.role || "").toLowerCase() !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Admin authorization required."
            });
        }

        const adminId = Number(decoded.id || 0);
        if (!Number.isInteger(adminId) || adminId <= 0) {
            return res.status(401).json({ success: false, message: "Invalid admin authentication token." });
        }

        const [rows] = await db.query(
            `SELECT id, name, email, phone, photo FROM admins WHERE id = ? LIMIT 1`,
            [adminId]
        );
        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: "Admin account not found." });
        }

        req.user = decoded;
        req.admin = rows[0];
        return next();
    } catch {
        return res.status(401).json({ success: false, message: "Invalid or expired admin token." });
    }
};

module.exports = {
    requireAdmin
};
