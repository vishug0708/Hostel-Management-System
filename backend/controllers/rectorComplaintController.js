const operations = require("../operations/rectorComplaintController");
const jwt = require("jsonwebtoken");
const db = require("../config/database");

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
    row.status === "Closed" && String(row.otp_verified || "").toLowerCase() === "yes" && Boolean(row.closed_at)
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

    // Original student (current active allocation room)
    student_id: row.student_id,
    student_name: row.student_name || null,
    student_photo: row.student_photo || null,
    student_mobile: row.student_mobile || null,
    student_phone: row.student_mobile || null,
    student_email: row.student_email || null,
    room_no: row.student_room_no || null,
    student_room: row.student_room_no || null,
    block: row.student_block || null,
    student_block: row.student_block || null,
    hostel: row.student_hostel || null,

    // Backup student
    backup_student_id: row.backup_student_id,
    backup_student_name: row.backup_student_name || null,
    backup_student_photo: row.backup_student_photo || null,
    backup_student_mobile: row.backup_student_mobile || null,
    backup_student_email: row.backup_student_email || null,
    backup_student_room_no: row.backup_student_room_no || null,
    backup_student_block: row.backup_student_block || null,

    // Assigned staff (snapshot + live lookup)
    assigned_staff_id: row.assigned_staff_id || null,
    staff_code: row.staff_code || null,
    assigned_staff_name: row.assigned_staff_name || null,
    staff_name: row.assigned_staff_name || null,
    assigned_staff_role: row.assigned_staff_role || null,
    staff_role: row.assigned_staff_role || null,
    assigned_staff_mobile: row.assigned_staff_mobile || null,
    assigned_staff_photo: row.assigned_staff_photo || null,
    assigned_by_type: row.assigned_by_type || null,
    assigned_at: row.assigned_at || null,
    expected_resolution_at: row.expected_resolution_at || null,

    // Resolution & OTP verification (raw OTP & otp_hash never exposed)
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

    // Derived read-only monitoring flags
    is_overdue: overdue,
    is_closed_verified: closedVerified,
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
    overdue: 0,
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
// RECTOR AUTHENTICATION & AUTHORIZATION MIDDLEWARE
// Supports existing project `rector-<id>` tokens & JWTs with role === 'rector'.
// Rejects unauthenticated (401) and non-rector / inactive accounts (403).
// =====================================================
const resolveRectorFromRequest = async (req) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return { errorStatus: 401, errorMessage: "Access denied. Please login first." };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { errorStatus: 401, errorMessage: "Access denied. Please login first." };
  }

  let rectorId = null;
  const legacyMatch = token.match(/^rector-(\d+)$/i);

  if (legacyMatch) {
    rectorId = Number(legacyMatch[1]);
  } else {
    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return { errorStatus: 401, errorMessage: "Invalid or expired token." };
    }
    try {
      const decoded = jwt.verify(token, secret);
      const role = String(decoded.role || "").toLowerCase();
      if (role !== "rector") {
        return { errorStatus: 403, errorMessage: "Access denied. Rector authorization required." };
      }
      rectorId = Number(decoded.rector_id || decoded.id || 0);
    } catch {
      return { errorStatus: 401, errorMessage: "Invalid or expired token." };
    }
  }

  if (!Number.isInteger(rectorId) || rectorId <= 0) {
    return { errorStatus: 401, errorMessage: "Invalid Rector session." };
  }

  const [rows] = await db.run(operations.readRectors7, [rectorId]);

  if (!rows.length) {
    return { errorStatus: 401, errorMessage: "Rector account not found." };
  }

  const rector = rows[0];
  if (String(rector.status || "").toLowerCase() !== "active") {
    return {
      errorStatus: 403,
      errorMessage: "Your Rector account is inactive. Please contact the administrator.",
    };
  }

  return { rector };
};

const requireRector = async (req, res, next) => {
  try {
    const result = await resolveRectorFromRequest(req);
    if (result.errorStatus) {
      return res.status(result.errorStatus).json({
        success: false,
        message: result.errorMessage,
      });
    }
    req.rector = result.rector;
    req.user = { id: result.rector.id, email: result.rector.email, role: "rector" };
    return next();
  } catch (error) {
    console.error("Rector Auth Verification Error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify Rector session.",
    });
  }
};

// Notice on Rector visibility scope:
// `rectors` table has no hostel/block allocation column and no allocation mapping table exists.
// Active Rectors monitor all hostel complaints across the hostel (consistent with rectorController & rectorRoomController).

const getAllComplaints = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints5, []);

    const complaints = rows.map(formatComplaintRow);
    const summary = computeSummaryCounts(complaints);

    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
      summary,
    });
  } catch (error) {
    console.error("Get Rector Complaints database error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaints.",
    });
  }
};

const getComplaintHistory = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints6, []);

    const complaints = rows.map(formatComplaintRow);

    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Rector Complaint History database error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaint history.",
    });
  }
};

const getComplaintDetails = async (req, res) => {
  try {
    const complaintId = Number(req.params.complaintId);
    if (!Number.isInteger(complaintId) || complaintId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Valid complaint ID is required.",
      });
    }

    const [rows] = await db.run(operations.readComplaints7, [complaintId]);

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Complaint not found.",
      });
    }

    return res.status(200).json({
      success: true,
      complaint: formatComplaintRow(rows[0]),
    });
  } catch (error) {
    console.error("Get Rector Complaint Details database error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaint details.",
    });
  }
};

const getComplaintsByStatus = async (req, res) => {
  try {
    const status = String(req.params.status || "").trim();
    if (!status) {
      return res.status(400).json({ success: false, message: "Status is required." });
    }

    const [rows] = await db.run(operations.readComplaints8, [status]);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Rector Complaints By Status Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaints by status.",
    });
  }
};

const getComplaintsByCategory = async (req, res) => {
  try {
    const category = String(req.params.category || "").trim();
    if (!category) {
      return res.status(400).json({ success: false, message: "Category is required." });
    }

    const [rows] = await db.run(operations.readComplaints9, [category]);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Rector Complaints By Category Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaints by category.",
    });
  }
};

const getComplaintStatistics = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints10, []);

    return res.status(200).json({
      success: true,
      statistics: rows[0] || {},
    });
  } catch (error) {
    console.error("Get Rector Complaint Statistics Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaint statistics.",
    });
  }
};

const getStaffPerformance = async (req, res) => {
  try {
    const [performance] = await db.run(operations.readStaff9, []);

    return res.status(200).json({
      success: true,
      performance: performance || [],
    });
  } catch (error) {
    console.error("Get Staff Performance Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch staff performance.",
    });
  }
};

const getStudentComplaints = async (req, res) => {
  try {
    const studentId = Number(req.params.studentId);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ success: false, message: "Valid student ID is required." });
    }

    const [rows] = await db.run(operations.readComplaints11, [studentId]);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Student Complaints Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch student complaints.",
    });
  }
};

const getPendingResolutions = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints12, []);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Pending Resolutions Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending resolutions.",
    });
  }
};

const getOverdueComplaints = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints13, []);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Overdue Complaints Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch overdue complaints.",
    });
  }
};

const getClosedComplaintsWithRatings = async (req, res) => {
  try {
    const [rows] = await db.run(operations.readComplaints14, []);

    const complaints = rows.map(formatComplaintRow);
    return res.status(200).json({
      success: true,
      complaints,
      count: complaints.length,
    });
  } catch (error) {
    console.error("Get Closed Complaints Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch closed complaints.",
    });
  }
};

const exportComplaintReport = async (req, res) => {
  try {
    const { startDate, endDate, status, category } = req.query;

    let query = "";

    const params = [];

    if (startDate) {
      query += "from_created_at;";
      params.push(startDate);
    }

    if (endDate) {
      query += "to_created_at;";
      params.push(endDate);
    }

    if (status) {
      query += "status;";
      params.push(status);
    }

    if (category) {
      query += "category;";
      params.push(category);
    }

    const [complaints] = await db.run(operations.readComplaints15, params, { flags: query });

    return res.status(200).json({
      success: true,
      complaints: complaints || [],
      count: complaints ? complaints.length : 0,
    });
  } catch (error) {
    console.error("Export Complaint Report Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to generate report.",
    });
  }
};

const getResolutionTimeByCategory = async (req, res) => {
  try {
    const [statistics] = await db.run(operations.readComplaints16, []);

    return res.status(200).json({ success: true, statistics: statistics || [] });
  } catch (error) {
    console.error("Get Resolution Time By Category Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch resolution statistics.",
    });
  }
};

const getComplaintsTrend = async (req, res) => {
  try {
    const requestedDays = Number(req.query.days || 30);
    const days = Math.min(Math.max(Number.isFinite(requestedDays) ? requestedDays : 30, 1), 365);

    const [trends] = await db.run(operations.readComplaints17, [days]);

    return res.status(200).json({ success: true, trends: trends || [] });
  } catch (error) {
    console.error("Get Complaints Trend Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch complaint trends.",
    });
  }
};

module.exports = {
  requireRector,
  getAllComplaints,
  getComplaintHistory,
  getComplaintDetails,
  getComplaintsByStatus,
  getComplaintsByCategory,
  getComplaintStatistics,
  getStaffPerformance,
  getStudentComplaints,
  getPendingResolutions,
  getOverdueComplaints,
  getClosedComplaintsWithRatings,
  exportComplaintReport,
  getResolutionTimeByCategory,
  getComplaintsTrend,
};
