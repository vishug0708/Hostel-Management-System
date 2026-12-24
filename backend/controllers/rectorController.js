const operations = require("../operations/rectorController");
const bcrypt = require("bcryptjs");
const db = require("../config/database");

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

module.exports = {
  getRectorDashboard,
  getRectorProfile,
};
