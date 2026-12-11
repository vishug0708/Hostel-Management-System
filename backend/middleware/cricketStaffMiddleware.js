const jwt = require("jsonwebtoken");
const db = require("../config/database");
const { isCricketBoxStaffRole, formatStaffRoleLabel } = require("../utils/cricketHelpers");

const getJwtSecret = () => process.env.JWT_SECRET || process.env.JWT_SECRET_KEY;

const parseBearerToken = (req) => {
    const authHeader = String(req.headers.authorization || "");
    if (!authHeader.startsWith("Bearer ")) {
        return "";
    }
    return authHeader.slice(7).trim();
};

const fetchStaffAssignedGrounds = async (staffId) => {
    try {
        const [rows] = await db.query(
            `SELECT
                cg.id,
                cg.name,
                cg.location,
                cg.status
             FROM cricket_staff_grounds csg
             INNER JOIN cricket_grounds cg
                 ON cg.id = csg.ground_id
             WHERE csg.staff_id = ?
             ORDER BY cg.name ASC`,
            [staffId]
        );
        return rows.map((row) => ({
            id: Number(row.id),
            name: row.name,
            location: row.location || "",
            status: row.status || "Active"
        }));
    } catch (error) {
        if (error && (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR")) {
            return [];
        }
        throw error;
    }
};

/**
 * Middleware protecting Cricket Box Staff routes.
 * - Rejects Student, Admin, Rector, Security, and unauthenticated callers (401/403).
 * - Rejects inactive staff or unrelated staff roles (403).
 * - Loads live role + assigned cricket grounds onto `req.staff`.
 */
const requireCricketBoxStaff = async (req, res, next) => {
    const token = parseBearerToken(req);
    if (!token) {
        return res.status(401).json({
            success: false,
            message: "Staff authentication required."
        });
    }

    const secret = getJwtSecret();
    if (!secret) {
        return res.status(500).json({
            success: false,
            message: "Server authentication secret is not configured."
        });
    }

    let decoded;
    try {
        decoded = jwt.verify(token, secret);
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired authentication token."
        });
    }

    if (!decoded || decoded.userType !== "staff") {
        return res.status(403).json({
            success: false,
            message: "Access denied. Cricket Box Staff portal requires a staff account."
        });
    }

    const staffId = Number(decoded.id);
    if (!Number.isInteger(staffId) || staffId <= 0) {
        return res.status(401).json({
            success: false,
            message: "Invalid staff identity in token."
        });
    }

    try {
        const [rows] = await db.query(
            `SELECT id, staff_id, name, email, mobile, role, status, photo, salary, created_at
             FROM staff
             WHERE id = ?
             LIMIT 1`,
            [staffId]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Staff account no longer exists."
            });
        }

        const staff = rows[0];
        if (String(staff.status || "active").trim().toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your staff account is inactive. Please contact the administrator."
            });
        }

        if (!isCricketBoxStaffRole(staff.role)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. Cricket Box Staff role required."
            });
        }

        const assignedGrounds = await fetchStaffAssignedGrounds(staff.id);
        const assignedGroundIds = assignedGrounds.map((ground) => ground.id);

        const enrichedStaff = {
            ...staff,
            role_label: formatStaffRoleLabel(staff.role),
            assigned_grounds: assignedGrounds,
            assigned_ground_ids: assignedGroundIds
        };

        req.staff = enrichedStaff;
        req.user = {
            ...decoded,
            id: staff.id,
            staff_id: staff.staff_id,
            role: staff.role,
            userType: "staff"
        };

        return next();
    } catch (error) {
        console.error("Cricket Box Staff Auth Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to verify staff authorization."
        });
    }
};

module.exports = {
    requireCricketBoxStaff,
    fetchStaffAssignedGrounds
};
