const db = require("../config/database");
const { syncEmployeeCurrentMonthSalary } = require("../services/salaryService");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");
const {
    canonicalizeStaffRole,
    formatStaffRoleLabel,
    isCricketBoxStaffRole
} = require("../utils/cricketHelpers");

const allowedStatuses = ["active", "inactive"];

const normalizeStatus = (status) => {
    const value = String(status || "active").trim().toLowerCase();
    return allowedStatuses.includes(value) ? value : "active";
};

const parseGroundIdsInput = (raw) => {
    if (raw === undefined || raw === null || raw === "") return [];
    let values = raw;
    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed) return [];
        try {
            const parsed = JSON.parse(trimmed);
            values = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
            values = trimmed.split(",");
        }
    } else if (!Array.isArray(raw)) {
        values = [raw];
    }

    const uniqueIds = new Set();
    for (const item of values) {
        const num = Number(item);
        if (Number.isInteger(num) && num > 0) {
            uniqueIds.add(num);
        }
    }
    return Array.from(uniqueIds);
};

const loadAssignedGroundsMap = async (staffIds = []) => {
    if (!Array.isArray(staffIds) || staffIds.length === 0) return new Map();
    try {
        const [rows] = await db.query(
            `SELECT
                csg.staff_id,
                cg.id,
                cg.name,
                cg.location,
                cg.status
             FROM cricket_staff_grounds csg
             INNER JOIN cricket_grounds cg
                 ON cg.id = csg.ground_id
             WHERE csg.staff_id IN (?)
             ORDER BY cg.name ASC`,
            [staffIds]
        );
        const map = new Map();
        for (const row of rows) {
            const key = Number(row.staff_id);
            if (!map.has(key)) map.set(key, []);
            map.get(key).push({
                id: Number(row.id),
                name: row.name,
                location: row.location || "",
                status: row.status || "Active"
            });
        }
        return map;
    } catch (error) {
        if (error && (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR")) {
            return new Map();
        }
        throw error;
    }
};

const enrichStaffRecord = (row, groundsMap) => {
    if (!row) return null;
    const assignedGrounds = groundsMap.get(Number(row.id)) || [];
    return {
        ...row,
        role_label: formatStaffRoleLabel(row.role),
        is_cricket_box_staff: isCricketBoxStaffRole(row.role),
        assigned_grounds: assignedGrounds,
        assigned_ground_ids: assignedGrounds.map((g) => g.id)
    };
};

const syncStaffGroundAssignments = async (connection, staffId, role, rawGroundIds, adminId = null) => {
    try {
        const [tblCheck] = await connection.query(
            `SELECT COUNT(*) AS cnt
             FROM INFORMATION_SCHEMA.TABLES
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'cricket_staff_grounds'`
        );
        if (Number(tblCheck[0]?.cnt || 0) === 0) {
            return;
        }

        await connection.query(
            `DELETE FROM cricket_staff_grounds WHERE staff_id = ?`,
            [staffId]
        );

        if (!isCricketBoxStaffRole(role)) {
            return;
        }

        const groundIds = parseGroundIdsInput(rawGroundIds);
        if (groundIds.length === 0) {
            return;
        }

        const [validGrounds] = await connection.query(
            `SELECT id FROM cricket_grounds WHERE id IN (?)`,
            [groundIds]
        );
        const validIds = validGrounds.map((g) => Number(g.id));
        if (validIds.length === 0) {
            return;
        }

        const values = validIds.map((gid) => [staffId, gid, adminId || null]);
        await connection.query(
            `INSERT INTO cricket_staff_grounds (staff_id, ground_id, assigned_by) VALUES ?`,
            [values]
        );
    } catch (error) {
        if (error && error.code === "ER_NO_SUCH_TABLE") {
            return;
        }
        throw error;
    }
};

const getStaffById = async (id) => {
    const [rows] = await db.query(
        `SELECT id, staff_id, name, email, mobile, role, status, photo, salary, created_at
         FROM staff
         WHERE id = ?
         LIMIT 1`,
        [id]
    );

    if (!rows[0]) return null;
    const map = await loadAssignedGroundsMap([Number(rows[0].id)]);
    return enrichStaffRecord(rows[0], map);
};

// GET /api/admin/staff
const getStaff = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT id, staff_id, name, email, mobile, role, status, photo, salary, created_at
             FROM staff
             ORDER BY id DESC`
        );

        const map = await loadAssignedGroundsMap(rows.map((r) => Number(r.id)));
        const staff = rows.map((row) => enrichStaffRecord(row, map));

        return res.status(200).json({
            success: true,
            staff
        });
    } catch (error) {
        console.error("Get Staff Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch staff.",
            error: error.message
        });
    }
};

// GET /api/admin/staff/:id
const getStaffByIdController = async (req, res) => {
    try {
        const staff = await getStaffById(req.params.id);

        if (!staff) {
            return res.status(404).json({
                success: false,
                message: "Staff not found."
            });
        }

        return res.status(200).json({
            success: true,
            staff
        });
    } catch (error) {
        console.error("Get Staff By ID Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch staff.",
            error: error.message
        });
    }
};

// POST /api/admin/staff
const addStaff = async (req, res) => {
    let connection;
    try {
        const {
            staff_id,
            name,
            email,
            mobile,
            password,
            role,
            status,
            salary,
            assigned_ground_ids
        } = req.body;

        if (
            !staff_id ||
            !name ||
            !email ||
            !password ||
            !role ||
            salary === undefined ||
            salary === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "Staff ID, name, email, password, role and salary are required."
            });
        }

        const cleanStaffId = String(staff_id).trim();
        const cleanName = String(name).trim();
        const cleanEmail = String(email).trim().toLowerCase();
        const cleanMobile = mobile ? String(mobile).trim() : null;
        const cleanRole = canonicalizeStaffRole(role);
        const cleanStatus = normalizeStatus(status);
        const cleanSalary = Number(salary);

        if (!Number.isFinite(cleanSalary) || cleanSalary < 0) {
            return res.status(400).json({
                success: false,
                message: "Salary must be a valid non-negative number.",
                errors: { salary: "Salary must be a valid non-negative number." }
            });
        }

        const [existing] = await db.query(
            `SELECT id
             FROM staff
             WHERE staff_id = ?
             LIMIT 1`,
            [cleanStaffId]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Staff ID already exists.",
                errors: { staff_id: "This Staff ID is already in use." }
            });
        }

        const hashedPassword = await bcrypt.hash(
            String(password),
            10
        );

        const photo = req.file
            ? `staff/${req.file.filename}`
            : null;

        connection = await db.getConnection();
        await connection.beginTransaction();

        const [result] = await connection.query(
            `INSERT INTO staff
             (staff_id, name, email, mobile, password, role, status, photo, salary)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cleanStaffId,
                cleanName,
                cleanEmail,
                cleanMobile,
                hashedPassword,
                cleanRole,
                cleanStatus,
                photo,
                cleanSalary
            ]
        );

        const adminId = req.user?.id || null;
        await syncStaffGroundAssignments(
            connection,
            result.insertId,
            cleanRole,
            assigned_ground_ids,
            adminId
        );

        await syncEmployeeCurrentMonthSalary(connection, {
            personId: result.insertId,
            personType: "staff",
            salary: cleanSalary,
            status: cleanStatus
        });

        await connection.commit();
        connection.release();
        connection = null;

        const staff = await getStaffById(result.insertId);

        return res.status(201).json({
            success: true,
            message: "Staff added successfully.",
            staff
        });
    } catch (error) {
        if (connection) {
            try { await connection.rollback(); } catch {}
            connection.release();
        }
        console.error("Add Staff Error:", error);

        if (req.file) {
            const uploadedPath = path.join(
                __dirname,
                "..",
                "uploads",
                "staff",
                req.file.filename
            );

            if (fs.existsSync(uploadedPath)) {
                fs.unlinkSync(uploadedPath);
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to add staff.",
            error: error.message
        });
    }
};

// PUT /api/admin/staff/:id
const updateStaff = async (req, res) => {
    let connection;
    try {
        const { id } = req.params;

        const existingStaff = await getStaffById(id);

        if (!existingStaff) {
            return res.status(404).json({
                success: false,
                message: "Staff not found."
            });
        }

        const {
            staff_id,
            name,
            email,
            mobile,
            password,
            role,
            status,
            salary,
            assigned_ground_ids
        } = req.body;

        if (
            !staff_id ||
            !name ||
            !email ||
            !role ||
            salary === undefined ||
            salary === ""
        ) {
            return res.status(400).json({
                success: false,
                message: "Staff ID, name, email, role and salary are required."
            });
        }

        const cleanStaffId = String(staff_id).trim();
        const cleanName = String(name).trim();
        const cleanEmail = String(email).trim().toLowerCase();
        const cleanMobile = mobile ? String(mobile).trim() : null;
        const cleanRole = canonicalizeStaffRole(role);
        const cleanStatus = normalizeStatus(status);
        const cleanSalary = Number(salary);

        if (!Number.isFinite(cleanSalary) || cleanSalary < 0) {
            return res.status(400).json({
                success: false,
                message: "Salary must be a valid non-negative number.",
                errors: { salary: "Salary must be a valid non-negative number." }
            });
        }

        const [duplicate] = await db.query(
            `SELECT id
             FROM staff
             WHERE staff_id = ? AND id <> ?
             LIMIT 1`,
            [cleanStaffId, Number(id)]
        );

        if (duplicate.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Staff ID already exists.",
                errors: { staff_id: "This Staff ID is already in use." }
            });
        }

        const [pwRows] = await db.query(
            `SELECT password FROM staff WHERE id = ? LIMIT 1`,
            [id]
        );
        let newPassword = pwRows[0]?.password || "";

        if (password && String(password).trim()) {
            newPassword = await bcrypt.hash(
                String(password),
                10
            );
        }

        let newPhoto = existingStaff.photo;

        if (req.file) {
            newPhoto = `staff/${req.file.filename}`;
        }

        connection = await db.getConnection();
        await connection.beginTransaction();

        await connection.query(
            `UPDATE staff
             SET staff_id = ?,
                 name = ?,
                 email = ?,
                 mobile = ?,
                 password = ?,
                 role = ?,
                 status = ?,
                 photo = ?,
                 salary = ?
             WHERE id = ?`,
            [
                cleanStaffId,
                cleanName,
                cleanEmail,
                cleanMobile,
                newPassword,
                cleanRole,
                cleanStatus,
                newPhoto,
                cleanSalary,
                id
            ]
        );

        await syncEmployeeCurrentMonthSalary(connection, {
            personId: Number(id),
            personType: "staff",
            salary: cleanSalary,
            status: cleanStatus
        });

        if (assigned_ground_ids !== undefined || !isCricketBoxStaffRole(cleanRole)) {
            await syncStaffGroundAssignments(
                connection,
                Number(id),
                cleanRole,
                assigned_ground_ids,
                req.user?.id || null
            );
        }

        await connection.commit();
        connection.release();
        connection = null;

        if (req.file && existingStaff.photo) {
            const oldPhotoName = String(existingStaff.photo)
                .replace(/^uploads\/staff\//, "")
                .replace(/^staff\//, "")
                .replace(/^\/+/, "");

            const oldPhotoPath = path.join(
                __dirname,
                "..",
                "uploads",
                "staff",
                oldPhotoName
            );

            if (
                oldPhotoName &&
                fs.existsSync(oldPhotoPath)
            ) {
                fs.unlinkSync(oldPhotoPath);
            }
        }

        const staff = await getStaffById(id);

        return res.status(200).json({
            success: true,
            message: "Staff updated successfully.",
            staff
        });
    } catch (error) {
        if (connection) {
            try { await connection.rollback(); } catch {}
            connection.release();
        }
        console.error("Update Staff Error:", error);

        if (req.file) {
            const uploadedPath = path.join(
                __dirname,
                "..",
                "uploads",
                "staff",
                req.file.filename
            );

            if (fs.existsSync(uploadedPath)) {
                fs.unlinkSync(uploadedPath);
            }
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update staff.",
            error: error.message
        });
    }
};

// PATCH /api/admin/staff/:id/status
const updateStaffStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const status = normalizeStatus(req.body.status);

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Status must be active or inactive."
            });
        }

        const existingStaff = await getStaffById(id);

        if (!existingStaff) {
            return res.status(404).json({
                success: false,
                message: "Staff not found."
            });
        }

        await db.query(
            `UPDATE staff
             SET status = ?
             WHERE id = ?`,
            [status, id]
        );

        const staff = await getStaffById(id);

        return res.status(200).json({
            success: true,
            message: `Staff ${status === "active" ? "activated" : "deactivated"} successfully.`,
            staff
        });
    } catch (error) {
        console.error("Update Staff Status Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update staff status.",
            error: error.message
        });
    }
};

module.exports = {
    getStaff,
    getStaffById: getStaffByIdController,
    addStaff,
    updateStaff,
    updateStaffStatus
};
