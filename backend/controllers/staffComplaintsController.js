const crypto = require("crypto");
const db = require("../config/database.js");
const emailService = require("../services/emailService.js");

const JWT_SECRET = process.env.JWT_SECRET || "hostel_management_secret";
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

const OTP_EXPIRY_SECONDS = 300; // 5 minutes
const OTP_COOLDOWN_SECONDS = 60; // 60 seconds resend cooldown
const OTP_MAX_ATTEMPTS = 5;
const OTP_SWITCH_WINDOW_MS = 15 * 60 * 1000;
const OTP_MAX_ACTIONS_PER_WINDOW = 6;
const STAFF_OTP_MAX_PER_WINDOW = 20;

// Single-instance rate limiters & concurrency guards (per complaint / staff)
const otpDispatchTracker = new Map();
const staffOtpTracker = new Map();
const otpInFlightComplaints = new Set();
const otpGenerationNonce = new Map();

const getSafeFrontendBaseUrl = () => {
    const raw = String(FRONTEND_URL || "").trim().replace(/\/+$/, "");
    try {
        const parsed = new URL(raw);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
            return parsed.origin + parsed.pathname.replace(/\/+$/, "");
        }
    } catch {
        // Fallback below
    }
    return "http://localhost:5173";
};

const VALID_RECIPIENT_TYPES = ["Student", "Backup Student"];
const ELIGIBLE_EXPECTED_DATE_STATES = ["Assigned", "In Progress"];

const normalizeUploadPath = (photo, defaultFolder) => {
    if (!photo) return null;
    const value = String(photo).trim();
    if (!value) return null;
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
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

const formatDisplayDateTime = (value) => {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const toMysqlUtcDatetime = (date) => {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())} ${pad(
        date.getUTCHours()
    )}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}`;
};

const parseExpectedDeadline = ({ expectedDate, date, time }) => {
    const rawCombined = String(expectedDate || "").trim();
    const rawDate = String(date || "").trim();
    const rawTime = String(time || "").trim();

    let candidate = "";
    if (rawDate && rawTime) {
        candidate = `${rawDate}T${rawTime}`;
    } else if (rawCombined) {
        candidate = rawCombined;
    } else {
        return { error: "Expected resolution date and time are required." };
    }

    // If naive YYYY-MM-DDTHH:mm or YYYY-MM-DD HH:mm without explicit Z/offset, interpret in IST (+05:30)
    const normalized = candidate.replace(" ", "T");
    const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(normalized);
    let isoCandidate = normalized;
    if (!hasOffset) {
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalized)) {
            isoCandidate = `${normalized}:00+05:30`;
        } else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(normalized)) {
            isoCandidate = `${normalized}+05:30`;
        }
    }

    const parsed = new Date(isoCandidate);
    if (Number.isNaN(parsed.getTime())) {
        return { error: "Invalid expected resolution date or time format." };
    }

    if (parsed.getTime() <= Date.now()) {
        return { error: "Expected resolution deadline must be set strictly in the future." };
    }

    return { dateObj: parsed, mysqlUtc: toMysqlUtcDatetime(parsed) };
};

const hashOtp = (complaintId, recipientEmail, otp) => {
    return crypto
        .createHmac("sha256", JWT_SECRET)
        .update(`${Number(complaintId)}:${String(recipientEmail || "").trim().toLowerCase()}:${String(otp).trim()}`)
        .digest("hex");
};

const safeHexEqual = (leftHex, rightHex) => {
    if (!leftHex || !rightHex) return false;
    const a = Buffer.from(String(leftHex), "utf8");
    const b = Buffer.from(String(rightHex), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
};

const createRatingToken = (complaintId, studentEmail) => {
    const payload = Buffer.from(
        JSON.stringify({
            complaintId: Number(complaintId),
            email: String(studentEmail).trim().toLowerCase(),
            exp: Date.now() + 30 * 24 * 60 * 60 * 1000
        }),
        "utf8"
    ).toString("base64url");

    const signature = crypto
        .createHmac("sha256", JWT_SECRET)
        .update(payload)
        .digest("base64url");

    return `${payload}.${signature}`;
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

const computeCooldownRemaining = (row) => {
    if (!row.has_active_otp) return 0;
    const secRemaining = Number(row.otp_seconds_remaining);
    if (!Number.isFinite(secRemaining) || secRemaining <= 0) return 0;
    const elapsed = OTP_EXPIRY_SECONDS - secRemaining;
    if (elapsed < 0) return OTP_COOLDOWN_SECONDS;
    if (elapsed < OTP_COOLDOWN_SECONDS) {
        return Math.max(1, Math.ceil(OTP_COOLDOWN_SECONDS - elapsed));
    }
    return 0;
};

const checkOtpBurstLimit = (complaintId) => {
    const now = Date.now();
    const key = Number(complaintId);
    const recent = (otpDispatchTracker.get(key) || []).filter((ts) => now - ts < OTP_SWITCH_WINDOW_MS);
    otpDispatchTracker.set(key, recent);
    if (recent.length >= OTP_MAX_ACTIONS_PER_WINDOW) {
        const oldest = recent[0];
        const retryAfter = Math.max(1, Math.ceil((OTP_SWITCH_WINDOW_MS - (now - oldest)) / 1000));
        return { limited: true, retryAfter };
    }
    return { limited: false, retryAfter: 0 };
};

const recordOtpDispatch = (complaintId, staffId = null) => {
    const now = Date.now();
    const key = Number(complaintId);
    const recent = (otpDispatchTracker.get(key) || []).filter((ts) => now - ts < OTP_SWITCH_WINDOW_MS);
    recent.push(now);
    otpDispatchTracker.set(key, recent);

    if (staffId) {
        const sKey = Number(staffId);
        const sRecent = (staffOtpTracker.get(sKey) || []).filter((ts) => now - ts < OTP_SWITCH_WINDOW_MS);
        sRecent.push(now);
        staffOtpTracker.set(sKey, sRecent);
    }
};

const checkStaffOtpLimit = (staffId) => {
    const now = Date.now();
    const key = Number(staffId);
    const recent = (staffOtpTracker.get(key) || []).filter((ts) => now - ts < OTP_SWITCH_WINDOW_MS);
    staffOtpTracker.set(key, recent);
    if (recent.length >= STAFF_OTP_MAX_PER_WINDOW) {
        const oldest = recent[0];
        const retryAfter = Math.max(1, Math.ceil((OTP_SWITCH_WINDOW_MS - (now - oldest)) / 1000));
        return { limited: true, retryAfter };
    }
    return { limited: false, retryAfter: 0 };
};

const hasDuplicateRecipientEmails = (row) => {
    const orig = String(row?.student_email || "").trim().toLowerCase();
    const backup = String(row?.backup_student_email || "").trim().toLowerCase();
    return Boolean(orig && backup && orig === backup);
};

const escapeHtml = (value) =>
    String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const requireStaff = async (req, res, next) => {
    if (!req.user) {
        return res.status(401).json({
            success: false,
            message: "Authentication token is required."
        });
    }

    const userType = String(req.user.userType || "").trim().toLowerCase();
    const tokenRole = String(req.user.role || "").trim().toLowerCase();

    if (
        userType !== "staff" ||
        ["admin", "rector", "student"].includes(tokenRole)
    ) {
        return res.status(403).json({
            success: false,
            message: "Access denied. Staff authorization required."
        });
    }

    const staffPk = Number(req.user.id || 0);
    if (!Number.isInteger(staffPk) || staffPk <= 0) {
        return res.status(401).json({
            success: false,
            message: "Invalid staff session token."
        });
    }

    try {
        const [rows] = await db.query(
            `SELECT id, staff_id, name, email, mobile, role, status, photo
             FROM staff
             WHERE id = ?
             LIMIT 1`,
            [staffPk]
        );

        if (!rows.length) {
            return res.status(401).json({
                success: false,
                message: "Staff account not found."
            });
        }

        const staffMember = rows[0];
        if (String(staffMember.status || "").trim().toLowerCase() !== "active") {
            return res.status(403).json({
                success: false,
                message: "Your staff account is inactive. Please contact the administrator."
            });
        }

        req.staff = {
            id: Number(staffMember.id),
            staff_id: staffMember.staff_id || null,
            name: staffMember.name,
            email: staffMember.email || null,
            mobile: staffMember.mobile || null,
            role: staffMember.role || "Maintenance",
            status: staffMember.status,
            photo: normalizeUploadPath(staffMember.photo, "staff")
        };

        return next();
    } catch (error) {
        console.error("Require Staff Verification Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to verify staff session."
        });
    }
};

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
        c.assigned_by_id,
        c.assigned_by_type,
        c.assigned_at,
        c.expected_resolution_at,
        c.status,
        c.resolution_note,
        c.resolution_marked_at,
        c.otp_recipient_type,
        c.otp_email,
        (c.otp_hash IS NOT NULL AND c.otp_expires_at IS NOT NULL) AS has_active_otp,
        c.otp_expires_at,
        TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), c.otp_expires_at) AS otp_seconds_remaining,
        c.otp_attempts,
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
        s.mobile AS student_phone,
        s.photo AS student_photo,
        r.room_no AS student_room,
        r.block AS student_block,
        r.hostel AS student_hostel,
        bs.name AS backup_student_name,
        bs.email AS backup_student_email,
        bs.mobile AS backup_student_mobile,
        bs.photo AS backup_student_photo,
        bsr.room_no AS backup_student_room,
        bsr.block AS backup_student_block,
        bsr.hostel AS backup_student_hostel,
        st.staff_id AS staff_code,
        st.role AS assigned_staff_role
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

const formatStaffComplaint = (row) => {
    const isClosedVerified = isClosedAndVerified(row);
    const isOverdue = computeIsOverdue(row);
    const hasActiveOtp = Boolean(row.has_active_otp);
    const rawSecRemaining = Number(row.otp_seconds_remaining);
    const otpSecondsRemaining =
        hasActiveOtp && Number.isFinite(rawSecRemaining) && rawSecRemaining > 0
            ? rawSecRemaining
            : 0;
    const otpCooldownSeconds = computeCooldownRemaining(row);

    return {
        id: row.id,
        complaint_code: row.complaint_code,
        category: row.category,
        subject: row.subject,
        description: row.description,
        attachment: normalizeUploadPath(row.attachment, "complaints"),
        status: row.status,
        created_at: row.created_at,
        updated_at: row.updated_at,
        assigned_at: row.assigned_at,
        expected_resolution_at: row.expected_resolution_at,
        resolution_note: row.resolution_note || "",
        resolution_marked_at: row.resolution_marked_at,

        student_id: row.student_id,
        student_name: row.student_name || null,
        student_email: row.student_email || null,
        student_phone: row.student_phone || null,
        student_photo: normalizeUploadPath(row.student_photo, "students"),
        student_room: row.student_room || null,
        student_block: row.student_block || null,
        student_hostel: row.student_hostel || null,

        backup_student_id: row.backup_student_id,
        backup_student_name: row.backup_student_name || null,
        backup_student_email: row.backup_student_email || null,
        backup_student_mobile: row.backup_student_mobile || null,
        backup_student_photo: normalizeUploadPath(row.backup_student_photo, "students"),
        backup_student_room: row.backup_student_room || null,
        backup_student_block: row.backup_student_block || null,
        backup_student_hostel: row.backup_student_hostel || null,

        assigned_staff_id: row.assigned_staff_id,
        assigned_staff_code: row.staff_code || null,
        assigned_staff_name: row.assigned_staff_name || null,
        assigned_staff_role: row.assigned_staff_role || null,
        assigned_staff_mobile: row.assigned_staff_mobile || null,
        assigned_staff_photo: normalizeUploadPath(row.assigned_staff_photo, "staff"),

        otp_recipient_type: row.otp_recipient_type || null,
        otp_email_masked: maskEmail(row.otp_email),
        otp_active: hasActiveOtp && otpSecondsRemaining > 0,
        otp_expires_at: row.otp_expires_at || null,
        otp_seconds_remaining: otpSecondsRemaining,
        otp_cooldown_seconds: otpCooldownSeconds,
        otp_attempts: Number(row.otp_attempts || 0),
        otp_max_attempts: OTP_MAX_ATTEMPTS,
        otp_verified: row.otp_verified || "No",
        otp_verified_at: row.otp_verified_at || null,
        closed_at: row.closed_at || null,

        rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
        rating_feedback: row.rating_feedback || null,
        rated_at: row.rated_at || null,

        is_overdue: isOverdue,
        is_closed_verified: isClosedVerified,
        has_duplicate_recipient_email: hasDuplicateRecipientEmails(row)
    };
};

const computeSummary = (complaints) => {
    const summary = {
        total: complaints.length,
        awaiting_action: 0,
        in_progress: 0,
        resolution_pending: 0,
        awaiting_otp: 0,
        closed: 0,
        overdue: 0
    };

    for (const item of complaints) {
        if (item.status === "Assigned") summary.awaiting_action += 1;
        else if (item.status === "In Progress") summary.in_progress += 1;
        else if (item.status === "Resolution Pending") summary.resolution_pending += 1;
        else if (item.status === "OTP Verification") summary.awaiting_otp += 1;
        else if (item.status === "Closed") summary.closed += 1;

        if (item.is_overdue) summary.overdue += 1;
    }

    return summary;
};

const computeRatingOverview = (complaints) => {
    const ratedItems = complaints.filter(
        (c) => c.rating !== null && c.rating !== undefined && c.status === "Closed"
    );
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;

    for (const c of ratedItems) {
        const star = Number(c.rating);
        if (star >= 1 && star <= 5) {
            counts[star] += 1;
            sum += star;
        }
    }

    const totalRated = ratedItems.length;
    return {
        average_rating: totalRated > 0 ? Number((sum / totalRated).toFixed(2)) : null,
        total_rated: totalRated,
        five_star: counts[5],
        four_star: counts[4],
        three_star: counts[3],
        two_star: counts[2],
        one_star: counts[1]
    };
};

const getAssignedComplaints = async (req, res) => {
    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             WHERE c.assigned_staff_id = ?
             ORDER BY COALESCE(c.assigned_at, c.created_at) DESC, c.id DESC`,
            [req.staff.id]
        );

        const complaints = rows.map(formatStaffComplaint);

        return res.status(200).json({
            success: true,
            staff: req.staff,
            complaints,
            count: complaints.length,
            summary: computeSummary(complaints),
            rating_overview: computeRatingOverview(complaints)
        });
    } catch (error) {
        console.error("Get Assigned Complaints Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch assigned complaints."
        });
    }
};

const getAssignedSummary = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT status, expected_resolution_at, otp_verified, closed_at, rating
             FROM complaints
             WHERE assigned_staff_id = ?`,
            [req.staff.id]
        );

        const list = rows.map((row) => ({
            status: row.status,
            is_overdue: computeIsOverdue(row),
            rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null
        }));

        return res.status(200).json({
            success: true,
            staff: req.staff,
            summary: computeSummary(list),
            rating_overview: computeRatingOverview(list)
        });
    } catch (error) {
        console.error("Get Assigned Summary Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch complaint summary."
        });
    }
};

const getComplaintHistory = async (req, res) => {
    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             WHERE c.assigned_staff_id = ?
               AND c.status = 'Closed'
               AND c.otp_verified = 'Yes'
               AND c.closed_at IS NOT NULL
             ORDER BY c.closed_at DESC, c.id DESC`,
            [req.staff.id]
        );

        const complaints = rows.map(formatStaffComplaint);

        return res.status(200).json({
            success: true,
            staff: req.staff,
            complaints,
            count: complaints.length,
            rating_overview: computeRatingOverview(complaints)
        });
    } catch (error) {
        console.error("Get Staff Complaint History Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch closed complaint history."
        });
    }
};

const getRatingOverview = async (req, res) => {
    try {
        const [rows] = await db.query(
            `${BASE_COMPLAINT_SELECT}
             WHERE c.assigned_staff_id = ?
               AND c.status = 'Closed'
               AND c.otp_verified = 'Yes'
               AND c.rating IS NOT NULL
             ORDER BY c.rated_at DESC, c.closed_at DESC`,
            [req.staff.id]
        );

        const complaints = rows.map(formatStaffComplaint);

        return res.status(200).json({
            success: true,
            staff: req.staff,
            rating_overview: computeRatingOverview(complaints),
            rated_complaints: complaints
        });
    } catch (error) {
        console.error("Get Rating Overview Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to fetch rating overview."
        });
    }
};

const getComplaintDetail = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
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

        if (Number(rows[0].assigned_staff_id) !== req.staff.id) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to access complaints assigned to another staff member."
            });
        }

        return res.status(200).json({
            success: true,
            staff: req.staff,
            complaint: formatStaffComplaint(rows[0])
        });
    } catch (error) {
        console.error("Get Staff Complaint Detail Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load complaint details."
        });
    }
};

const loadOwnedComplaint = async (complaintId, staffId, res) => {
    const [rows] = await db.query(
        `${BASE_COMPLAINT_SELECT}
         WHERE c.id = ?
         LIMIT 1`,
        [complaintId]
    );

    if (!rows.length) {
        res.status(404).json({
            success: false,
            message: "Complaint not found."
        });
        return null;
    }

    const row = rows[0];
    if (Number(row.assigned_staff_id) !== staffId) {
        res.status(403).json({
            success: false,
            message: "You are not authorized to modify complaints assigned to another staff member."
        });
        return null;
    }

    return row;
};

const setExpectedResolutionDate = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    const parsedDeadline = parseExpectedDeadline({
        expectedDate: req.body.expectedDate || req.body.expected_resolution_at,
        date: req.body.date,
        time: req.body.time
    });

    if (parsedDeadline.error) {
        return res.status(400).json({
            success: false,
            message: parsedDeadline.error
        });
    }

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (complaint.status === "Closed") {
            return res.status(409).json({
                success: false,
                message: "Closed complaints cannot be modified."
            });
        }

        if (
            !ELIGIBLE_EXPECTED_DATE_STATES.includes(complaint.status) &&
            !(complaint.status === "Resolution Pending" && !complaint.expected_resolution_at)
        ) {
            return res.status(409).json({
                success: false,
                message: `Expected resolution deadline cannot be changed while complaint is in ${complaint.status}.`
            });
        }

        const [updateResult] = await db.query(
            `UPDATE complaints
             SET expected_resolution_at = ?
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status <> 'Closed'`,
            [parsedDeadline.mysqlUtc, complaintId, req.staff.id]
        );

        if (!updateResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Could not save expected resolution deadline."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Expected resolution deadline saved.",
            expected_resolution_at: parsedDeadline.dateObj.toISOString()
        });
    } catch (error) {
        console.error("Set Expected Resolution Date Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to save expected resolution deadline."
        });
    }
};

const startComplaintWork = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (complaint.status === "Closed") {
            return res.status(409).json({
                success: false,
                message: "Closed complaints cannot be reopened or modified."
            });
        }

        if (complaint.status !== "Assigned") {
            return res.status(409).json({
                success: false,
                message: `Work can only start from Assigned status (current status: ${complaint.status}).`
            });
        }

        if (!complaint.expected_resolution_at) {
            return res.status(400).json({
                success: false,
                message: "Please save the expected resolution date and time before starting work."
            });
        }

        const [result] = await db.query(
            `UPDATE complaints
             SET status = 'In Progress'
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status = 'Assigned'
               AND expected_resolution_at IS NOT NULL`,
            [complaintId, req.staff.id]
        );

        if (!result.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Complaint status changed concurrently. Please refresh."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Work started. Complaint is now In Progress.",
            status: "In Progress"
        });
    } catch (error) {
        console.error("Start Complaint Work Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to start work on complaint."
        });
    }
};

const markResolutionDone = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    const note = String(req.body.resolution_note || req.body.note || "").trim();
    if (!note || note.length < 5) {
        return res.status(400).json({
            success: false,
            message: "A descriptive resolution note (at least 5 characters) is required."
        });
    }
    if (note.length > 2000) {
        return res.status(400).json({
            success: false,
            message: "Resolution note cannot exceed 2000 characters."
        });
    }

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (complaint.status === "Closed") {
            return res.status(409).json({
                success: false,
                message: "Closed complaints cannot be modified."
            });
        }

        if (complaint.status === "Assigned") {
            return res.status(409).json({
                success: false,
                message: "Please set expected resolution and start work before marking resolution done."
            });
        }

        if (complaint.status === "OTP Verification" || complaint.otp_verified === "Yes") {
            return res.status(409).json({
                success: false,
                message: "Resolution cannot be overwritten while awaiting or after OTP verification."
            });
        }

        if (!["In Progress", "Resolution Pending"].includes(complaint.status)) {
            return res.status(409).json({
                success: false,
                message: `Cannot mark resolution done from ${complaint.status}.`
            });
        }

        const [result] = await db.query(
            `UPDATE complaints
             SET resolution_note = ?,
                 resolution_marked_at = COALESCE(resolution_marked_at, UTC_TIMESTAMP()),
                 status = 'Resolution Pending'
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status IN ('In Progress', 'Resolution Pending')`,
            [note, complaintId, req.staff.id]
        );

        if (!result.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Could not mark resolution done. Please refresh."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Resolution marked as completed. Select an OTP recipient to verify and close.",
            status: "Resolution Pending"
        });
    } catch (error) {
        console.error("Mark Resolution Done Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to mark resolution done."
        });
    }
};

// Backward-compatible PUT handlers delegating safely with strict transition rules
const updateComplaintStatus = async (req, res) => {
    const requestedStatus = String(req.body.status || "").trim();
    if (requestedStatus === "In Progress") {
        return startComplaintWork(req, res);
    }
    if (requestedStatus === "Resolution Pending") {
        if (req.body.note || req.body.resolution_note) {
            return markResolutionDone(req, res);
        }
        const complaintId = Number(req.params.complaintId);
        if (!Number.isInteger(complaintId) || complaintId <= 0) {
            return res.status(400).json({ success: false, message: "Valid complaint ID is required." });
        }
        try {
            const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
            if (!complaint) return;
            if (!complaint.resolution_note || !complaint.resolution_note.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "A mandatory resolution note is required before marking resolution pending."
                });
            }
            req.body.resolution_note = complaint.resolution_note;
            return markResolutionDone(req, res);
        } catch (error) {
            console.error("Update Complaint Status Error:", error);
            return res.status(500).json({ success: false, message: "Failed to update complaint status." });
        }
    }

    return res.status(400).json({
        success: false,
        message: "Unsupported status transition. Follow the controlled resolution and OTP workflow."
    });
};

const addResolutionNote = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    const note = String(req.body.note || req.body.resolution_note || "").trim();
    if (!note || note.length < 5) {
        return res.status(400).json({
            success: false,
            message: "Resolution note must be at least 5 characters."
        });
    }
    if (note.length > 2000) {
        return res.status(400).json({
            success: false,
            message: "Resolution note cannot exceed 2000 characters."
        });
    }

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (!["In Progress", "Resolution Pending"].includes(complaint.status)) {
            return res.status(409).json({
                success: false,
                message: `Resolution note cannot be edited in ${complaint.status} state.`
            });
        }

        const [result] = await db.query(
            `UPDATE complaints
             SET resolution_note = ?
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status IN ('In Progress', 'Resolution Pending')`,
            [note, complaintId, req.staff.id]
        );

        if (!result.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Unable to save resolution note."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Resolution note saved."
        });
    } catch (error) {
        console.error("Add Resolution Note Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to save resolution note."
        });
    }
};

const dispatchResolutionOtp = async (req, res, { isResend = false } = {}) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    // Reject arbitrary frontend-supplied emails
    if (req.body.email || req.body.otp_email || req.body.recipient_email) {
        return res.status(400).json({
            success: false,
            message: "Arbitrary recipient email addresses are not permitted."
        });
    }

    // Reject simultaneous in-flight OTP dispatch for the same complaint
    if (otpInFlightComplaints.has(complaintId)) {
        return res.status(409).json({
            success: false,
            message: "An OTP delivery request is already in progress for this complaint. Please wait."
        });
    }

    otpInFlightComplaints.add(complaintId);
    const requestNonce = (otpGenerationNonce.get(complaintId) || 0) + 1;
    otpGenerationNonce.set(complaintId, requestNonce);

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (complaint.status === "Closed") {
            return res.status(409).json({
                success: false,
                message: "This complaint is already closed."
            });
        }

        if (String(complaint.otp_verified || "").toLowerCase() === "yes") {
            return res.status(409).json({
                success: false,
                message: "OTP is already verified for this complaint."
            });
        }

        if (!["Resolution Pending", "OTP Verification"].includes(complaint.status)) {
            return res.status(409).json({
                success: false,
                message: "Mark resolution done before requesting an OTP."
            });
        }

        if (!complaint.resolution_note || !complaint.resolution_note.trim() || !complaint.resolution_marked_at) {
            return res.status(409).json({
                success: false,
                message: "A saved resolution note and completion timestamp are required before sending OTP."
            });
        }

        const requestedType = String(
            req.body.recipient_type || (isResend ? complaint.otp_recipient_type || "" : "")
        ).trim();

        if (!VALID_RECIPIENT_TYPES.includes(requestedType)) {
            return res.status(400).json({
                success: false,
                message: "Select either 'Student' or 'Backup Student' as the OTP recipient."
            });
        }

        if (requestedType === "Backup Student" && hasDuplicateRecipientEmails(complaint)) {
            return res.status(409).json({
                success: false,
                message: "Configuration issue: Backup student shares the same registered email address as the original student. Independent backup verification cannot be performed."
            });
        }

        const recipientEmail =
            requestedType === "Student"
                ? complaint.student_email
                : complaint.backup_student_email;

        const recipientName =
            requestedType === "Student"
                ? complaint.student_name
                : complaint.backup_student_name;

        const alternateType = requestedType === "Student" ? "Backup Student" : "Student";
        const alternateEmail =
            requestedType === "Student"
                ? complaint.backup_student_email
                : complaint.student_email;

        if (!recipientEmail || !String(recipientEmail).trim()) {
            const guidance = alternateEmail
                ? ` Please select '${alternateType}' instead.`
                : " Neither registered recipient has an email address on record.";
            return res.status(400).json({
                success: false,
                message: `${requestedType} does not have a registered email address.${guidance}`
            });
        }

        const cooldown = computeCooldownRemaining(complaint);
        if (cooldown > 0) {
            return res.status(429).json({
                success: false,
                message: `Please wait ${cooldown} seconds before sending another OTP.`,
                retry_after: cooldown
            });
        }

        const staffLimit = checkStaffOtpLimit(req.staff.id);
        if (staffLimit.limited) {
            return res.status(429).json({
                success: false,
                message: `Staff OTP rate limit reached. Please wait ${staffLimit.retryAfter} seconds.`,
                retry_after: staffLimit.retryAfter
            });
        }

        const burst = checkOtpBurstLimit(complaintId);
        if (burst.limited) {
            return res.status(429).json({
                success: false,
                message: `Too many OTP requests for this complaint. Please wait ${burst.retryAfter} seconds.`,
                retry_after: burst.retryAfter
            });
        }

        const otp = String(crypto.randomInt(100000, 1000000));
        const otpHash = hashOtp(complaintId, recipientEmail, otp);

        const isBackup = requestedType === "Backup Student";
        const roomLabel = complaint.student_room
            ? `${complaint.student_room}${complaint.student_block ? ` (Block ${complaint.student_block})` : ""}`
            : "Hostel Room";

        const subjectLine = `Complaint Resolution Verification OTP — ${complaint.complaint_code}`;
        const backupClause = isBackup
            ? "\nNote: This verification OTP is being sent because you were designated as the backup verifier for this complaint.\n"
            : "";

        const textBody = [
            `Dear ${recipientName || "Student"},`,
            "",
            "Your hostel complaint has been marked as resolved by the assigned staff member.",
            backupClause.trim(),
            `Complaint Code: ${complaint.complaint_code}`,
            `Complaint Category: ${complaint.category}`,
            `Complaint Subject: ${complaint.subject}`,
            `Room Number: ${roomLabel}`,
            `Assigned Staff: ${complaint.assigned_staff_name || req.staff.name}`,
            `Resolution Details: ${complaint.resolution_note}`,
            "",
            `Your verification OTP is: ${otp}`,
            "",
            "This OTP is valid for 5 minutes.",
            "",
            "Please confirm that the complaint has actually been resolved before sharing this OTP with the assigned staff member.",
            "Do not share the OTP if the complaint has not been resolved.",
            "",
            "Regards,",
            "Hostel Management System"
        ]
            .filter(Boolean)
            .join("\n");

        const htmlBody = `
            <div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6;color:#0f172a;background:#ffffff;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
                <h2 style="margin-top:0;color:#0f766e;">Complaint Resolution Verification OTP</h2>
                <p>Dear ${escapeHtml(recipientName || "Student")},</p>
                <p>Your hostel complaint has been marked as resolved by the assigned staff member.</p>
                ${
                    isBackup
                        ? `<p style="background:#fffbeb;border:1px solid #fde68a;padding:10px 12px;border-radius:8px;color:#92400e;"><strong>Designated Backup Verifier Notice:</strong> This verification email is being sent because you were designated as the backup verifier on complaint <strong>${escapeHtml(complaint.complaint_code)}</strong>.</p>`
                        : ""
                }
                <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;">
                    <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Code:</strong></td><td>${escapeHtml(complaint.complaint_code)}</td></tr>
                    <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Category:</strong></td><td>${escapeHtml(complaint.category)}</td></tr>
                    <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Subject:</strong></td><td>${escapeHtml(complaint.subject)}</td></tr>
                    <tr><td style="padding:6px 0;color:#64748b;"><strong>Room Number:</strong></td><td>${escapeHtml(roomLabel)}</td></tr>
                    <tr><td style="padding:6px 0;color:#64748b;"><strong>Assigned Staff:</strong></td><td>${escapeHtml(complaint.assigned_staff_name || req.staff.name)}</td></tr>
                    <tr><td style="padding:6px 0;color:#64748b;vertical-align:top;"><strong>Resolution Details:</strong></td><td>${escapeHtml(complaint.resolution_note)}</td></tr>
                </table>
                <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:14px;text-align:center;margin:16px 0;">
                    <div style="font-size:12px;color:#475569;margin-bottom:4px;">Your verification OTP is:</div>
                    <div style="font-size:30px;font-weight:800;letter-spacing:6px;color:#0f172a;">${otp}</div>
                </div>
                <p><strong>This OTP is valid for 5 minutes.</strong></p>
                <p>Please confirm that the complaint has actually been resolved before sharing this OTP with the assigned staff member.</p>
                <p style="color:#b91c1c;font-weight:600;">Do not share the OTP if the complaint has not been resolved.</p>
                <p>Regards,<br/>Hostel Management System</p>
            </div>
        `;

        const mailResult = await emailService.sendEmail({
            to: recipientEmail,
            subject: subjectLine,
            text: textBody,
            html: htmlBody
        });

        // Prevent delayed response from overwriting a newer OTP generation state
        if (otpGenerationNonce.get(complaintId) !== requestNonce) {
            return res.status(409).json({
                success: false,
                message: "A newer OTP request superseded this response. Please refresh."
            });
        }

        if (!mailResult || !mailResult.success) {
            // Invalidate any stale/previous active OTP while preserving resolution_note and completion timestamp
            await db.query(
                `UPDATE complaints
                 SET otp_hash = NULL,
                     otp_expires_at = NULL,
                     otp_attempts = 0
                 WHERE id = ?
                   AND assigned_staff_id = ?
                   AND status IN ('Resolution Pending', 'OTP Verification')
                   AND otp_verified = 'No'`,
                [complaintId, req.staff.id]
            );

            return res.status(502).json({
                success: false,
                message: "Unable to deliver OTP email right now. Resolution note has been preserved — please retry sending OTP."
            });
        }

        const [updateResult] = await db.query(
            `UPDATE complaints
             SET otp_hash = ?,
                 otp_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${OTP_EXPIRY_SECONDS} SECOND),
                 otp_attempts = 0,
                 otp_recipient_type = ?,
                 otp_email = ?,
                 otp_verified = 'No',
                 otp_verified_at = NULL,
                 status = 'OTP Verification'
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status IN ('Resolution Pending', 'OTP Verification')
               AND otp_verified = 'No'`,
            [otpHash, requestedType, recipientEmail, complaintId, req.staff.id]
        );

        if (!updateResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Complaint state changed while sending OTP. Please refresh."
            });
        }

        recordOtpDispatch(complaintId, req.staff.id);

        return res.status(200).json({
            success: true,
            message: `Verification OTP sent to ${requestedType} (${maskEmail(recipientEmail)}). Valid for 5 minutes.`,
            recipient_type: requestedType,
            otp_email_masked: maskEmail(recipientEmail),
            expires_in_seconds: OTP_EXPIRY_SECONDS,
            cooldown_seconds: OTP_COOLDOWN_SECONDS
        });
    } catch (error) {
        console.error("Send OTP To Recipient Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to process OTP request."
        });
    } finally {
        otpInFlightComplaints.delete(complaintId);
    }
};

const sendOTPToRecipient = (req, res) => dispatchResolutionOtp(req, res, { isResend: false });
const resendOTPToRecipient = (req, res) => dispatchResolutionOtp(req, res, { isResend: true });

const verifyOTP = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    const otp = String(req.body.otp || "").trim();
    if (!/^\d{6}$/.test(otp)) {
        return res.status(400).json({
            success: false,
            message: "Please enter a valid 6-digit numeric OTP."
        });
    }

    try {
        const [rows] = await db.query(
            `SELECT
                id,
                complaint_code,
                assigned_staff_id,
                status,
                otp_hash,
                otp_expires_at,
                TIMESTAMPDIFF(SECOND, UTC_TIMESTAMP(), otp_expires_at) AS otp_seconds_remaining,
                otp_attempts,
                otp_email,
                otp_verified
             FROM complaints
             WHERE id = ?
             LIMIT 1`,
            [complaintId]
        );

        if (!rows.length) {
            return res.status(404).json({
                success: false,
                message: "Complaint not found."
            });
        }

        const complaint = rows[0];
        if (Number(complaint.assigned_staff_id) !== req.staff.id) {
            return res.status(403).json({
                success: false,
                message: "You are not authorized to verify OTP for another staff member's complaint."
            });
        }

        if (complaint.status === "Closed") {
            return res.status(409).json({
                success: false,
                message: "This complaint is already closed."
            });
        }

        if (String(complaint.otp_verified || "").toLowerCase() === "yes") {
            return res.status(409).json({
                success: false,
                message: "OTP has already been verified. You can now close the complaint."
            });
        }

        if (complaint.status !== "OTP Verification") {
            return res.status(409).json({
                success: false,
                message: "Complaint is not in OTP Verification stage."
            });
        }

        if (!complaint.otp_hash || !complaint.otp_expires_at || !complaint.otp_email) {
            return res.status(400).json({
                success: false,
                message: "No active OTP exists for this complaint. Please send a new OTP."
            });
        }

        if (Number(complaint.otp_attempts || 0) >= OTP_MAX_ATTEMPTS) {
            return res.status(429).json({
                success: false,
                message: `Maximum verification attempts (${OTP_MAX_ATTEMPTS}) reached. Please request a new OTP.`
            });
        }

        if (Number(complaint.otp_seconds_remaining) <= 0) {
            return res.status(400).json({
                success: false,
                message: "OTP has expired. Please request a new OTP."
            });
        }

        const expectedHash = hashOtp(complaintId, complaint.otp_email, otp);

        if (!safeHexEqual(expectedHash, complaint.otp_hash)) {
            await db.query(
                `UPDATE complaints
                 SET otp_attempts = otp_attempts + 1
                 WHERE id = ?
                   AND assigned_staff_id = ?
                   AND status = 'OTP Verification'
                   AND otp_verified = 'No'
                   AND otp_hash = ?
                   AND otp_attempts < ?`,
                [complaintId, req.staff.id, complaint.otp_hash, OTP_MAX_ATTEMPTS]
            );

            const nextAttempts = Number(complaint.otp_attempts || 0) + 1;
            const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);

            return res.status(remaining === 0 ? 429 : 400).json({
                success: false,
                message:
                    remaining === 0
                        ? `Invalid OTP. Maximum attempts (${OTP_MAX_ATTEMPTS}) reached — please request a new OTP.`
                        : `Incorrect OTP. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
                attempts_remaining: remaining
            });
        }

        // Atomic conditional verification consumes OTP (prevents replay & race bypass)
        const [verifyResult] = await db.query(
            `UPDATE complaints
             SET otp_verified = 'Yes',
                 otp_verified_at = COALESCE(otp_verified_at, UTC_TIMESTAMP()),
                 otp_hash = NULL,
                 otp_expires_at = NULL
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status = 'OTP Verification'
               AND otp_verified = 'No'
               AND otp_hash = ?
               AND otp_attempts < ?
               AND otp_expires_at > UTC_TIMESTAMP()`,
            [complaintId, req.staff.id, complaint.otp_hash, OTP_MAX_ATTEMPTS]
        );

        if (!verifyResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "OTP could not be verified (expired, already verified, or concurrent update). Please retry."
            });
        }

        return res.status(200).json({
            success: true,
            message: "OTP verified successfully. Click 'Close Complaint' to finalize closure and email the rating link.",
            otp_verified: "Yes"
        });
    } catch (error) {
        console.error("Verify Complaint OTP Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to verify OTP."
        });
    }
};

const closeComplaint = async (req, res) => {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
        return res.status(400).json({
            success: false,
            message: "Valid complaint ID is required."
        });
    }

    try {
        const complaint = await loadOwnedComplaint(complaintId, req.staff.id, res);
        if (!complaint) return;

        if (complaint.status === "Closed" || complaint.closed_at) {
            return res.status(409).json({
                success: false,
                message: "This complaint has already been closed."
            });
        }

        if (
            !complaint.resolution_note ||
            !complaint.resolution_note.trim() ||
            !complaint.resolution_marked_at
        ) {
            return res.status(409).json({
                success: false,
                message: "Resolution note and completion mark are required before closure."
            });
        }

        if (
            complaint.status !== "OTP Verification" ||
            String(complaint.otp_verified || "").toLowerCase() !== "yes"
        ) {
            return res.status(409).json({
                success: false,
                message: "OTP verification must be completed before closing this complaint."
            });
        }

        // Atomic closure ensures duplicate closure / duplicate rating email cannot occur
        const [closeResult] = await db.query(
            `UPDATE complaints
             SET status = 'Closed',
                 closed_at = COALESCE(closed_at, UTC_TIMESTAMP()),
                 otp_hash = NULL,
                 otp_expires_at = NULL
             WHERE id = ?
               AND assigned_staff_id = ?
               AND status = 'OTP Verification'
               AND otp_verified = 'Yes'
               AND closed_at IS NULL`,
            [complaintId, req.staff.id]
        );

        if (!closeResult.affectedRows) {
            return res.status(409).json({
                success: false,
                message: "Complaint was already closed or transitioned concurrently."
            });
        }

        const closedAtDisplay = formatDisplayDateTime(new Date());
        let ratingEmailSent = false;

        // Rating link MUST ALWAYS go to original student (complaints.student_id), NEVER backup otp_email
        if (complaint.student_email && String(complaint.student_email).trim()) {
            const ratingToken = createRatingToken(complaintId, complaint.student_email);
            const ratingUrl = `${getSafeFrontendBaseUrl()}/complaint-rating/${encodeURIComponent(
                ratingToken
            )}`;

            try {
                const mailResult = await emailService.sendEmail({
                    to: complaint.student_email,
                    subject: `Rate Your Complaint Resolution — ${complaint.complaint_code}`,
                    text: [
                        `Dear ${complaint.student_name || "Student"},`,
                        "",
                        `Your hostel complaint (${complaint.complaint_code}) has been successfully resolved and verified.`,
                        "",
                        `Complaint Code: ${complaint.complaint_code}`,
                        `Complaint Category: ${complaint.category}`,
                        `Complaint Subject: ${complaint.subject}`,
                        `Assigned Staff: ${complaint.assigned_staff_name || req.staff.name}`,
                        `Resolution Details: ${complaint.resolution_note}`,
                        `Closed On: ${closedAtDisplay}`,
                        "",
                        `Please rate your experience and provide feedback regarding the service you received:`,
                        `${ratingUrl}`,
                        "",
                        "Your feedback helps us improve hostel maintenance and student services.",
                        "",
                        "Regards,",
                        "Hostel Management System"
                    ].join("\n"),
                    html: `
                        <div style="font-family:Arial,Helvetica,sans-serif;line-height:1.6;color:#0f172a;background:#ffffff;max-width:600px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
                            <h2 style="margin-top:0;color:#0f766e;">Rate Your Complaint Resolution</h2>
                            <p>Dear ${escapeHtml(complaint.student_name || "Student")},</p>
                            <p>Your hostel complaint <strong>${escapeHtml(complaint.complaint_code)}</strong> has been successfully resolved and verified.</p>
                            <table style="width:100%;border-collapse:collapse;margin:14px 0;font-size:14px;">
                                <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Code:</strong></td><td>${escapeHtml(complaint.complaint_code)}</td></tr>
                                <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Category:</strong></td><td>${escapeHtml(complaint.category)}</td></tr>
                                <tr><td style="padding:6px 0;color:#64748b;"><strong>Complaint Subject:</strong></td><td>${escapeHtml(complaint.subject)}</td></tr>
                                <tr><td style="padding:6px 0;color:#64748b;"><strong>Assigned Staff:</strong></td><td>${escapeHtml(complaint.assigned_staff_name || req.staff.name)}</td></tr>
                                <tr><td style="padding:6px 0;color:#64748b;vertical-align:top;"><strong>Resolution Details:</strong></td><td>${escapeHtml(complaint.resolution_note)}</td></tr>
                                <tr><td style="padding:6px 0;color:#64748b;"><strong>Closed On:</strong></td><td>${escapeHtml(closedAtDisplay)}</td></tr>
                            </table>
                            <p>Please rate your experience and provide feedback regarding the service you received.</p>
                            <p style="margin:20px 0;">
                                <a href="${ratingUrl}" style="display:inline-block;padding:12px 22px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:700;">Rate Your Experience</a>
                            </p>
                            <p>Your feedback helps us improve hostel maintenance and student services.</p>
                            <p style="font-size:12px;color:#64748b;">This link is bound exclusively to the original student account and expires in 30 days.</p>
                            <p>Regards,<br/>Hostel Management System</p>
                        </div>
                    `
                });
                ratingEmailSent = Boolean(mailResult && mailResult.success);
            } catch (mailError) {
                console.error("Rating Email Dispatch Error:", mailError?.message || mailError);
                ratingEmailSent = false;
            }
        } else {
            console.warn(
                `Complaint ${complaint.complaint_code} closed cleanly, but original student has no email for rating link.`
            );
        }

        return res.status(200).json({
            success: true,
            complaint_closed: true,
            rating_email_sent: ratingEmailSent,
            message: ratingEmailSent
                ? "Complaint closed successfully and rating email sent to the original student."
                : "Complaint closed successfully, but rating email delivery could not be completed automatically."
        });
    } catch (error) {
        console.error("Close Complaint Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to close complaint."
        });
    }
};

module.exports = {
    requireStaff,
    getAssignedComplaints,
    getAssignedSummary,
    getComplaintHistory,
    getRatingOverview,
    getComplaintDetail,
    setExpectedResolutionDate,
    startComplaintWork,
    updateComplaintStatus,
    markResolutionDone,
    addResolutionNote,
    sendOTPToRecipient,
    resendOTPToRecipient,
    verifyOTP,
    closeComplaint,
    // Export helpers purely for isolated security/unit tests
    _internal: {
        hashOtp,
        createRatingToken,
        parseExpectedDeadline,
        computeSummary,
        computeRatingOverview,
        otpDispatchTracker,
        staffOtpTracker,
        otpInFlightComplaints,
        otpGenerationNonce
    }
};
