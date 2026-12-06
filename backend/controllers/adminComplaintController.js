const db = require("../config/database");

const BASE_COMPLAINT_SELECT = `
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
        c.assigned_by_type,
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
        s.email AS student_email,
        s.mobile AS student_mobile,
        s.photo AS student_photo,
        r.room_no AS student_room_no,
        r.block AS student_block,
        r.hostel AS student_hostel,
        bs.name AS backup_student_name,
        bs.email AS backup_student_email,
        bs.mobile AS backup_student_mobile,
        bs.photo AS backup_student_photo,
        bsr.room_no AS backup_student_room_no,
        bsr.block AS backup_student_block,
        st.staff_id AS staff_code,
        st.name AS staff_name,
        st.role AS staff_role,
        st.mobile AS staff_mobile,
        st.photo AS staff_photo
    FROM complaints c
    LEFT JOIN students s
        ON s.id = c.student_id
    LEFT JOIN room_allocation ra
        ON ra.id = (
            SELECT MAX(ra_latest.id)
            FROM room_allocation ra_latest
            WHERE ra_latest.student_id = c.student_id
              AND ra_latest.status = 'Allocated'
        )
    LEFT JOIN rooms r
        ON r.id = ra.room_id
    LEFT JOIN students bs
        ON bs.id = c.backup_student_id
    LEFT JOIN room_allocation bsra
        ON bsra.id = (
            SELECT MAX(bsra_latest.id)
            FROM room_allocation bsra_latest
            WHERE bsra_latest.student_id = c.backup_student_id
              AND bsra_latest.status = 'Allocated'
        )
    LEFT JOIN rooms bsr
        ON bsr.id = bsra.room_id
    LEFT JOIN staff st
        ON st.id = c.assigned_staff_id
`;

const ensureAdmin = (req, res) => {
    if (!req.user) {
        res.status(401).json({
            success: false,
            message: "Access denied. Please login first."
        });
        return false;
    }

    if (String(req.user.role || "").toLowerCase() !== "admin") {
        res.status(403).json({
            success: false,
            message: "Access denied. Admin authorization required."
        });
        return false;
    }

    return true;
};

const maskEmail = (email) => {
    if (!email) return null;
    const raw = String(email).trim();
    const atIndex = raw.indexOf("@");
    if (atIndex <= 0) return "***";

    const local = raw.slice(0, atIndex);
    const domain = raw.slice(atIndex + 1);
    const visibleCount = local.length <= 2 ? 1 : 2;
    return `${local.slice(0, visibleCount)}***@${domain}`;
};

const isClosedAndVerified = (row) => {
    return (
        row.status === "Closed" &&
        String(row.otp_verified || "").toLowerCase() === "yes" &&
        Boolean(row.closed_at)
    );
};

const computeIsOverdue = (row) => {
    if (!row.expected_resolution_at || row.status === "Closed") {
        return false;
    }
    const expectedMs = new Date(row.expected_resolution_at).getTime();
    if (Number.isNaN(expectedMs)) {
        return false;
    }
    return expectedMs < Date.now();
};

const formatComplaintRow = (row) => {
    const overdue = computeIsOverdue(row);
    const closedVerified = isClosedAndVerified(row);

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

        // Original student (current active allocation room labeled via room_no/block)
        student_id: row.student_id,
        student_name: row.student_name || null,
        student_photo: row.student_photo || null,
        student_mobile: row.student_mobile || null,
        student_email: row.student_email || null,
        room_no: row.student_room_no || null,
        block: row.student_block || null,
        hostel: row.student_hostel || null,

        // Backup student
        backup_student_id: row.backup_student_id,
        backup_student_name: row.backup_student_name || null,
        backup_student_photo: row.backup_student_photo || null,
        backup_student_mobile: row.backup_student_mobile || null,
        backup_student_email: row.backup_student_email || null,
        backup_student_room_no: row.backup_student_room_no || null,
        backup_student_block: row.backup_student_block || null,

        // Assigned staff (snapshot + live staff lookup)
        assigned_staff_id: row.assigned_staff_id || null,
        staff_code: row.staff_code || null,
        assigned_staff_name: row.assigned_staff_name || null,
        staff_name: row.assigned_staff_name || null,
        staff_role: row.staff_role || null,
        assigned_staff_mobile: row.assigned_staff_mobile || null,
        staff_mobile: row.assigned_staff_mobile || null,
        assigned_staff_photo: row.assigned_staff_photo || null,
        staff_photo: row.assigned_staff_photo || null,
        assigned_by_type: row.assigned_by_type || null,
        assigned_at: row.assigned_at || null,
        expected_resolution_at: row.expected_resolution_at || null,

        // Resolution & OTP verification (never expose raw OTP or OTP hash)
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

        // Derived read-only flags
        is_overdue: overdue,
        is_closed_verified: closedVerified
    };
};

const computeSummaryCounts = (complaints) => {
    const summary = {
        total: complaints.length,
        submitted: 0,
        assigned: 0,
        in_progress: 0,
        resolution_pending: 0,
        awaiting_otp: 0,
        closed: 0,
        overdue: 0
    };

    for (const complaint of complaints) {
        if (complaint.is_overdue) {
            summary.overdue += 1;
        }

        switch (complaint.status) {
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
                summary.resolution_pending += 1;
                summary.awaiting_otp += 1;
                break;
            case "OTP Verification":
                summary.awaiting_otp += 1;
                break;
            case "Closed":
                if (complaint.is_closed_verified) {
                    summary.closed += 1;
                }
                break;
            default:
                break;
        }
    }

    return summary;
};

// =====================================================
// GET ALL COMPLAINTS (READ-ONLY)
// =====================================================
const getComplaints = async (req, res) => {
    if (!ensureAdmin(req, res)) return;

    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             ORDER BY c.created_at DESC, c.id DESC`
        );

        const complaints = rows.map(formatComplaintRow);
        const summary = computeSummaryCounts(complaints);

        return res.status(200).json({
            success: true,
            complaints,
            count: complaints.length,
            summary
        });
    } catch (error) {
        console.error("Get Admin Complaints SQL Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch complaints."
        });
    }
};

// =====================================================
// GET COMPLAINT HISTORY (OTP-VERIFIED CLOSED ONLY)
// =====================================================
const getComplaintHistory = async (req, res) => {
    if (!ensureAdmin(req, res)) return;

    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             WHERE c.status = 'Closed'
               AND c.otp_verified = 'Yes'
               AND c.closed_at IS NOT NULL
             ORDER BY c.closed_at DESC, c.created_at DESC, c.id DESC`
        );

        const complaints = rows.map(formatComplaintRow);

        return res.status(200).json({
            success: true,
            complaints,
            count: complaints.length
        });
    } catch (error) {
        console.error("Get Admin Complaint History SQL Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch complaint history."
        });
    }
};

// =====================================================
// GET SINGLE COMPLAINT DETAILS (READ-ONLY)
// =====================================================
const getComplaintById = async (req, res) => {
    if (!ensureAdmin(req, res)) return;

    const complaintId = Number(req.params.id);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Invalid complaint ID."
        });
    }

    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             WHERE c.id = ?
             LIMIT 1`,
            [complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Complaint not found."
            });
        }

        return res.status(200).json({
            success: true,
            complaint: formatComplaintRow(rows[0])
        });
    } catch (error) {
        console.error("Get Admin Complaint By ID SQL Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch complaint details."
        });
    }
};

module.exports = {
    getComplaints,
    getComplaintHistory,
    getComplaintById
};
