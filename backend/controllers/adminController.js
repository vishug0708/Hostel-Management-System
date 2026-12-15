const bcrypt = require("bcryptjs");
const db = require("../config/database");

// =====================================================
// GET ADMIN PROFILE
// =====================================================
const getAdminProfile = async (req, res) => {
    try {
        const adminId = req.user.id;
        const sql = `
            SELECT id, name, email, phone, photo
            FROM admins
            WHERE id = ?
            LIMIT 1
        `;
        const [results] = await db.query(sql, [adminId]);
        if (results.length === 0) {
            return res.status(404).json({ success: false, message: "Admin not found" });
        }
        return res.status(200).json({ success: true, admin: results[0] });
    } catch (error) {
        console.error("Admin Profile Database Error:", error);
        return res.status(500).json({ success: false, message: "Database error", error: error.message });
    }
};

// =====================================================
// UPDATE ADMIN PROFILE
// =====================================================
const updateAdminProfile = async (req, res) => {
    try {
        const adminId = req.user.id;
        const { name, email, phone } = req.body;

        if (!name || !email || !phone) {
            return res.status(400).json({ success: false, message: "Name, email and phone are required" });
        }

        const values = [name.trim(), email.trim(), phone.trim()];
        let sql = `UPDATE admins SET name = ?, email = ?, phone = ?`;

        if (req.file) {
            sql += `, photo = ?`;
            values.push(`/uploads/admins/${req.file.filename}`);
        }

        sql += ` WHERE id = ?`;
        values.push(adminId);

        const [result] = await db.query(sql, values);
        if (result.affectedRows === 0) {
            return res.status(404).json({ success: false, message: "Admin not found" });
        }

        const [rows] = await db.query(
            `SELECT id, name, email, phone, photo FROM admins WHERE id = ? LIMIT 1`,
            [adminId]
        );

        return res.status(200).json({
            success: true,
            message: "Admin profile updated successfully",
            admin: rows[0]
        });
    } catch (error) {
        console.error("Admin Profile Update Error:", error);
        return res.status(500).json({ success: false, message: "Database error", error: error.message });
    }
};

// =====================================================
// CHANGE ADMIN PASSWORD
// =====================================================
const changeAdminPassword = async (req, res) => {
    try {
        const adminId = req.user.id;
        const { currentPassword, newPassword, confirmPassword } = req.body;

        if (!currentPassword || !newPassword || !confirmPassword) {
            return res.status(400).json({ success: false, message: "All password fields are required" });
        }
        if (newPassword.length < 6) {
            return res.status(400).json({ success: false, message: "New password must be at least 6 characters" });
        }
        if (newPassword !== confirmPassword) {
            return res.status(400).json({ success: false, message: "New password and confirm password do not match" });
        }

        const [results] = await db.query(
            `SELECT id, password FROM admins WHERE id = ? LIMIT 1`,
            [adminId]
        );
        if (results.length === 0) {
            return res.status(404).json({ success: false, message: "Admin not found" });
        }

        const passwordMatch = await bcrypt.compare(currentPassword, results[0].password);
        if (!passwordMatch) {
            return res.status(401).json({ success: false, message: "Current password is incorrect" });
        }

        const hashedPassword = await bcrypt.hash(newPassword, 10);
        const [updateResult] = await db.query(
            `UPDATE admins SET password = ? WHERE id = ?`,
            [hashedPassword, adminId]
        );
        if (updateResult.affectedRows === 0) {
            return res.status(404).json({ success: false, message: "Admin not found" });
        }
        return res.status(200).json({ success: true, message: "Password changed successfully" });
    } catch (error) {
        console.error("Change Admin Password Error:", error);
        return res.status(500).json({ success: false, message: "Server error", error: error.message });
    }
};

// =====================================================
// GET ADMIN DASHBOARD (REAL-TIME DATABASE INTEGRATION)
// =====================================================
const getAdminDashboard = async (req, res) => {
    try {
        if (!req.user || String(req.user.role || "").toLowerCase() !== "admin") {
            return res.status(403).json({
                success: false,
                message: "Access denied. Admin authorization required."
            });
        }

        const [studentCols] = await db.query(`SHOW COLUMNS FROM students`);
        const studentColSet = new Set(studentCols.map((col) => col.Field));
        const hasStudentCreatedAt = studentColSet.has("created_at");
        const studentRegCol = studentColSet.has("registration_number")
            ? "registration_number"
            : studentColSet.has("reg_no")
                ? "reg_no"
                : null;

        const [
            [studentRows],
            [roomRows],
            [feePaymentRows],
            [feeInvoiceRows],
            [recentFeePayments],
            [recentRoomCreations],
            [recentRoomAllocations],
            [recentAnnouncements],
            [recentInvoices],
            [recentComplaints],
            [recentGatePasses],
            [recentStaff],
            [recentStudents]
        ] = await Promise.all([
            db.query(
                hasStudentCreatedAt
                    ? `
                        SELECT
                            COUNT(*) AS totalStudents,
                            COALESCE(SUM(
                                CASE
                                    WHEN YEAR(created_at) = YEAR(CURDATE())
                                     AND MONTH(created_at) = MONTH(CURDATE())
                                    THEN 1 ELSE 0
                                END
                            ), 0) AS newStudentsThisMonth
                        FROM students
                    `
                    : `
                        SELECT COUNT(*) AS totalStudents
                        FROM students
                    `
            ),
            db.query(`
                SELECT
                    COUNT(r.id) AS totalRooms,
                    COALESCE(SUM(CASE WHEN r.status = 'Maintenance' THEN 1 ELSE 0 END), 0) AS maintenanceRooms,
                    COALESCE(SUM(
                        CASE
                            WHEN r.status != 'Maintenance'
                             AND (COALESCE(ra_counts.active_beds, 0) > 0 OR r.status = 'Occupied')
                            THEN 1 ELSE 0
                        END
                    ), 0) AS occupiedRooms,
                    COALESCE(SUM(
                        CASE
                            WHEN r.status != 'Maintenance'
                             AND COALESCE(ra_counts.active_beds, 0) = 0
                             AND r.status != 'Occupied'
                            THEN 1 ELSE 0
                        END
                    ), 0) AS vacantRooms,
                    COALESCE(SUM(r.total_beds), 0) AS totalBeds,
                    COALESCE(SUM(COALESCE(ra_counts.active_beds, 0)), 0) AS allocatedBeds
                FROM rooms r
                LEFT JOIN (
                    SELECT room_id, COUNT(*) AS active_beds
                    FROM room_allocation
                    WHERE status = 'Allocated'
                    GROUP BY room_id
                ) ra_counts ON ra_counts.room_id = r.id
            `),
            db.query(`
                SELECT
                    COALESCE(SUM(amount), 0) AS collectedFees,
                    COALESCE(SUM(
                        CASE
                            WHEN YEAR(payment_date) = YEAR(CURDATE())
                             AND MONTH(payment_date) = MONTH(CURDATE())
                            THEN amount ELSE 0
                        END
                    ), 0) AS currentMonthCollected,
                    COALESCE(SUM(
                        CASE
                            WHEN YEAR(payment_date) = YEAR(DATE_SUB(CURDATE(), INTERVAL 1 MONTH))
                             AND MONTH(payment_date) = MONTH(DATE_SUB(CURDATE(), INTERVAL 1 MONTH))
                            THEN amount ELSE 0
                        END
                    ), 0) AS previousMonthCollected
                FROM fee_payments
                WHERE status = 'Success'
            `),
            db.query(`
                SELECT
                    COALESCE(SUM(
                        CASE
                            WHEN status IN ('Unpaid', 'Pending', 'Partially Paid', 'Overdue')
                             AND balance_amount > 0
                            THEN balance_amount ELSE 0
                        END
                    ), 0) AS pendingFees,
                    COALESCE(COUNT(
                        CASE
                            WHEN status IN ('Unpaid', 'Pending', 'Partially Paid', 'Overdue')
                             AND balance_amount > 0
                            THEN 1
                        END
                    ), 0) AS pendingInvoices
                FROM fee_invoices
                WHERE status != 'Cancelled'
            `),
            db.query(`
                SELECT
                    fp.id,
                    fp.amount,
                    fp.payment_date AS timestamp,
                    fp.receipt_no,
                    fp.payment_method,
                    s.id AS student_id,
                    s.name AS student_name,
                    fi.semester_number,
                    COALESCE(fi.invoice_no, fi.invoice_number) AS invoice_no
                FROM fee_payments fp
                LEFT JOIN students s ON s.id = fp.student_id
                LEFT JOIN fee_invoices fi ON fi.id = fp.invoice_id
                WHERE fp.status = 'Success'
                ORDER BY fp.payment_date DESC, fp.id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    id,
                    room_no,
                    block,
                    hostel,
                    total_beds,
                    created_at AS timestamp
                FROM rooms
                ORDER BY created_at DESC, id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    ra.id,
                    ra.bed_no,
                    ra.status,
                    ra.created_at AS timestamp,
                    r.room_no,
                    r.block,
                    s.id AS student_id,
                    s.name AS student_name
                FROM room_allocation ra
                INNER JOIN rooms r ON r.id = ra.room_id
                INNER JOIN students s ON s.id = ra.student_id
                WHERE ra.status = 'Allocated'
                ORDER BY ra.created_at DESC, ra.id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    id,
                    title,
                    announcement_date AS timestamp
                FROM announcements
                ORDER BY announcement_date DESC, id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    fi.id,
                    COALESCE(fi.invoice_no, fi.invoice_number, CONCAT('INV-', fi.id)) AS invoice_no,
                    fi.total_amount,
                    fi.semester_number,
                    fi.created_at AS timestamp,
                    s.id AS student_id,
                    s.name AS student_name
                FROM fee_invoices fi
                LEFT JOIN students s ON s.id = fi.student_id
                WHERE fi.status != 'Cancelled'
                ORDER BY fi.created_at DESC, fi.id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    c.id,
                    c.complaint_code,
                    c.subject,
                    c.category,
                    c.created_at AS timestamp,
                    s.name AS student_name
                FROM complaints c
                LEFT JOIN students s ON s.id = c.student_id
                ORDER BY c.created_at DESC, c.id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    gp.id,
                    gp.destination,
                    gp.rector AS status,
                    gp.created_at AS timestamp,
                    s.name AS student_name
                FROM gate_pass gp
                LEFT JOIN students s ON s.id = gp.student_id
                ORDER BY gp.created_at DESC, gp.id DESC
                LIMIT 25
            `),
            db.query(`
                SELECT
                    id,
                    staff_id,
                    name,
                    role,
                    created_at AS timestamp
                FROM staff
                WHERE created_at IS NOT NULL
                ORDER BY created_at DESC, id DESC
                LIMIT 25
            `),
            hasStudentCreatedAt
                ? db.query(`
                    SELECT
                        id,
                        name,
                        ${studentRegCol ? `\`${studentRegCol}\` AS registration_number,` : "NULL AS registration_number,"}
                        created_at AS timestamp
                    FROM students
                    WHERE created_at IS NOT NULL
                    ORDER BY created_at DESC, id DESC
                    LIMIT 25
                `)
                : Promise.resolve([[]])
        ]);

        const totalStudents = Number(studentRows[0]?.totalStudents || 0);
        const newStudentsThisMonth = hasStudentCreatedAt
            ? Number(studentRows[0]?.newStudentsThisMonth || 0)
            : null;
        const totalRooms = Number(roomRows[0]?.totalRooms || 0);
        const occupiedRooms = Number(roomRows[0]?.occupiedRooms || 0);
        const vacantRooms = Number(roomRows[0]?.vacantRooms || 0);
        const maintenanceRooms = Number(roomRows[0]?.maintenanceRooms || 0);
        const totalBeds = Number(roomRows[0]?.totalBeds || 0);
        const allocatedBeds = Number(roomRows[0]?.allocatedBeds || 0);

        const collectedFees = Number(feePaymentRows[0]?.collectedFees || 0);
        const currentMonthCollected = Number(feePaymentRows[0]?.currentMonthCollected || 0);
        const previousMonthCollected = Number(feePaymentRows[0]?.previousMonthCollected || 0);
        const monthlyCollectionGrowth =
            previousMonthCollected > 0
                ? Number((((currentMonthCollected - previousMonthCollected) / previousMonthCollected) * 100).toFixed(1))
                : null;

        const pendingFees = Number(feeInvoiceRows[0]?.pendingFees || 0);
        const pendingInvoices = Number(feeInvoiceRows[0]?.pendingInvoices || 0);

        const occupancyPercentage =
            totalRooms > 0 ? Number(((occupiedRooms / totalRooms) * 100).toFixed(1)) : 0;
        const vacancyPercentage =
            totalRooms > 0 ? Number(((vacantRooms / totalRooms) * 100).toFixed(1)) : 0;
        const maintenancePercentage =
            totalRooms > 0 ? Number(((maintenanceRooms / totalRooms) * 100).toFixed(1)) : 0;

        // Build unified activity stream solely from verified database timestamps
        const activities = [];
        const seenIds = new Set();

        const pushActivity = ({ id, type, title, description, meta, timestamp }) => {
            if (!id || !timestamp || seenIds.has(id)) return;
            const parsed = new Date(timestamp);
            if (Number.isNaN(parsed.getTime())) return;
            seenIds.add(id);
            activities.push({
                id,
                type,
                title,
                description,
                meta,
                timestamp: parsed.toISOString()
            });
        };

        for (const row of recentFeePayments) {
            const amt = Number(row.amount || 0).toLocaleString("en-IN");
            const sem = row.semester_number ? `Semester ${row.semester_number}` : "Hostel Fee";
            pushActivity({
                id: `fee-pay-${row.id}`,
                type: "fee_payment",
                title: "Fee Payment Received",
                description: `${row.student_name || `Student #${row.student_id}`} paid ₹${amt} (${sem})`,
                meta: row.receipt_no ? `Receipt ${row.receipt_no} · Test Mode` : "Test Mode",
                timestamp: row.timestamp
            });
        }

        for (const row of recentInvoices) {
            const amt = Number(row.total_amount || 0).toLocaleString("en-IN");
            const sem = row.semester_number ? `Semester ${row.semester_number}` : "Semester Fee";
            pushActivity({
                id: `fee-inv-${row.id}`,
                type: "fee_invoice",
                title: "Fee Invoice Generated",
                description: `${row.invoice_no} (₹${amt}) issued to ${row.student_name || `Student #${row.student_id}`}`,
                meta: sem,
                timestamp: row.timestamp
            });
        }

        for (const row of recentRoomCreations) {
            pushActivity({
                id: `room-create-${row.id}`,
                type: "room_created",
                title: "Hostel Room Added",
                description: `Room ${row.room_no} added in Block ${row.block}`,
                meta: `${row.total_beds} beds`,
                timestamp: row.timestamp
            });
        }

        for (const row of recentRoomAllocations) {
            pushActivity({
                id: `room-alloc-${row.id}`,
                type: "room_allocated",
                title: "Room Allocated",
                description: `Room ${row.room_no} (Bed ${row.bed_no}) assigned to ${row.student_name || `Student #${row.student_id}`}`,
                meta: `Block ${row.block}`,
                timestamp: row.timestamp
            });
        }

        for (const row of recentAnnouncements) {
            pushActivity({
                id: `announce-${row.id}`,
                type: "announcement",
                title: "Announcement Published",
                description: row.title,
                meta: "Notice Board",
                timestamp: row.timestamp
            });
        }

        for (const row of recentComplaints) {
            pushActivity({
                id: `complaint-${row.id}`,
                type: "complaint",
                title: "Complaint Submitted",
                description: `${row.subject || "Maintenance request"} by ${row.student_name || "Student"}`,
                meta: row.complaint_code || row.category || "Complaint",
                timestamp: row.timestamp
            });
        }

        for (const row of recentGatePasses) {
            pushActivity({
                id: `gatepass-${row.id}`,
                type: "gate_pass",
                title: "Gate Pass Requested",
                description: `${row.student_name || "Student"} requested pass to ${row.destination || "outside"}`,
                meta: row.status || "Pending",
                timestamp: row.timestamp
            });
        }

        for (const row of recentStaff) {
            pushActivity({
                id: `staff-add-${row.id}`,
                type: "staff_added",
                title: "New Staff Added",
                description: `${row.name || `Staff #${row.id}`} joined as ${row.role || "Staff"}`,
                meta: row.staff_id || `#${row.id}`,
                timestamp: row.timestamp
            });
        }

        for (const row of recentStudents) {
            pushActivity({
                id: `student-reg-${row.id}`,
                type: "student_registered",
                title: "New Student Registered",
                description: `${row.name || `Student #${row.id}`} registered successfully`,
                meta: row.registration_number || `#${row.id}`,
                timestamp: row.timestamp
            });
        }

        try {
            const [hcEvents] = await db.query(`
                SELECT
                    l.id,
                    l.title,
                    l.description,
                    l.status_badge,
                    l.created_at AS timestamp,
                    r.cancellation_code,
                    s.name AS student_name
                FROM hostel_cancellation_activity_logs l
                INNER JOIN hostel_cancellation_requests r ON r.id = l.cancellation_id
                LEFT JOIN students s ON s.id = r.student_id
                ORDER BY l.id DESC
                LIMIT 15
            `);
            for (const row of hcEvents) {
                pushActivity({
                    id: `hc-event-${row.id}`,
                    type: "hostel_cancellation",
                    title: row.title || "Hostel Cancellation Event",
                    description: `${row.student_name || "Student"} (${row.cancellation_code}) · ${row.description || ""}`,
                    meta: row.status_badge || row.cancellation_code,
                    timestamp: row.timestamp
                });
            }
        } catch (hcErr) {
            if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
                throw hcErr;
            }
        }

        try {
            const [salaryPayments] = await db.query(`
                SELECT
                    s.id,
                    s.person_id,
                    s.person_type,
                    s.salary_month,
                    s.salary_year,
                    s.monthly_salary,
                    s.late_compensation,
                    s.total_payable,
                    s.receipt_number,
                    s.transaction_reference,
                    COALESCE(s.paid_at, s.payment_date) AS timestamp,
                    CASE
                        WHEN s.person_type = 'staff' THEN st.name
                        WHEN s.person_type = 'rector' THEN r.name
                    END AS person_name,
                    CASE
                        WHEN s.person_type = 'staff' THEN st.staff_id
                        WHEN s.person_type = 'rector' THEN r.rector_id
                    END AS person_code
                FROM salary s
                LEFT JOIN staff st ON s.person_type = 'staff' AND s.person_id = st.id
                LEFT JOIN rectors r ON s.person_type = 'rector' AND s.person_id = r.id
                WHERE s.payment_status = 'paid'
                ORDER BY COALESCE(s.paid_at, s.payment_date) DESC, s.id DESC
                LIMIT 15
            `);
            for (const row of salaryPayments) {
                const monthLabel = new Date(
                    Number(row.salary_year),
                    Number(row.salary_month) - 1,
                    1
                ).toLocaleString("en-IN", { month: "long" });
                const lateComp = Number(row.late_compensation || 0);
                const totalPaid =
                    row.total_payable !== null && row.total_payable !== undefined
                        ? Number(row.total_payable)
                        : Number(row.monthly_salary || 0) + lateComp;
                const amt = totalPaid.toLocaleString("en-IN");
                const compNote =
                    lateComp > 0
                        ? ` (incl. ₹${lateComp.toLocaleString("en-IN")} late compensation)`
                        : "";
                const name = row.person_name || `Employee #${row.person_id}`;
                const code = row.person_code ? ` (${row.person_code})` : "";
                const receipt =
                    row.receipt_number ||
                    `SAL-RCP-${row.salary_year}-${String(row.id).padStart(5, "0")}`;
                pushActivity({
                    id: `salary-pay-${row.id}`,
                    type: "salary_payment",
                    title: "Salary Payment Completed",
                    description: `${monthLabel} ${row.salary_year} salary of ₹${amt}${compNote} processed for ${name}${code}.`,
                    meta: receipt,
                    timestamp: row.timestamp
                });
            }
        } catch (salErr) {
            if (salErr.code !== "ER_NO_SUCH_TABLE" && salErr.code !== "ER_BAD_FIELD_ERROR") {
                throw salErr;
            }
        }

        activities.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

        return res.status(200).json({
            success: true,
            data: {
                statistics: {
                    totalStudents,
                    newStudentsThisMonth,
                    totalRooms,
                    occupiedRooms,
                    vacantRooms,
                    maintenanceRooms,
                    totalBeds,
                    allocatedBeds,
                    collectedFees,
                    pendingFees,
                    pendingInvoices,
                    monthlyCollectionGrowth,
                    isTestModePayments: true
                },
                hostelOverview: {
                    totalRooms,
                    occupiedRooms,
                    vacantRooms,
                    maintenanceRooms,
                    occupancyPercentage,
                    vacancyPercentage,
                    maintenancePercentage
                },
                recentActivities: activities.slice(0, 25),
                lastUpdated: new Date().toISOString()
            }
        });
    } catch (error) {
        console.error("Admin Dashboard Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load admin dashboard statistics.",
            error: error.message
        });
    }
};

module.exports = { getAdminProfile, updateAdminProfile, changeAdminPassword, getAdminDashboard };
