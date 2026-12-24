const bcrypt = require("bcryptjs");
const db = require("../config/records");

// =====================================================
// ADD STUDENT
// =====================================================

const addStudent = async (req, res) => {
  try {
    const { name, email, mobile, password, confirm_password, parent_email, college, course, hostel } = req.body;

    if (
      !name ||
      !email ||
      !mobile ||
      !password ||
      !confirm_password ||
      !parent_email ||
      !college ||
      !course ||
      !hostel
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    if (password !== confirm_password) {
      return res.status(400).json({
        success: false,
        message: "Password and confirm password do not match",
      });
    }

    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 6 characters",
      });
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        message: "Mobile number must contain exactly 10 digits",
      });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const existingStudents = await db.find("students", { email: String(email) }, "id");

    if (existingStudents.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Student with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await db.write("students", {
      insert: {
        name,
        email: String(email),
        mobile,
        password: hashedPassword,
        parent_email,
        college,
        course,
        hostel,
        photo: req.file?.filename ?? null,
      },
    });

    return res.status(201).json({
      success: true,
      message: "Student added successfully",
      student: {
        id: result.insertId,
        name,
        email,
        mobile,
        parent_email,
        college,
        course,
        hostel,
        photo: req.file ? req.file.filename : null,
      },
    });
  } catch (error) {
    console.error("Add Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error",
      error: error.message,
    });
  }
};

// =====================================================
// GET ALL STUDENTS
// =====================================================

const getStudents = async (req, res) => {
  try {
    const results = await db.find(
      "students",
      {},
      "id name email mobile parent_email college course hostel status admission_status photo",
      0,
    );

    return res.status(200).json({
      success: true,
      students: results,
    });
  } catch (error) {
    console.error("Get Students Database Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch students",
      error: error.message,
    });
  }
};

// =====================================================
// GET STUDENT BY ID
// =====================================================

const getStudentById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    const results = await db.find(
      "students",
      { _id: Number(id) },
      "id name email mobile parent_email college course hostel status admission_status photo hostel_fee",
    );

    if (results.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      student: results[0],
    });
  } catch (error) {
    console.error("Get Student By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch student",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE STUDENT
// =====================================================

const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    const { name, email, mobile, parent_email, college, course, hostel } = req.body;

    if (!name || !email || !mobile || !parent_email || !college || !course || !hostel) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    // =================================================
    // MOBILE VALIDATION
    // =================================================

    if (!/^[0-9]{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        message: "Mobile number must contain exactly 10 digits",
      });
    }

    // =================================================
    // EMAIL VALIDATION
    // =================================================

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    // =================================================
    // CHECK DUPLICATE EMAIL
    // =================================================

    const existingStudents = await db.find(
      "students",
      { email: String(email), _id: { $ne: Number(id) } },
      "id",
    );

    if (existingStudents.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Another student already uses this email",
      });
    }

    // =================================================
    // UPDATE STUDENT
    // =================================================

    const update = {
      name,
      email: String(email),
      mobile,
      parent_email,
      college,
      course,
      hostel,
    };
    if (req.file) update.photo = req.file.filename;
    const result = await db.write("students", { id, update });

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
    });
  } catch (error) {
    console.error("Update Student Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update student",
      error: error.message,
    });
  }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
  addStudent,
  getStudents,
  getStudentById,
  updateStudent,
};
