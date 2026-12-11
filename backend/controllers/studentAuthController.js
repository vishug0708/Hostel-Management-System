const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const db = require("../config/database");

const studentLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: "Email and password are required."
            });
        }

        let students;
        try {
            [students] = await db.query(
                `
                SELECT
                    id,
                    name,
                    email,
                    password,
                    mobile,
                    photo,
                    status,
                    admission_status,
                    portal_restricted,
                    session_version
                FROM students
                WHERE email = ?
                LIMIT 1
                `,
                [email.trim()]
            );
        } catch (colErr) {
            if (colErr.code !== "ER_BAD_FIELD_ERROR") throw colErr;
            [students] = await db.query(
                `
                SELECT
                    id,
                    name,
                    email,
                    password,
                    mobile,
                    photo
                FROM students
                WHERE email = ?
                LIMIT 1
                `,
                [email.trim()]
            );
        }

        if (students.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const student = students[0];

        if (
            String(student.status || "").toLowerCase() === "cancelled" ||
            String(student.admission_status || "").toLowerCase() === "cancelled"
        ) {
            return res.status(403).json({
                success: false,
                code: "ACCOUNT_DEACTIVATED",
                message:
                    "Your hostel admission has been successfully cancelled. Your student hostel portal account is no longer active."
            });
        }

        if (
            student.status &&
            String(student.status).toLowerCase() !== "active"
        ) {
            return res.status(403).json({
                success: false,
                message: "Your student account is not active."
            });
        }

        const passwordMatch = await bcrypt.compare(
            password,
            student.password
        );

        if (!passwordMatch) {
            return res.status(401).json({
                success: false,
                message: "Invalid email or password."
            });
        }

        const secret =
            process.env.JWT_SECRET ||
            "hostel_management_secret";

        const sessionVersion = Number(student.session_version || 1);

        const token = jwt.sign(
            {
                id: student.id,
                student_id: student.id,
                role: "student",
                session_version: sessionVersion
            },
            secret,
            {
                expiresIn: "1d"
            }
        );

        return res.status(200).json({
            success: true,
            message: "Student login successful.",
            token,
            student: {
                id: student.id,
                name: student.name,
                email: student.email,
                mobile: student.mobile,
                photo: student.photo,
                role: "student",
                status: student.status || "Active",
                admission_status: student.admission_status || "Active",
                portal_restricted: Boolean(student.portal_restricted)
            }
        });

    } catch (error) {
        console.error(
            "Student Login Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Server error during student login.",
            error: error.message
        });
    }
};

module.exports = {
    studentLogin
};