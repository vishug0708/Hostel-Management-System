const db = require("../config/database");
const bcrypt = require("bcryptjs");
const { fetchStaffAssignedGrounds } = require("../middleware/cricketStaffMiddleware");
const { isCricketBoxStaffRole, formatStaffRoleLabel } = require("../utils/cricketHelpers");

const getStaffId = (req) => req.user?.id || req.staff?.id;

const buildStaffProfileResponse = async (staffRow) => {
    if (!staffRow) return null;
    const isCricket = isCricketBoxStaffRole(staffRow.role);
    const assignedGrounds = isCricket ? await fetchStaffAssignedGrounds(staffRow.id) : [];
    return {
        ...staffRow,
        role_label: formatStaffRoleLabel(staffRow.role),
        is_cricket_box_staff: isCricket,
        assigned_grounds: assignedGrounds,
        assigned_ground_ids: assignedGrounds.map((g) => g.id)
    };
};

const getStaffProfile = async (req, res) => {
    try {
        const id = getStaffId(req);
        if (!id) return res.status(401).json({ success: false, message: "Unauthorized." });
        const [rows] = await db.query(
            `SELECT id, staff_id, name, email, mobile, role, status, photo, salary, created_at
             FROM staff
             WHERE id = ?
             LIMIT 1`,
            [id]
        );
        if (!rows.length) return res.status(404).json({ success: false, message: "Staff not found." });
        const staff = await buildStaffProfileResponse(rows[0]);
        return res.json({ success: true, staff });
    } catch (error) {
        console.error("Get Staff Profile Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch staff profile.", error: error.message });
    }
};

const updateStaffProfile = async (req, res) => {
    try {
        const id = getStaffId(req);
        if (!id) return res.status(401).json({ success: false, message: "Unauthorized." });

        const [currentRows] = await db.query(
            `SELECT id, name, email, mobile, photo, role, salary, status FROM staff WHERE id = ? LIMIT 1`,
            [id]
        );
        if (!currentRows.length) return res.status(404).json({ success: false, message: "Staff not found." });

        const current = currentRows[0];
        const cleanName = req.body.name !== undefined ? String(req.body.name).trim() : current.name;
        const cleanEmail = req.body.email !== undefined ? String(req.body.email).trim().toLowerCase() : current.email;
        const incomingMobile = req.body.mobile !== undefined ? req.body.mobile : req.body.phone;
        const cleanMobile = incomingMobile !== undefined ? String(incomingMobile).trim() : current.mobile;

        if (!cleanName || !cleanEmail) {
            return res.status(400).json({ success: false, message: "Name and email are required." });
        }

        const [duplicate] = await db.query(
            `SELECT id FROM staff WHERE email = ? AND id <> ? LIMIT 1`,
            [cleanEmail, id]
        );
        if (duplicate.length > 0) {
            return res.status(409).json({ success: false, message: "Email is already used by another staff member." });
        }

        // Staff cannot self-modify role, salary, status, or assigned_ground_ids
        const photo = req.file ? `uploads/staff/${req.file.filename}` : current.photo;
        await db.query(
            `UPDATE staff SET name = ?, email = ?, mobile = ?, photo = ? WHERE id = ?`,
            [cleanName, cleanEmail, cleanMobile || null, photo, id]
        );

        const [rows] = await db.query(
            `SELECT id, staff_id, name, email, mobile, role, status, photo, salary, created_at
             FROM staff
             WHERE id = ?
             LIMIT 1`,
            [id]
        );
        const staff = await buildStaffProfileResponse(rows[0]);
        return res.json({ success: true, message: "Staff profile updated successfully.", staff, photo: staff.photo });
    } catch (error) {
        console.error("Update Staff Profile Error:", error);
        return res.status(500).json({ success: false, message: "Profile update failed.", error: error.message });
    }
};

const changeStaffPassword = async (req, res) => {
    try {
        const id = getStaffId(req);
        if (!id) return res.status(401).json({ success: false, message: "Unauthorized." });
        const { currentPassword, newPassword, confirmPassword } = req.body;
        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({ success: false, message: "Please fill all password fields." });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: "New password must be at least 6 characters." });
        }
        if (newPassword !== confirmPassword) {
            return res.status(400).json({ success: false, message: "New password and confirm password do not match." });
        }
        if (currentPassword === newPassword) {
            return res.status(400).json({ success: false, message: "New password must be different from current password." });
        }
        const [rows] = await db.query(`SELECT password FROM staff WHERE id = ? LIMIT 1`, [id]);
        if (!rows.length) return res.status(404).json({ success: false, message: "Staff not found." });
        const ok = await bcrypt.compare(String(currentPassword), rows[0].password);
        if (!ok) return res.status(400).json({ success: false, message: "Current password is incorrect." });
        const hash = await bcrypt.hash(String(newPassword), 10);
        await db.query(`UPDATE staff SET password = ? WHERE id = ?`, [hash, id]);
        return res.json({ success: true, message: "Password changed successfully." });
    } catch (error) {
        console.error("Staff Change Password Error:", error);
        return res.status(500).json({ success: false, message: "Password change failed.", error: error.message });
    }
};

module.exports = { getStaffProfile, updateStaffProfile, changeStaffPassword };
