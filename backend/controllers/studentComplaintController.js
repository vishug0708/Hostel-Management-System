const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const db = require("../config/database");

const JWT_SECRET = process.env.JWT_SECRET || "hostel_management_secret";

const CATEGORY_ROLE_SYNONYMS = {
    Electrical: ["electrical", "electrician"],
    Plumbing: ["plumbing", "plumber"],
    Carpenter: ["carpenter"],
    Cleaning: ["cleaning", "housekeeping"],
    IT: ["it", "it support"],
    Maintenance: ["maintenance"]
};

const VALID_CATEGORIES = Object.keys(CATEGORY_ROLE_SYNONYMS);

const normalizeUploadPath = (photo, defaultFolder) => {
    if (!photo) return null;
    const value = String(photo).trim();
    if (!value) return null;
    if (value.startsWith("data:") || value.startsWith("blob:") || value.startsWith("http://") || value.startsWith("https://")) {
        return value;
    }
    const clean = value.replace(/^\/+/, "");
    if (clean.startsWith("uploads/")) return clean;
    if (clean.startsWith(`${defaultFolder}/`)) return `uploads/${clean}`;
    return `uploads/${defaultFolder}/${clean}`;
};

const maskEmail = (email) => {
    if (!email) return null;
    const raw = String(email).trim();
    const atIndex = raw.indexOf("@");
    if (atIndex <= 0) return "***";
    const local = raw.slice(0, atIndex);
    const domain = raw.slice(atIndex + 1);
    const visible = local.length <= 2 ? 1 : 2;
    return `${local.slice(0, visible)}***@${domain}`;
};

const maskMobile = (mobile) => {
    if (!mobile) return null;
    const digits = String(mobile).trim();
    if (digits.length < 4) return "****";
    return `${digits.slice(0, 2)}${"*".repeat(Math.max(2, digits.length - 4))}${digits.slice(-2)}`;
};

const verifyStudent = (req, res) => {
    if (!req.user) {
        res.status(401).json({ success: false, message: "Authentication token is required." });
        return null;
    }
    const role = String(req.user.role || "").toLowerCase();
    const studentId = Number(req.user.student_id || req.user.id || 0);
    if (role !== "student" || !Number.isInteger(studentId) || studentId <= 0) {
        res.status(403).json({ success: false, message: "Student authorization required." });
        return null;
    }
    return { ...req.user, studentId };
};

const cleanupUploadedFile = (file) => {
    if (!file || !file.path) return;
    try {
        if (fs.existsSync(file.path)) {
            fs.unlinkSync(file.path);
        }
    } catch {
        // Ignore cleanup failures
    }
};

const isClosedAndVerified = (row) => {
    return (
        row.status === "Closed" &&
        String(row.otp_verified || "").toLowerCase() === "yes" &&
        Boolean(row.closed_at)
    );
};

const computeIsOverdue = (row) => {
    if (!row.expected_resolution_at || row.status === "Closed") return false;
    const expectedMs = new Date(row.expected_resolution_at).getTime();
    if (Number.isNaN(expectedMs)) return false;
    return expectedMs < Date.now();
};

const BASE_STUDENT_COMPLAINT_SELECT = `
    SELECT
        c.id,
        c.complaint_code,
        c.student_id,
        c.backup_student_id,
        c.category,
        c.subject,
        c.description,
        c.attachment,
        c.assigned_staff_id,
        COALESCE(NULLIF(TRIM(c.assigned_staff_name), ''), st.name) AS assigned_staff_name,
        COALESCE(NULLIF(TRIM(c.assigned_staff_mobile), ''), st.mobile) AS assigned_staff_mobile,
        COALESCE(NULLIF(TRIM(c.assigned_staff_photo), ''), st.photo) AS assigned_staff_photo,
        st.staff_id AS assigned_staff_code,
        st.role AS assigned_staff_role,
        c.assigned_at,
        c.expected_resolution_at,
        c.status,
        c.resolution_note,
        c.resolution_marked_at,
        c.otp_recipient_type,
        c.otp_email,
        c.otp_verified,
        c.otp_verified_at,
        c.closed_at,
        c.rating,
        c.rating_feedback,
        c.rated_at,
        c.created_at,
        c.updated_at,
        s.name AS student_name,
        s.photo AS student_photo,
        s.mobile AS student_mobile,
        s.email AS student_email,
        r.room_no,
        r.block,
        r.hostel,
        bs.name AS backup_student_name,
        bs.photo AS backup_student_photo,
        bs.mobile AS backup_student_mobile,
        bs.email AS backup_student_email,
        bsr.room_no AS backup_student_room_no,
        bsr.block AS backup_student_block
    FROM complaints c
    LEFT JOIN students s
        ON s.id = c.student_id
    LEFT JOIN room_allocation ra
        ON ra.id = (
            SELECT MAX(ra2.id)
            FROM room_allocation ra2
            WHERE ra2.student_id = c.student_id
              AND ra2.status = 'Allocated'
        )
    LEFT JOIN rooms r
        ON r.id = ra.room_id
    LEFT JOIN students bs
        ON bs.id = c.backup_student_id
    LEFT JOIN room_allocation bsra
        ON bsra.id = (
            SELECT MAX(bsra2.id)
            FROM room_allocation bsra2
            WHERE bsra2.student_id = c.backup_student_id
              AND bsra2.status = 'Allocated'
        )
    LEFT JOIN rooms bsr
        ON bsr.id = bsra.room_id
    LEFT JOIN staff st
        ON st.id = c.assigned_staff_id
`;

const formatStudentComplaint = (row) => {
    const overdue = computeIsOverdue(row);
    const closedVerified = isClosedAndVerified(row);
    const canRate = closedVerified && (row.rating === null || row.rating === undefined);

    return {
        id: row.id,
        complaint_code: row.complaint_code,
        category: row.category,
        subject: row.subject,
        description: row.description,
        attachment: row.attachment || null,
        status: row.status,
        created_at: row.created_at,
        updated_at: row.updated_at,

        // Authenticated original student
        student_id: row.student_id,
        student_name: row.student_name || null,
        student_photo: normalizeUploadPath(row.student_photo, "students"),
        student_mobile: row.student_mobile || null,
        student_email: row.student_email || null,
        room_no: row.room_no || null,
        block: row.block || null,
        hostel: row.hostel || null,

        // Backup student (masked contact details; never expose sensitive info)
        backup_student_id: row.backup_student_id,
        backup_student_name: row.backup_student_name || null,
        backup_student_photo: normalizeUploadPath(row.backup_student_photo, "students"),
        backup_student_mobile_masked: maskMobile(row.backup_student_mobile),
        backup_student_email_masked: maskEmail(row.backup_student_email),
        backup_student_room_no: row.backup_student_room_no || null,
        backup_student_block: row.backup_student_block || null,

        // Assigned staff (no salary, email, or password exposed)
        assigned_staff_id: row.assigned_staff_id || null,
        assigned_staff_code: row.assigned_staff_code || null,
        assigned_staff_name: row.assigned_staff_name || null,
        assigned_staff_role: row.assigned_staff_role || null,
        assigned_staff_mobile: row.assigned_staff_mobile || null,
        assigned_staff_photo: normalizeUploadPath(row.assigned_staff_photo, "staff"),
        assigned_at: row.assigned_at || null,
        expected_resolution_at: row.expected_resolution_at || null,

        // Resolution & OTP progress (only masked OTP recipient email, never raw OTP or hash)
        resolution_note: row.resolution_note || null,
        resolution_marked_at: row.resolution_marked_at || null,
        otp_recipient_type: row.otp_recipient_type || null,
        otp_email_masked: maskEmail(row.otp_email),
        otp_verified: row.otp_verified || "No",
        otp_verified_at: row.otp_verified_at || null,
        closed_at: row.closed_at || null,

        // Rating
        rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
        rating_feedback: row.rating_feedback || null,
        rated_at: row.rated_at || null,

        // Derived UI flags
        is_overdue: overdue,
        is_closed_verified: closedVerified,
        can_rate: canRate
    };
};

const computeSummary = (complaints) => {
    const summary = {
        total: complaints.length,
        submitted: 0,
        assigned: 0,
        in_progress: 0,
        awaiting_otp: 0,
        closed: 0
    };

    for (const c of complaints) {
        switch (c.status) {
            case "Submitted":
                summary.submitted += 1;
                break;
            case "Assigned":
                summary.assigned += 1;
                break;
            case "In Progress":
                summary.in_progress += 1;
                break;
            case "Resolution Pending":
            case "OTP Verification":
                summary.awaiting_otp += 1;
                break;
            case "Closed":
                if (c.is_closed_verified) {
                    summary.closed += 1;
                }
                break;
            default:
                break;
        }
    }

    return summary;
};

const getStudentComplaintProfile = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    try {
        const [rows] = await db.query(
            `SELECT
                s.id,
                s.name,
                s.email,
                s.mobile,
                s.photo,
                s.hostel,
                r.room_no,
                r.block,
                ra.bed_no
             FROM students s
             LEFT JOIN room_allocation ra
                ON ra.id = (
                    SELECT MAX(ra2.id)
                    FROM room_allocation ra2
                    WHERE ra2.student_id = s.id
                      AND ra2.status = 'Allocated'
                )
             LEFT JOIN rooms r ON r.id = ra.room_id
             WHERE s.id = ?
             LIMIT 1`,
            [auth.studentId]
        );

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Student profile not found." });
        }

        const st = rows[0];
        return res.status(200).json({
            success: true,
            student: {
                id: st.id,
                student_id: st.id,
                name: st.name,
                email: st.email,
                mobile: st.mobile,
                photo: normalizeUploadPath(st.photo, "students"),
                hostel: st.hostel || null,
                room_no: st.room_no || null,
                block: st.block || null,
                bed_no: st.bed_no || null
            }
        });
    } catch (error) {
        console.error("Get Student Complaint Profile Error:", error);
        return res.status(500).json({ success: false, message: "Failed to load student profile." });
    }
};

const getBackupStudents = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    if (req.params.studentId && Number(req.params.studentId) !== auth.studentId) {
        return res.status(403).json({
            success: false,
            message: "You can only load eligible backup students for your own account."
        });
    }

    try {
        const [rows] = await db.query(
            `SELECT
                s.id,
                s.name,
                s.email,
                s.mobile,
                s.photo,
                s.hostel,
                r.room_no,
                r.block
             FROM students s
             LEFT JOIN students orig
                ON orig.id = ?
             LEFT JOIN room_allocation ra
                ON ra.id = (
                    SELECT MAX(ra2.id)
                    FROM room_allocation ra2
                    WHERE ra2.student_id = s.id
                      AND ra2.status = 'Allocated'
                )
             LEFT JOIN rooms r
                ON r.id = ra.room_id
             WHERE s.id <> ?
               AND s.email IS NOT NULL
               AND TRIM(s.email) <> ''
               AND (orig.email IS NULL OR TRIM(orig.email) = '' OR LOWER(TRIM(s.email)) <> LOWER(TRIM(orig.email)))
             ORDER BY s.name ASC`,
            [auth.studentId, auth.studentId]
        );

        const students = rows.map((row) => ({
            id: row.id,
            student_id: row.id,
            name: row.name,
            email_masked: maskEmail(row.email),
            mobile_masked: maskMobile(row.mobile),
            photo: normalizeUploadPath(row.photo, "students"),
            hostel: row.hostel || null,
            room_no: row.room_no || null,
            block: row.block || null
        }));

        return res.status(200).json({ success: true, students });
    } catch (error) {
        console.error("Get Backup Students Error:", error);
        return res.status(500).json({ success: false, message: "Failed to load backup students." });
    }
};

const getAvailableStaff = async (category, executor = db, { lockForUpdate = false } = {}) => {
    const roleCandidates = CATEGORY_ROLE_SYNONYMS[category];
    if (!roleCandidates || !roleCandidates.length) {
        return null;
    }

    const placeholders = roleCandidates.map(() => "?").join(", ");

    // Inside a transaction, lock eligible staff rows FIRST so simultaneous submissions serialize cleanly
    if (lockForUpdate) {
        const [staffRows] = await executor.query(
            `SELECT st.id, st.staff_id, st.name, st.mobile, st.photo, st.role
             FROM staff st
             WHERE LOWER(TRIM(st.role)) IN (${placeholders})
               AND LOWER(TRIM(st.status)) = 'active'
             ORDER BY st.id ASC
             FOR UPDATE`,
            roleCandidates
        );

        if (!staffRows.length) {
            return null;
        }

        const staffIds = staffRows.map((s) => Number(s.id));
        const idPlaceholders = staffIds.map(() => "?").join(", ");
        const [countRows] = await executor.query(
            `SELECT assigned_staff_id, COUNT(*) AS active_complaints
             FROM complaints
             WHERE assigned_staff_id IN (${idPlaceholders})
               AND status <> 'Closed'
             GROUP BY assigned_staff_id`,
            staffIds
        );

        const countMap = new Map(
            countRows.map((r) => [Number(r.assigned_staff_id), Number(r.active_complaints || 0)])
        );

        const ranked = staffRows
            .map((st) => ({
                ...st,
                active_complaints: countMap.get(Number(st.id)) || 0
            }))
            .sort((a, b) => a.active_complaints - b.active_complaints || Number(a.id) - Number(b.id));

        return ranked[0] || null;
    }

    const [rows] = await executor.query(
        `SELECT
            st.id,
            st.staff_id,
            st.name,
            st.mobile,
            st.photo,
            st.role,
            COUNT(
                CASE
                    WHEN c.status <> 'Closed' THEN 1
                END
            ) AS active_complaints
         FROM staff st
         LEFT JOIN complaints c
            ON c.assigned_staff_id = st.id
         WHERE LOWER(TRIM(st.role)) IN (${placeholders})
           AND LOWER(TRIM(st.status)) = 'active'
         GROUP BY st.id, st.staff_id, st.name, st.mobile, st.photo, st.role
         ORDER BY active_complaints ASC, st.id ASC
         LIMIT 1`,
        roleCandidates
    );

    return rows[0] || null;
};

const generateComplaintCode = () => {
    const random = crypto.randomBytes(3).toString("hex").toUpperCase();
    return `CMP-${Date.now().toString().slice(-8)}-${random}`;
};

const createComplaint = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) {
        cleanupUploadedFile(req.file);
        return;
    }

    const studentId = auth.studentId;
    const backupStudentId = Number(req.body.backup_student_id);
    const category = String(req.body.category || "").trim();
    const subject = String(req.body.subject || "").trim();
    const description = String(req.body.description || "").trim();

    if (!Number.isInteger(backupStudentId) || backupStudentId <= 0 || !category || !subject || !description) {
        cleanupUploadedFile(req.file);
        return res.status(400).json({
            success: false,
            message: "Backup student, category, subject and description are required."
        });
    }

    if (backupStudentId === studentId) {
        cleanupUploadedFile(req.file);
        return res.status(400).json({
            success: false,
            message: "You cannot select yourself as the backup student."
        });
    }

    if (!VALID_CATEGORIES.includes(category)) {
        cleanupUploadedFile(req.file);
        return res.status(400).json({
            success: false,
            message: "Invalid complaint category."
        });
    }

    if (subject.length > 200) {
        cleanupUploadedFile(req.file);
        return res.status(400).json({
            success: false,
            message: "Subject cannot exceed 200 characters."
        });
    }

    if (description.length < 5) {
        cleanupUploadedFile(req.file);
        return res.status(400).json({
            success: false,
            message: "Please provide a clear description (at least 5 characters)."
        });
    }

    let conn = null;
    const useTransaction = typeof db.getConnection === "function";

    try {
        const executor = useTransaction ? (conn = await db.getConnection()) : db;
        if (conn) {
            await conn.beginTransaction();
        }

        const [studentRows] = await executor.query(
            `SELECT id, name, email, mobile FROM students WHERE id = ? LIMIT 1`,
            [studentId]
        );
        if (!studentRows.length) {
            if (conn) await conn.rollback();
            cleanupUploadedFile(req.file);
            return res.status(404).json({ success: false, message: "Authenticated student account not found." });
        }

        const [backupRows] = await executor.query(
            `SELECT
                s.id, s.name, s.email, s.mobile, s.photo, r.room_no, r.block
             FROM students s
             LEFT JOIN room_allocation ra
                ON ra.id = (
                    SELECT MAX(ra2.id) FROM room_allocation ra2
                    WHERE ra2.student_id = s.id AND ra2.status = 'Allocated'
                )
             LEFT JOIN rooms r ON r.id = ra.room_id
             WHERE s.id = ?
             LIMIT 1`,
            [backupStudentId]
        );

        if (!backupRows.length) {
            if (conn) await conn.rollback();
            cleanupUploadedFile(req.file);
            return res.status(404).json({ success: false, message: "Selected backup student not found." });
        }

        const backup = backupRows[0];
        if (!backup.email || !String(backup.email).trim()) {
            if (conn) await conn.rollback();
            cleanupUploadedFile(req.file);
            return res.status(400).json({
                success: false,
                message: "Selected backup student does not have a usable email address for OTP verification."
            });
        }

        const origEmailNorm = String(studentRows[0].email || "").trim().toLowerCase();
        const backupEmailNorm = String(backup.email || "").trim().toLowerCase();
        if (origEmailNorm && backupEmailNorm === origEmailNorm) {
            if (conn) await conn.rollback();
            cleanupUploadedFile(req.file);
            return res.status(400).json({
                success: false,
                message: "Backup student cannot share the same registered email address as the original student."
            });
        }

        // Duplicate submission prevention (same student + category + subject within 30 seconds)
        const [recentDup] = await executor.query(
            `SELECT id, complaint_code
             FROM complaints
             WHERE student_id = ?
               AND category = ?
               AND LOWER(TRIM(subject)) = LOWER(?)
               AND created_at >= DATE_SUB(NOW(), INTERVAL 30 SECOND)
             LIMIT 1`,
            [studentId, category, subject]
        );
        if (recentDup.length) {
            if (conn) await conn.rollback();
            cleanupUploadedFile(req.file);
            return res.status(409).json({
                success: false,
                message: "Duplicate complaint submission detected. Please wait before submitting again."
            });
        }

        const assignedStaff = await getAvailableStaff(category, executor, {
            lockForUpdate: Boolean(conn)
        });
        const attachment = req.file ? `uploads/complaints/${req.file.filename}` : null;

        const isAssigned = Boolean(assignedStaff);
        const statusValue = isAssigned ? "Assigned" : "Submitted";
        const staffPhotoPath = assignedStaff ? normalizeUploadPath(assignedStaff.photo, "staff") : null;

        let insertResult = null;
        let complaintCode = "";
        for (let attempt = 0; attempt < 5; attempt++) {
            complaintCode = generateComplaintCode();
            try {
                const [resInsert] = await executor.query(
                    `INSERT INTO complaints (
                        complaint_code,
                        student_id,
                        backup_student_id,
                        category,
                        subject,
                        description,
                        attachment,
                        assigned_staff_id,
                        assigned_staff_name,
                        assigned_staff_mobile,
                        assigned_staff_photo,
                        assigned_at,
                        status
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${isAssigned ? "NOW()" : "NULL"}, ?)`,
                    [
                        complaintCode,
                        studentId,
                        backupStudentId,
                        category,
                        subject,
                        description,
                        attachment,
                        assignedStaff ? assignedStaff.id : null,
                        assignedStaff ? assignedStaff.name : null,
                        assignedStaff ? assignedStaff.mobile : null,
                        staffPhotoPath,
                        statusValue
                    ]
                );
                insertResult = resInsert;
                break;
            } catch (dupErr) {
                if (
                    dupErr &&
                    (dupErr.code === "ER_DUP_ENTRY" || dupErr.errno === 1062) &&
                    attempt < 4
                ) {
                    continue;
                }
                throw dupErr;
            }
        }

        if (conn) {
            await conn.commit();
        }

        return res.status(201).json({
            success: true,
            message: isAssigned
                ? "Complaint submitted successfully and assigned to eligible active staff."
                : "Complaint submitted and is awaiting staff assignment.",
            complaint: {
                id: insertResult.insertId,
                complaint_code: complaintCode,
                category,
                subject,
                status: statusValue,
                assigned_staff_id: assignedStaff ? assignedStaff.id : null,
                assigned_staff_code: assignedStaff ? assignedStaff.staff_id : null,
                assigned_staff_name: assignedStaff ? assignedStaff.name : null,
                assigned_staff_mobile: assignedStaff ? assignedStaff.mobile : null,
                assigned_staff_role: assignedStaff ? assignedStaff.role : null,
                assigned_staff_photo: staffPhotoPath,
                backup_student_id: backup.id,
                backup_student_name: backup.name,
                backup_student_email_masked: maskEmail(backup.email),
                backup_student_mobile_masked: maskMobile(backup.mobile),
                backup_student_room_no: backup.room_no || null,
                backup_student_block: backup.block || null
            }
        });
    } catch (error) {
        if (conn) {
            try {
                await conn.rollback();
            } catch {
                // Ignore rollback cleanup failure
            }
        }
        cleanupUploadedFile(req.file);
        console.error("Create Student Complaint Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to submit complaint."
        });
    } finally {
        if (conn) {
            try {
                conn.release();
            } catch {
                // Ignore connection release error
            }
        }
    }
};

const getStudentComplaints = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    try {
        const [rows] = await db.query(
            `${BASE_STUDENT_COMPLAINT_SELECT}
             WHERE c.student_id = ?
             ORDER BY c.created_at DESC, c.id DESC`,
            [auth.studentId]
        );

        const complaints = rows.map(formatStudentComplaint);
        const summary = computeSummary(complaints);

        return res.status(200).json({
            success: true,
            complaints,
            count: complaints.length,
            summary
        });
    } catch (error) {
        console.error("Get Student Complaints Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch complaints." });
    }
};

const getStudentSummary = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    try {
        const [rows] = await db.query(
            `SELECT status, expected_resolution_at, otp_verified, closed_at
             FROM complaints
             WHERE student_id = ?`,
            [auth.studentId]
        );

        const formatted = rows.map((row) => ({
            status: row.status,
            is_closed_verified: isClosedAndVerified(row)
        }));

        return res.status(200).json({
            success: true,
            summary: computeSummary(formatted)
        });
    } catch (error) {
        console.error("Get Student Summary Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch complaint summary." });
    }
};

const getStudentComplaintHistory = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    try {
        const [rows] = await db.query(
            `${BASE_STUDENT_COMPLAINT_SELECT}
             WHERE c.student_id = ?
               AND c.status = 'Closed'
               AND c.otp_verified = 'Yes'
               AND c.closed_at IS NOT NULL
             ORDER BY c.closed_at DESC, c.created_at DESC, c.id DESC`,
            [auth.studentId]
        );

        const complaints = rows.map(formatStudentComplaint);

        return res.status(200).json({
            success: true,
            complaints,
            count: complaints.length
        });
    } catch (error) {
        console.error("Get Student Complaint History Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch complaint history." });
    }
};

const getStudentComplaintDetails = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    if (req.params.studentId && Number(req.params.studentId) !== auth.studentId) {
        return res.status(403).json({
            success: false,
            message: "You can only view your own complaints."
        });
    }

    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({ success: false, message: "Valid complaint ID is required." });
    }

    try {
        const [rows] = await db.query(
            `${BASE_STUDENT_COMPLAINT_SELECT}
             WHERE c.id = ?
             LIMIT 1`,
            [complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Complaint not found." });
        }

        if (Number(rows[0].student_id) !== auth.studentId) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to view another student's complaint."
            });
        }

        return res.status(200).json({
            success: true,
            complaint: formatStudentComplaint(rows[0])
        });
    } catch (error) {
        console.error("Get Student Complaint Details Error:", error);
        return res.status(500).json({ success: false, message: "Failed to fetch complaint details." });
    }
};

const submitAuthenticatedRating = async (req, res) => {
    const auth = verifyStudent(req, res);
    if (!auth) return;

    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({ success: false, message: "Valid complaint ID is required." });
    }

    const rating = Number(req.body.rating);
    const ratingFeedback = String(req.body.rating_feedback || "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return res.status(400).json({ success: false, message: "Rating must be an integer from 1 to 5." });
    }

    if (ratingFeedback.length > 1000) {
        return res.status(400).json({ success: false, message: "Feedback cannot exceed 1000 characters." });
    }

    try {
        const [rows] = await db.query(
            `SELECT id, student_id, status, otp_verified, closed_at, rating
             FROM complaints
             WHERE id = ?
             LIMIT 1`,
            [complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Complaint not found." });
        }

        const complaint = rows[0];
        if (Number(complaint.student_id) !== auth.studentId) {
            return res.status(403).json({
                success: false,
                message: "Only the original complaint-raising student can submit a rating."
            });
        }

        if (!isClosedAndVerified(complaint)) {
            return res.status(409).json({
                success: false,
                message: "Rating is only allowed after OTP verification and complaint closure."
            });
        }

        if (complaint.rating !== null && complaint.rating !== undefined) {
            return res.status(409).json({
                success: false,
                message: "This complaint has already been rated."
            });
        }

        // Atomic conditional update prevents duplicate ratings under race conditions
        const [updateResult] = await db.query(
            `UPDATE complaints
             SET rating = ?, rating_feedback = ?, rated_at = NOW()
             WHERE id = ?
               AND student_id = ?
               AND status = 'Closed'
               AND otp_verified = 'Yes'
               AND closed_at IS NOT NULL
               AND rating IS NULL`,
            [rating, ratingFeedback || null, complaintId, auth.studentId]
        );

        if (!updateResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Rating could not be saved because the complaint was already rated or not closed."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Thank you! Your complaint rating and feedback have been submitted.",
            rating,
            rating_feedback: ratingFeedback || null
        });
    } catch (error) {
        console.error("Submit Authenticated Rating Error:", error);
        return res.status(500).json({ success: false, message: "Failed to submit complaint rating." });
    }
};

const verifyRatingToken = (token) => {
    const [payload, signature] = String(token || "").split(".");
    if (!payload || !signature) return null;

    const expected = crypto
        .createHmac("sha256", JWT_SECRET)
        .update(payload)
        .digest("base64url");

    if (
        signature.length !== expected.length ||
        !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
    ) {
        return null;
    }

    try {
        const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
        if (!data?.complaintId || !data?.email || Date.now() > Number(data.exp)) {
            return null;
        }
        return data;
    } catch {
        return null;
    }
};

const getComplaintRating = async (req, res) => {
    try {
        const data = verifyRatingToken(req.params.token);
        if (!data) {
            return res.status(400).json({ success: false, message: "Invalid or expired rating link." });
        }

        const [rows] = await db.query(
            `SELECT
                c.id,
                c.complaint_code,
                c.subject,
                c.category,
                c.status,
                c.otp_verified,
                c.closed_at,
                c.resolution_marked_at,
                c.assigned_staff_name,
                c.assigned_staff_photo,
                st.role AS assigned_staff_role,
                c.rating,
                c.rating_feedback,
                c.rated_at,
                s.email AS student_email
             FROM complaints c
             LEFT JOIN students s ON s.id = c.student_id
             LEFT JOIN staff st ON st.id = c.assigned_staff_id
             WHERE c.id = ?
             LIMIT 1`,
            [data.complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Complaint not found." });
        }

        const complaint = rows[0];

        // Strictly verify original student ownership (backup student cannot rate)
        if (!complaint.student_email || String(complaint.student_email).toLowerCase() !== String(data.email).toLowerCase()) {
            return res.status(403).json({
                success: false,
                message: "Only the original complaint-raising student can access rating."
            });
        }

        if (!isClosedAndVerified(complaint)) {
            return res.status(403).json({
                success: false,
                message: "Complaint must be OTP verified and closed before rating."
            });
        }

        return res.status(200).json({
            success: true,
            complaint: {
                id: complaint.id,
                complaint_code: complaint.complaint_code,
                subject: complaint.subject,
                category: complaint.category,
                assigned_staff_name: complaint.assigned_staff_name || null,
                assigned_staff_role: complaint.assigned_staff_role || null,
                assigned_staff_photo: normalizeUploadPath(complaint.assigned_staff_photo, "staff"),
                resolution_marked_at: complaint.resolution_marked_at || complaint.closed_at || null,
                closed_at: complaint.closed_at || null,
                rating: complaint.rating !== null && complaint.rating !== undefined ? Number(complaint.rating) : null,
                rating_feedback: complaint.rating_feedback || null,
                rated_at: complaint.rated_at || null
            }
        });
    } catch (error) {
        console.error("Get Complaint Rating Error:", error);
        return res.status(500).json({ success: false, message: "Failed to load rating page." });
    }
};

const submitComplaintRating = async (req, res) => {
    try {
        const data = verifyRatingToken(req.params.token);
        if (!data) {
            return res.status(400).json({ success: false, message: "Invalid or expired rating link." });
        }

        const rating = Number(req.body.rating);
        const ratingFeedback = String(req.body.rating_feedback || "").trim();

        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ success: false, message: "Rating must be an integer between 1 and 5." });
        }

        const [rows] = await db.query(
            `SELECT
                c.id,
                c.student_id,
                c.status,
                c.otp_verified,
                c.closed_at,
                c.rating,
                s.email AS student_email
             FROM complaints c
             LEFT JOIN students s ON s.id = c.student_id
             WHERE c.id = ?
             LIMIT 1`,
            [data.complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({ success: false, message: "Complaint not found." });
        }

        const complaint = rows[0];

        if (!complaint.student_email || String(complaint.student_email).toLowerCase() !== String(data.email).toLowerCase()) {
            return res.status(403).json({
                success: false,
                message: "Only the original complaint-raising student can submit a rating."
            });
        }

        if (!isClosedAndVerified(complaint)) {
            return res.status(409).json({
                success: false,
                message: "Complaint must be OTP verified and closed before submitting a rating."
            });
        }

        if (complaint.rating !== null && complaint.rating !== undefined) {
            return res.status(409).json({
                success: false,
                message: "This complaint has already been rated."
            });
        }

        const [updateResult] = await db.query(
            `UPDATE complaints
             SET rating = ?, rating_feedback = ?, rated_at = NOW()
             WHERE id = ?
               AND student_id = ?
               AND status = 'Closed'
               AND otp_verified = 'Yes'
               AND closed_at IS NOT NULL
               AND rating IS NULL`,
            [rating, ratingFeedback || null, data.complaintId, complaint.student_id]
        );

        if (!updateResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "This complaint has already been rated."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Thank you. Your complaint rating has been submitted."
        });
    } catch (error) {
        console.error("Submit Complaint Rating Error:", error);
        return res.status(500).json({ success: false, message: "Failed to submit rating." });
    }
};

module.exports = {
    getStudentComplaintProfile,
    getBackupStudents,
    getStudentSummary,
    getStudentComplaints,
    getStudentComplaintHistory,
    getStudentComplaintDetails,
    createComplaint,
    submitAuthenticatedRating,
    getComplaintRating,
    submitComplaintRating
};
