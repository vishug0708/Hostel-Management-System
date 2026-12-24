const operations = require("../operations/rectorCricketController");
const db = require("../config/database");
const jwt = require("jsonwebtoken");

/*
 * Rector Cricket Box Controller
 *
 * New backend module only.
 * Existing admin/student/rector files are not modified.
 *
 * Authentication:
 * - Supports the project's current `rector-<id>` token format.
 * - Also accepts a normal JWT if the Rector login is later changed to JWT.
 */

const getRectorId = async (req) => {
  if (req.user && req.user.id) {
    return Number(req.user.id);
  }

  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!token) {
    return null;
  }

  // Current project RectorLogin stores: rector-<rector_id>
  const legacyMatch = token.match(/^rector-(\d+)$/);
  if (legacyMatch) {
    return Number(legacyMatch[1]);
  }

  // Future/normal JWT support
  try {
    const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_KEY;
    if (!secret) {
      return null;
    }

    const decoded = jwt.verify(token, secret);
    return Number(decoded.id || decoded.rector_id || decoded.userId || 0) || null;
  } catch (error) {
    return null;
  }
};

const verifyRector = async (req, res) => {
  const rectorId = await getRectorId(req);

  if (!rectorId) {
    res.status(401).json({
      success: false,
      message: "Rector authentication required.",
    });
    return null;
  }

  try {
    const [rectors] = await db.run(operations.readRectors10, [rectorId]);

    if (!rectors.length) {
      res.status(401).json({
        success: false,
        message: "Rector account not found.",
      });
      return null;
    }

    const rector = rectors[0];

    if (String(rector.status).toLowerCase() !== "active") {
      res.status(403).json({
        success: false,
        message: "Your Rector account is inactive. Please contact the administrator.",
      });
      return null;
    }

    req.rector = rector;
    return rector;
  } catch (error) {
    console.error("Rector Verification Error:", error);
    res.status(500).json({
      success: false,
      message: "Unable to verify Rector account.",
    });
    return null;
  }
};

const getCricketStats = async (req, res) => {
  try {
    const rector = await verifyRector(req, res);
    if (!rector) return;

    const [rows] = await db.run(operations.readCricketBookings5, []);

    const stats = rows[0] || {};

    return res.status(200).json({
      success: true,
      stats: {
        pendingApproval: Number(stats.pendingApproval || 0),
        confirmed: Number(stats.confirmed || 0),
        rejected: Number(stats.rejected || 0),
        completed: Number(stats.completed || 0),
      },
    });
  } catch (error) {
    console.error("Rector Cricket Stats Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load Cricket Box statistics.",
      error: error.message,
    });
  }
};

const getCricketBookings = async (req, res) => {
  try {
    const rector = await verifyRector(req, res);
    if (!rector) return;

    const requestedStatus = String(req.query.status || "All").trim();

    const allowedStatuses = ["Pending Approval", "Confirmed", "Rejected", "Completed"];

    let activeFilters = "";

    const params = [];

    if (requestedStatus !== "All") {
      if (!allowedStatuses.includes(requestedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid booking status filter.",
        });
      }

      activeFilters += "booking_status;";
      params.push(requestedStatus);
    }

    const [bookings] = await db.run(operations.readCricketBookings6, params, { flags: activeFilters });

    return res.status(200).json({
      success: true,
      bookings,
    });
  } catch (error) {
    console.error("Rector Cricket Bookings Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load Cricket Box bookings.",
      error: error.message,
    });
  }
};

const getCricketBookingById = async (req, res) => {
  try {
    const rector = await verifyRector(req, res);
    if (!rector) return;

    const bookingId = Number(req.params.id);

    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    const [bookings] = await db.run(operations.readCricketBookings7, [bookingId]);

    if (!bookings.length) {
      return res.status(404).json({
        success: false,
        message: "Cricket Box booking not found.",
      });
    }

    const booking = bookings[0];

    const [players] = await db.run(operations.readCricketBookingPlayers1, [bookingId]);

    return res.status(200).json({
      success: true,
      booking: {
        ...booking,
        players,
      },
      players,
    });
  } catch (error) {
    console.error("Rector Cricket Booking Details Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to load Cricket Box booking details.",
      error: error.message,
    });
  }
};

const updateCricketBookingStatus = async (req, res) => {
  const connection = await db.getConnection();

  try {
    const rector = await verifyRector(req, res);
    if (!rector) {
      connection.release();
      return;
    }

    const bookingId = Number(req.params.id);
    const requestedStatus = String(req.body.booking_status || "").trim();
    const rectorRemark =
      req.body.rector_remark === undefined || req.body.rector_remark === null
        ? ""
        : String(req.body.rector_remark).trim();

    const allowedStatuses = ["Confirmed", "Rejected"];

    if (!Number.isInteger(bookingId) || bookingId <= 0) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: "Invalid booking ID.",
      });
    }

    if (!allowedStatuses.includes(requestedStatus)) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: "Only Confirmed or Rejected status is allowed.",
      });
    }

    if (requestedStatus === "Rejected" && !rectorRemark) {
      connection.release();
      return res.status(400).json({
        success: false,
        message: "Please enter a reason before rejecting the booking.",
      });
    }

    await connection.beginTransaction();

    const [bookingRows] = await connection.run(operations.readCricketBookings8, [bookingId]);

    if (!bookingRows.length) {
      await connection.rollback();
      connection.release();

      return res.status(404).json({
        success: false,
        message: "Cricket Box booking not found.",
      });
    }

    const booking = bookingRows[0];

    if (booking.booking_status !== "Pending Approval") {
      await connection.rollback();
      connection.release();

      return res.status(409).json({
        success: false,
        message: `This booking is already ${booking.booking_status}.`,
      });
    }

    // When approving, make sure another active booking has not
    // taken the same ground/date/time while this request was pending.
    if (requestedStatus === "Confirmed") {
      const [conflictRows] = await connection.run(operations.readCricketBookings9, [
        booking.ground_id,
        booking.booking_date,
        booking.start_time,
        booking.end_time,
        bookingId,
      ]);

      if (conflictRows.length) {
        await connection.rollback();
        connection.release();

        return res.status(409).json({
          success: false,
          message: "This Cricket Box time slot is no longer available.",
        });
      }
    }

    if (requestedStatus === "Confirmed") {
      await connection.run(operations.updateCricketBookings1, [rectorRemark || null, bookingId]);
    } else {
      await connection.run(operations.updateCricketBookings2, [rectorRemark, bookingId]);
    }

    await connection.commit();
    connection.release();

    return res.status(200).json({
      success: true,
      message:
        requestedStatus === "Confirmed"
          ? "Cricket Box booking approved successfully."
          : "Cricket Box booking rejected successfully.",
      booking_status: requestedStatus,
    });
  } catch (error) {
    try {
      await connection.rollback();
    } catch (rollbackError) {
      console.error("Rector Cricket Rollback Error:", rollbackError);
    }

    connection.release();

    console.error("Rector Cricket Booking Status Error:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update Cricket Box booking status.",
      error: error.message,
    });
  }
};

module.exports = {
  getCricketStats,
  getCricketBookings,
  getCricketBookingById,
  updateCricketBookingStatus,
};
