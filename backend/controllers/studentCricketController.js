const operations = require("../operations/studentCricketController");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const db = require("../config/database");
const {
  computeSlotWindow,
  evaluateBookingLifecycle,
  generateCricketQrToken,
  hashQrToken,
} = require("../utils/cricketHelpers");

let cachedSchemaCapabilities = null;

const getSchemaCapabilities = async () => {
  if (cachedSchemaCapabilities) return cachedSchemaCapabilities;
  try {
    const [cols] = await db.run(operations.modelInfo4, []);
    const set = new Set(cols.map((c) => `${c.TABLE_NAME}.${c.COLUMN_NAME}`));
    cachedSchemaCapabilities = {
      hasBookingVerifiedAt: set.has("cricket_bookings.qr_verified_at"),
      hasBookingVerifiedBy: set.has("cricket_bookings.qr_verified_by"),
      hasQrActivatesAt: set.has("cricket_booking_qr.activates_at"),
      hasQrTokenHash: set.has("cricket_booking_qr.qr_token_hash"),
    };
    if (cachedSchemaCapabilities.hasBookingVerifiedAt && cachedSchemaCapabilities.hasQrActivatesAt) {
      return cachedSchemaCapabilities;
    }
    // Only cache permanently once migrated; otherwise re-check cleanly
    const snapshot = cachedSchemaCapabilities;
    cachedSchemaCapabilities = null;
    return snapshot;
  } catch {
    return {
      hasBookingVerifiedAt: false,
      hasBookingVerifiedBy: false,
      hasQrActivatesAt: false,
      hasQrTokenHash: false,
    };
  }
};

// =====================================================
// GET AVAILABLE CRICKET GROUNDS
// =====================================================

const getGrounds = async (req, res) => {
  try {
    const [grounds] = await db.run(operations.readCricketGrounds6, []);

    return res.status(200).json({
      success: true,
      grounds,
    });
  } catch (error) {
    console.error("Student Cricket Grounds Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch cricket grounds.",
      error: error.message,
    });
  }
};

// =====================================================
// GET AVAILABLE SLOTS FOR GROUND
// =====================================================

const getGroundSlots = async (req, res) => {
  try {
    const { groundId } = req.params;
    const { date } = req.query;

    const [groundRows] = await db.run(operations.readCricketGrounds7, [groundId]);

    if (groundRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Cricket ground not found.",
      });
    }

    if (groundRows[0].status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "This cricket ground is currently inactive.",
      });
    }

    /*
     * If date is provided:
     * Check whether this slot already has
     * Pending Approval / Confirmed booking.
     */
    const [slots] = await db.run(operations.readCricketSlots1, [date || null, groundId]);
    return res.status(200).json({
      success: true,
      ground: groundRows[0],
      booking_date: date || null,
      slots,
    });
  } catch (error) {
    console.error("Student Cricket Slots Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch cricket slots.",
      error: error.message,
    });
  }
};

// =====================================================
// GET SINGLE SLOT
// =====================================================

const getSlotById = async (req, res) => {
  try {
    const { slotId } = req.params;

    const [rows] = await db.run(operations.readCricketSlots2, [slotId]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Cricket slot not found.",
      });
    }

    if (rows[0].status !== "Active") {
      return res.status(400).json({
        success: false,
        message: "This slot is currently inactive.",
      });
    }

    if (rows[0].ground_capacity === null) {
      return res.status(200).json({
        success: true,
        slot: rows[0],
      });
    }

    return res.status(200).json({
      success: true,
      slot: rows[0],
    });
  } catch (error) {
    console.error("Student Cricket Slot Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch cricket slot.",
      error: error.message,
    });
  }
};

// =====================================================
// CREATE CRICKET BOOKING
// =====================================================

const createBooking = async (req, res) => {
  let connection;

  try {
    const studentId = Number(req.user.id);

    const { ground_id, slot_id, booking_date, players = [] } = req.body;

    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (!ground_id || !slot_id || !booking_date) {
      return res.status(400).json({
        success: false,
        message: "Ground, slot and booking date are required.",
      });
    }

    if (!Array.isArray(players) || players.length === 0) {
      return res.status(400).json({
        success: false,
        message: "At least one player is required.",
      });
    }

    connection = await db.getConnection();

    await connection.beginTransaction();

    // -------------------------------------------------
    // CHECK STUDENT
    // -------------------------------------------------

    const [studentRows] = await connection.run(operations.readStudents24, [studentId]);

    if (studentRows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const student = studentRows[0];

    // -------------------------------------------------
    // CHECK GROUND + SLOT
    // -------------------------------------------------

    const [slotRows] = await connection.run(operations.readCricketSlots3, [slot_id, ground_id]);

    if (slotRows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Selected cricket slot not found.",
      });
    }

    const slot = slotRows[0];

    // -------------------------------------------------
    // CHECK PLAYER CAPACITY
    // -------------------------------------------------

    const capacity = Number(slot.capacity || 0);

    if (capacity > 0 && players.length > capacity) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: `Maximum ${capacity} students are allowed for this cricket box.`,
      });
    }

    if (slot.slot_status !== "Active" || slot.ground_status !== "Active") {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Selected cricket slot is not available.",
      });
    }

    // -------------------------------------------------
    // DATE VALIDATION
    // -------------------------------------------------

    const selectedDate = new Date(`${booking_date}T00:00:00`);
    const today = new Date();

    today.setHours(0, 0, 0, 0);

    if (Number.isNaN(selectedDate.getTime()) || selectedDate < today) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "Booking date must be today or a future date.",
      });
    }

    // -------------------------------------------------
    // CHECK EXISTING BOOKING FOR SAME SLOT
    // -------------------------------------------------

    const [existingBookings] = await connection.run(operations.readCricketBookings14, [
      ground_id,
      booking_date,
      slot.start_time,
      slot.end_time,
    ]);

    if (existingBookings.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "This slot is already booked for the selected date.",
      });
    }

    // -------------------------------------------------
    // PREVENT STUDENT DOUBLE BOOKING
    // -------------------------------------------------

    const [studentExistingBooking] = await connection.run(operations.readCricketBookings15, [
      studentId,
      booking_date,
      slot.start_time,
      slot.end_time,
    ]);

    if (studentExistingBooking.length > 0) {
      await connection.rollback();

      return res.status(409).json({
        success: false,
        message: "You already have a booking for this time slot.",
      });
    }

    // -------------------------------------------------
    // TOTAL AMOUNT
    // -------------------------------------------------

    const totalAmount = Number(slot.price || 0);

    // -------------------------------------------------
    // CREATE BOOKING
    // -------------------------------------------------

    const [bookingResult] = await connection.run(operations.createCricketBookings1, [
      studentId,
      ground_id,
      booking_date,
      slot.start_time,
      slot.end_time,
      totalAmount,
    ]);

    const bookingId = bookingResult.insertId;

    // -------------------------------------------------
    // ADD BOOKING STUDENT AS FIRST PLAYER
    // -------------------------------------------------

    const mainStudentId = String(student.id);

    await connection.run(operations.createCricketBookingPlayers1, [
      bookingId,
      student.name,
      mainStudentId,
      student.mobile || null,
    ]);

    // -------------------------------------------------
    // ADD OTHER PLAYERS
    // -------------------------------------------------

    const addedPlayerIds = new Set();

    addedPlayerIds.add(mainStudentId);

    for (const player of players) {
      const playerName = String(player.student_name || "").trim();

      if (!playerName) {
        continue;
      }

      let playerId = player.student_id ? String(player.student_id).trim() : "";

      let playerMobile = player.mobile ? String(player.mobile).trim() : "";

      // -------------------------------------------------
      // STUDENT ID NOT PROVIDED
      // -------------------------------------------------

      if (!playerId) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: `Please select a valid student for "${playerName}". Student ID is required.`,
        });
      }

      // -------------------------------------------------
      // CHECK STUDENT EXISTS
      // -------------------------------------------------

      const [studentRows] = await connection.run(operations.readStudents25, [playerId]);

      if (studentRows.length === 0) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: `Student "${playerName}" was not found.`,
        });
      }

      const selectedStudent = studentRows[0];

      // -------------------------------------------------
      // DUPLICATE STUDENT CHECK
      // -------------------------------------------------

      if (addedPlayerIds.has(String(selectedStudent.id))) {
        await connection.rollback();

        return res.status(400).json({
          success: false,
          message: `${selectedStudent.name} is already added to this booking.`,
        });
      }

      // -------------------------------------------------
      // USE DATABASE STUDENT DETAILS
      // -------------------------------------------------

      playerId = String(selectedStudent.id);

      playerMobile = selectedStudent.mobile || playerMobile || null;

      // -------------------------------------------------
      // ADD PLAYER
      // -------------------------------------------------

      await connection.run(operations.createCricketBookingPlayers2, [
        bookingId,
        selectedStudent.name,
        playerId,
        playerMobile,
      ]);

      addedPlayerIds.add(playerId);
    }

    await connection.commit();

    return res.status(201).json({
      success: true,
      message: "Cricket booking created successfully.",
      booking: {
        id: bookingId,
        student_id: studentId,
        student_name: student.name,
        ground_id: Number(ground_id),
        ground_name: slot.ground_name,
        slot_id: Number(slot_id),
        slot_name: slot.slot_name,
        booking_date,
        start_time: slot.start_time,
        end_time: slot.end_time,
        total_amount: totalAmount,
        booking_status: "Pending Approval",
        payment_status: "Pending",
      },
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Cricket Booking Rollback Error:", rollbackError);
      }
    }

    console.error("Create Cricket Booking Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to create cricket booking.",
      error: error.message,
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// =====================================================
// GET MY BOOKINGS
// =====================================================

const getMyBookings = async (req, res) => {
  try {
    const studentId = Number(req.user.id);
    const caps = await getSchemaCapabilities();

    const [rows] = await db.run(operations.readCricketBookings16, [studentId]);

    const now = new Date();
    const total = rows.length;
    const bookings = rows.map((row, index) => {
      const lifecycle = evaluateBookingLifecycle(row, now);
      return {
        ...row,
        ...lifecycle,
        booking_number: total - index,
        verified_at: row.qr_verified_at || row.used_at || null,
      };
    });

    return res.status(200).json({
      success: true,
      bookings,
    });
  } catch (error) {
    console.error("Get My Cricket Bookings Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch your cricket bookings.",
      error: error.message,
    });
  }
};

// =====================================================
// GET MY BOOKING BY ID
// =====================================================

const getMyBookingById = async (req, res) => {
  try {
    const studentId = Number(req.user.id);
    const { id } = req.params;
    const caps = await getSchemaCapabilities();

    const [rows] = await db.run(operations.readCricketBookings17, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    if (Number(rows[0].student_id) !== studentId) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You are not authorized to view this booking.",
      });
    }

    const [players] = await db.run(operations.readCricketBookingPlayers3, [id]);

    const row = rows[0];
    const lifecycle = evaluateBookingLifecycle(
      {
        ...row,
        qr_status: row.stored_qr_status,
      },
      new Date(),
    );

    const bookingPayload = {
      ...row,
      ...lifecycle,
      verified_at: row.qr_verified_at || row.used_at || null,
    };
    delete bookingPayload.stored_qr_token;
    delete bookingPayload.stored_qr_status;

    const qrAllowed = row.booking_status === "Confirmed" && row.payment_status === "Paid";

    const qrPayload = qrAllowed
      ? {
          id: row.qr_id || null,
          booking_id: row.id,
          qr_state: lifecycle.qr_state,
          qr_status: lifecycle.qr_status_label,
          qr_token: lifecycle.qr_state === "ACTIVE" ? row.stored_qr_token || null : null,
          activates_at: lifecycle.activates_at,
          expires_at: lifecycle.expires_at,
          activates_at_label: lifecycle.activates_at_label,
          expires_at_label: lifecycle.expires_at_label,
          used_at: row.qr_verified_at || row.used_at || null,
          verified_by_name: row.verified_by_name || null,
          scan_count: row.scan_count || 0,
        }
      : null;

    return res.status(200).json({
      success: true,
      booking: bookingPayload,
      players,
      qr: qrPayload,
    });
  } catch (error) {
    console.error("Get My Cricket Booking Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch booking details.",
      error: error.message,
    });
  }
};

// =====================================================
// GET BOOKING PLAYERS
// =====================================================

const getBookingPlayers = async (req, res) => {
  try {
    const studentId = Number(req.user.id);
    const { id } = req.params;

    const [bookingRows] = await db.run(operations.readCricketBookings18, [id, studentId]);

    if (bookingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const [players] = await db.run(operations.readCricketBookingPlayers4, [id]);

    return res.status(200).json({
      success: true,
      players,
    });
  } catch (error) {
    console.error("Get Cricket Booking Players Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch booking players.",
      error: error.message,
    });
  }
};

// =====================================================
// GET BOOKING QR
// =====================================================

const getBookingQr = async (req, res) => {
  try {
    const studentId = Number(req.user.id);
    const { id } = req.params;
    const caps = await getSchemaCapabilities();

    const [rows] = await db.run(operations.readCricketBookings19, [id, studentId]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const row = rows[0];
    const qrAllowed = row.booking_status === "Confirmed" && row.payment_status === "Paid";

    if (!qrAllowed || !row.qr_id) {
      return res.status(200).json({
        success: true,
        qr: null,
      });
    }

    const lifecycle = evaluateBookingLifecycle(
      {
        ...row,
        qr_status: row.stored_qr_status,
      },
      new Date(),
    );

    return res.status(200).json({
      success: true,
      qr: {
        qr_id: row.qr_id,
        booking_id: row.booking_id,
        qr_state: lifecycle.qr_state,
        qr_status: lifecycle.qr_status_label,
        qr_token: lifecycle.qr_state === "ACTIVE" ? row.stored_qr_token || null : null,
        activates_at: lifecycle.activates_at,
        expires_at: lifecycle.expires_at,
        activates_at_label: lifecycle.activates_at_label,
        expires_at_label: lifecycle.expires_at_label,
        used_at: row.qr_verified_at || row.used_at || null,
        scan_count: row.scan_count || 0,
      },
    });
  } catch (error) {
    console.error("Get Cricket Booking QR Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch booking QR.",
      error: error.message,
    });
  }
};

// =====================================================
// SEARCH STUDENTS FOR CRICKET BOOKING
// =====================================================

const searchStudents = async (req, res) => {
  try {
    const { name } = req.query;

    if (!name || name.trim().length < 2) {
      return res.status(200).json({
        success: true,
        students: [],
      });
    }

    const searchName = `%${name.trim()}%`;

    const [students] = await db.run(operations.readStudents26, [searchName]);

    return res.status(200).json({
      success: true,
      students,
    });
  } catch (error) {
    console.error("Search Cricket Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to search students.",
      error: error.message,
    });
  }
};

// =====================================================
// CREATE RAZORPAY TEST ORDER
// =====================================================

const createPaymentOrder = async (req, res) => {
  try {
    const studentId = Number(req.user.id);
    const { id } = req.params;

    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Razorpay test keys are not configured on the server.",
      });
    }

    const [rows] = await db.run(operations.readCricketBookings20, [id, studentId]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const booking = rows[0];

    if (booking.booking_status !== "Confirmed") {
      return res.status(400).json({
        success: false,
        message: "Payment is available only after Rector approval.",
      });
    }

    if (booking.payment_status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "This booking has already been paid.",
      });
    }

    const amount = Number(booking.total_amount || 0);
    const amountInPaise = Math.round(amount * 100);

    if (!Number.isFinite(amountInPaise) || amountInPaise <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid booking amount.",
      });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `cricket_${booking.id}_${Date.now()}`,
      notes: {
        booking_id: String(booking.id),
        student_id: String(studentId),
      },
    });

    return res.status(200).json({
      success: true,
      key_id: process.env.RAZORPAY_KEY_ID,
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      booking_id: booking.id,
      student: {
        name: booking.student_name || "",
        email: booking.student_email || "",
        mobile: booking.student_mobile || "",
      },
    });
  } catch (error) {
    console.error("Create Razorpay Order Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create Razorpay payment order.",
      error: error.message,
    });
  }
};

// =====================================================
// VERIFY RAZORPAY PAYMENT
// =====================================================

const verifyPayment = async (req, res) => {
  let connection;

  try {
    const studentId = Number(req.user.id);
    const { id } = req.params;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment verification data is incomplete.",
      });
    }

    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({
        success: false,
        message: "Razorpay test keys are not configured on the server.",
      });
    }

    const [bookingRows] = await db.run(operations.readCricketBookings21, [id, studentId]);

    if (bookingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking not found.",
      });
    }

    const booking = bookingRows[0];

    if (booking.booking_status !== "Confirmed") {
      return res.status(400).json({
        success: false,
        message: "Payment is allowed only for Rector-approved bookings.",
      });
    }

    if (booking.payment_status === "Paid") {
      return res.status(200).json({
        success: true,
        message: "Payment is already completed.",
        payment_id: razorpay_payment_id,
      });
    }

    const razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });

    // Fetch the order from Razorpay so the server verifies the order
    // amount/receipt instead of trusting client-supplied amount data.
    const order = await razorpay.orders.fetch(razorpay_order_id);
    const expectedAmount = Math.round(Number(booking.total_amount || 0) * 100);

    if (
      !order ||
      order.id !== razorpay_order_id ||
      order.currency !== "INR" ||
      Number(order.amount) !== expectedAmount ||
      !String(order.receipt || "").startsWith(`cricket_${booking.id}_`)
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay order verification failed.",
      });
    }

    const generatedSignature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${order.id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({
        success: false,
        message: "Invalid Razorpay payment signature.",
      });
    }

    const payment = await razorpay.payments.fetch(razorpay_payment_id);

    if (
      !payment ||
      payment.id !== razorpay_payment_id ||
      payment.order_id !== order.id ||
      Number(payment.amount) !== expectedAmount ||
      payment.currency !== "INR"
    ) {
      return res.status(400).json({
        success: false,
        message: "Razorpay payment details do not match this booking.",
      });
    }

    if (payment.status !== "captured") {
      return res.status(400).json({
        success: false,
        message: `Payment is not captured yet. Current status: ${payment.status || "unknown"}.`,
      });
    }

    connection = await db.getConnection();
    await connection.beginTransaction();

    const [existingPayment] = await connection.run(operations.readCricketPayments1, [booking.id]);

    if (existingPayment.length > 0) {
      await connection.run(operations.updateCricketPayments1, [
        studentId,
        Number(booking.total_amount),
        razorpay_payment_id,
        "Razorpay",
        booking.id,
      ]);
    } else {
      await connection.run(operations.createCricketPayments1, [
        booking.id,
        studentId,
        Number(booking.total_amount),
        payment.id,
      ]);
    }

    await connection.run(operations.updateCricketBookings4, [booking.id, studentId]);

    // =====================================================
    // CREATE / UPDATE BOOKING QR
    // ACTIVATION = START - 15 MIN, EXPIRY = END + 15 MIN (IST -> UTC)
    // =====================================================

    const caps = await getSchemaCapabilities();
    const slotWindow = computeSlotWindow({
      bookingDate: booking.booking_date,
      startTime: booking.start_time,
      endTime: booking.end_time,
    });

    const [existingQr] = await connection.run(operations.readCricketBookingQr2, [booking.id]);

    let qrToken =
      existingQr.length > 0 && existingQr[0].qr_token
        ? existingQr[0].qr_token
        : generateCricketQrToken(booking.id);
    const qrTokenHash = hashQrToken(qrToken);
    const expiresAtUtc = slotWindow?.expiresAtUtc || null;
    const activatesAtUtc = slotWindow?.activatesAtUtc || null;

    if (existingQr.length > 0) {
      if (caps.hasQrActivatesAt && caps.hasQrTokenHash) {
        await connection.run(operations.updateCricketBookingQr4, [
          qrTokenHash,
          activatesAtUtc,
          expiresAtUtc,
          booking.id,
        ]);
      } else {
        await connection.run(operations.updateCricketBookingQr5, [expiresAtUtc, booking.id]);
      }
    } else {
      if (caps.hasQrActivatesAt && caps.hasQrTokenHash) {
        await connection.run(operations.createCricketBookingQr1, [
          booking.id,
          qrToken,
          qrTokenHash,
          activatesAtUtc,
          expiresAtUtc,
        ]);
      } else {
        await connection.run(operations.createCricketBookingQr2, [booking.id, qrToken, expiresAtUtc]);
      }
    }

    await connection.commit();

    const lifecycle = evaluateBookingLifecycle(
      {
        ...booking,
        payment_status: "Paid",
        qr_status: "Active",
      },
      new Date(),
    );

    return res.status(200).json({
      success: true,
      message: "Payment verified successfully.",
      payment_id: razorpay_payment_id,
      payment_status: "Paid",
      qr: {
        booking_id: booking.id,
        qr_state: lifecycle.qr_state,
        qr_status: lifecycle.qr_status_label,
        qr_token: lifecycle.qr_state === "ACTIVE" ? qrToken : null,
        activates_at: lifecycle.activates_at,
        expires_at: lifecycle.expires_at,
      },
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch {}
    }
    console.error("Razorpay Payment Verification Error:", error);
    console.error(
      "Razorpay Verification Error Details:",
      error?.error?.description || error?.description || error?.message,
    );

    return res.status(500).json({
      success: false,
      message: "Payment verification failed.",
      error: error?.error?.description || error?.description || error?.message,
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
  getGrounds,
  getGroundSlots,
  getSlotById,
  createBooking,
  getMyBookings,
  getMyBookingById,
  getBookingPlayers,
  getBookingQr,
  searchStudents,
  createPaymentOrder,
  verifyPayment,
};
