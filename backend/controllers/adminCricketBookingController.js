const operations = require("../operations/adminCricketBookingController");
const db = require("../config/database");

// =====================================================
// GET CRICKET BOOKING HISTORY
// =====================================================

const getBookingHistory = async (req, res) => {
  try {
    const [bookings] = await db.run(operations.readCricketBookings1, []);

    return res.status(200).json({
      success: true,
      bookings,
    });
  } catch (error) {
    console.error("Get Cricket Booking History Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch cricket booking history.",
      error: error.message,
    });
  }
};

module.exports = {
  getBookingHistory,
};
