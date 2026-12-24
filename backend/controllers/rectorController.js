const operations = require("../operations/rectorController");
const bcrypt = require("bcryptjs");
const db = require("../config/database");
const records = require("../config/records");
const { fetchEnrichedStudentProfile } = require("./studentController");

const getRectorDashboard = async (req, res) => {
  try {
    const [[studentRows], [leaveRows], [complaintRows], [bookingRows], [allocatedRows], [roomRows]] =
      await Promise.all([
        db.run(operations.readStudents7, []),
        db.run(operations.readLeaveRequests1, []),
        db.run(operations.readComplaints18, []),
        db.run(operations.readCricketBookings4, []),
        db.run(operations.readRoomAllocation2, []),
        db.run(operations.readRooms3, []),
      ]);

    const totalStudents = Number(studentRows[0]?.totalStudents || 0);

    const pendingLeaves = Number(leaveRows[0]?.pendingLeaves || 0);

    const pendingComplaints = Number(complaintRows[0]?.pendingComplaints || 0);

    const pendingBookings = Number(bookingRows[0]?.pendingBookings || 0);

    const allocatedRooms = Number(allocatedRows[0]?.allocatedRooms || 0);

    const totalRooms = Number(roomRows[0]?.totalRooms || 0);

    const availableRooms = Math.max(totalRooms - allocatedRooms, 0);

    let pendingVisitors = 0;
    try {
      const [visitorRows] = await db.run(operations.readVisitorRequests1, []);
      pendingVisitors = Number(visitorRows[0]?.pendingVisitors || 0);
    } catch (visErr) {
      if (visErr.code !== "ER_NO_SUCH_TABLE" && visErr.code !== "ER_BAD_FIELD_ERROR") {
        throw visErr;
      }
    }

    let pendingCancellations = 0;
    try {
      const [cancelRows] = await db.run(operations.readHostelCancellationRequests11, []);
      pendingCancellations = Number(cancelRows[0]?.pendingCancellations || 0);
    } catch (hcErr) {
      if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
        throw hcErr;
      }
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalStudents,
        pendingLeaves,
        pendingComplaints,
        pendingBookings,
        allocatedRooms,
        availableRooms,
        pendingVisitors,
        pendingCancellations,
      },
    });
  } catch (error) {
    console.error("Rector Dashboard Database Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load rector dashboard.",
      error: error.message,
    });
  }
};

const getRectorProfile = async (req, res) => {
  const rectorId = req.params.id;
  if (Number(req.user.id) !== Number(rectorId))
    return res.status(403).json({ success: false, message: "Access denied" });

  const [results] = await db.run(operations.readRectors9, [rectorId]);

  if (results.length === 0) {
    return res.status(404).json({
      success: false,
      message: "Rector not found.",
    });
  }

  return res.status(200).json({
    success: true,
    rector: results[0],
  });
};

const getRectorStudentById = async (req, res) => {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
    let rectorId = null;

    if (req.user && String(req.user.role || "").toLowerCase() === "rector") {
      rectorId = Number(req.user.id);
    } else if (/^rector-\d+$/i.test(token)) {
      rectorId = Number(token.split("-")[1]);
    } else if (token) {
      try {
        const jwt = require("jsonwebtoken");
        const decoded = jwt.verify(
          token,
          process.env.JWT_SECRET || process.env.JWT_SECRET_KEY || "hostel_management_secret",
        );
        if (String(decoded.role || "").toLowerCase() === "rector") {
          rectorId = Number(decoded.id);
        }
      } catch {
        // invalid token
      }
    }

    if (!Number.isInteger(rectorId) || rectorId <= 0) {
      return res.status(401).json({ success: false, message: "Rector authentication required." });
    }

    const rectorRows = await records.find("rectors", { _id: rectorId }, "id status hostel hostel_name");
    if (rectorRows.length === 0) {
      return res.status(401).json({ success: false, message: "Rector account not found." });
    }
    const rector = rectorRows[0];
    if (String(rector.status || "").toLowerCase() !== "active") {
      return res.status(403).json({ success: false, message: "Rector account is not active." });
    }

    const studentId = Number(req.params.id);
    if (!Number.isInteger(studentId) || studentId <= 0) {
      return res.status(400).json({ success: false, message: "Invalid student ID." });
    }

    const profile = await fetchEnrichedStudentProfile(studentId);
    if (!profile) {
      return res.status(404).json({ success: false, message: "Student not found." });
    }

    const rectorHostel = String(rector.hostel || rector.hostel_name || "").trim();
    const studentHostel = String(profile.hostel || profile.hostel_name || "").trim();
    if (rectorHostel && studentHostel && rectorHostel.toLowerCase() !== studentHostel.toLowerCase()) {
      return res.status(403).json({
        success: false,
        message: "Access denied. Student is outside your assigned hostel scope.",
      });
    }

    return res.status(200).json({
      success: true,
      student: profile,
    });
  } catch (error) {
    console.error("Rector View Student Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load student information.",
    });
  }
};

module.exports = {
  getRectorDashboard,
  getRectorProfile,
  getRectorStudentById,
};
