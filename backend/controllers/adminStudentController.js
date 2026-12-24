const bcrypt = require("bcryptjs");
const db = require("../config/records");
const {
  EMAIL_REGEX,
  assertSafeBodyStrings,
  normalizeOptionalString,
  validateDateOfBirth,
  validateGender,
  validateRelationship,
  validateOptionalMobile,
  validateAdmissionYear,
  validateCurrentSemester,
} = require("../utils/studentProfileValidation");

const STUDENT_SAFE_FIELDS =
  "id student_id name email mobile date_of_birth gender address college course admission_year current_semester hostel hostel_name hostel_fee parent_name parent_mobile parent_email guardian_relationship status admission_status photo created_at updated_at";

const formatAdminStudentRecord = (s) => {
  if (!s) return s;
  return {
    ...s,
    permanent_address: s.address ?? null,
    guardian_name: s.parent_name ?? null,
    guardian_mobile: s.parent_mobile ?? null,
    current_semester_label: s.current_semester ? `Semester ${s.current_semester}` : null,
  };
};

// =====================================================
// ADD STUDENT
// =====================================================

const addStudent = async (req, res) => {
  try {
    const safeErr = assertSafeBodyStrings(req.body, [
      "name",
      "email",
      "mobile",
      "password",
      "confirm_password",
      "date_of_birth",
      "gender",
      "address",
      "permanent_address",
      "college",
      "course",
      "admission_year",
      "current_semester",
      "hostel",
      "parent_name",
      "guardian_name",
      "parent_mobile",
      "guardian_mobile",
      "parent_email",
      "guardian_relationship",
    ]);
    if (safeErr) {
      return res.status(400).json({ success: false, message: safeErr });
    }

    const body = req.body || {};
    const name = String(body.name || "").replace(/\s+/g, " ").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const mobile = String(body.mobile || "").trim();
    const password = String(body.password || "");
    const confirmPassword = String(body.confirm_password || "");
    const parentEmail = String(body.parent_email || "").trim().toLowerCase();
    const college = String(body.college || "").trim();
    const course = String(body.course || "").trim();
    const hostel = String(body.hostel || "").trim();

    if (!name || !email || !mobile || !password || !confirmPassword || !parentEmail || !college || !course || !hostel) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Full name must be between 2 and 100 characters",
      });
    }

    if (password !== confirmPassword) {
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

    if (!EMAIL_REGEX.test(email) || !EMAIL_REGEX.test(parentEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const dobRes = validateDateOfBirth(body.date_of_birth);
    if (dobRes.error) return res.status(400).json({ success: false, message: dobRes.error });

    const genderRes = validateGender(body.gender);
    if (genderRes.error) return res.status(400).json({ success: false, message: genderRes.error });

    const admYearRes = validateAdmissionYear(body.admission_year);
    if (admYearRes.error) return res.status(400).json({ success: false, message: admYearRes.error });

    const semRes = validateCurrentSemester(body.current_semester);
    if (semRes.error) return res.status(400).json({ success: false, message: semRes.error });

    const parentMobRes = validateOptionalMobile(
      body.parent_mobile !== undefined ? body.parent_mobile : body.guardian_mobile,
      "Guardian mobile number",
    );
    if (parentMobRes.error) return res.status(400).json({ success: false, message: parentMobRes.error });

    const relRes = validateRelationship(body.guardian_relationship);
    if (relRes.error) return res.status(400).json({ success: false, message: relRes.error });

    const address = normalizeOptionalString(
      body.address !== undefined ? body.address : body.permanent_address,
    ) ?? null;
    const parentName = normalizeOptionalString(
      body.parent_name !== undefined ? body.parent_name : body.guardian_name,
    ) ?? null;

    const existingStudents = await db.find("students", { email }, "id");
    if (existingStudents.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Student with this email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const insertDoc = {
      name,
      email,
      mobile,
      password: hashedPassword,
      date_of_birth: dobRes.value ?? null,
      gender: genderRes.value ?? null,
      address,
      college,
      course,
      admission_year: admYearRes.value ?? null,
      current_semester: semRes.value ?? null,
      hostel,
      hostel_name: hostel,
      parent_name: parentName,
      parent_mobile: parentMobRes.value ?? null,
      parent_email: parentEmail,
      guardian_relationship: relRes.value ?? null,
      photo: req.file?.filename ?? null,
    };

    const result = await db.write("students", { insert: insertDoc });

    const { password: _pwd, ...safeStudent } = insertDoc;
    return res.status(201).json({
      success: true,
      message: "Student added successfully",
      student: formatAdminStudentRecord({
        id: result.insertId,
        ...safeStudent,
      }),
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
    const results = await db.find("students", {}, STUDENT_SAFE_FIELDS, 0);

    return res.status(200).json({
      success: true,
      students: results.map(formatAdminStudentRecord),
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

const { fetchEnrichedStudentProfile } = require("./studentController");

const getStudentById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!id || isNaN(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid student ID",
      });
    }

    const enriched = await fetchEnrichedStudentProfile(Number(id));

    if (!enriched) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    return res.status(200).json({
      success: true,
      student: formatAdminStudentRecord(enriched),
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

    const safeErr = assertSafeBodyStrings(req.body, [
      "name",
      "email",
      "mobile",
      "password",
      "confirm_password",
      "date_of_birth",
      "gender",
      "address",
      "permanent_address",
      "college",
      "course",
      "admission_year",
      "current_semester",
      "hostel",
      "parent_name",
      "guardian_name",
      "parent_mobile",
      "guardian_mobile",
      "parent_email",
      "guardian_relationship",
    ]);
    if (safeErr) {
      return res.status(400).json({ success: false, message: safeErr });
    }

    const existingRows = await db.find("students", { _id: Number(id) }, STUDENT_SAFE_FIELDS);
    if (existingRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }
    const current = existingRows[0];
    const body = req.body || {};

    const name = body.name !== undefined ? String(body.name).replace(/\s+/g, " ").trim() : current.name;
    const email = body.email !== undefined ? String(body.email).trim().toLowerCase() : String(current.email || "").trim().toLowerCase();
    const mobile = body.mobile !== undefined ? String(body.mobile).trim() : current.mobile;
    const parentEmail =
      body.parent_email !== undefined
        ? String(body.parent_email || "").trim().toLowerCase()
        : String(current.parent_email || "").trim().toLowerCase();
    const college = body.college !== undefined ? String(body.college).trim() : current.college;
    const course = body.course !== undefined ? String(body.course).trim() : current.course;
    const hostel = body.hostel !== undefined ? String(body.hostel).trim() : current.hostel;

    if (!name || !email || !mobile || !parentEmail || !college || !course || !hostel) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    if (name.length < 2 || name.length > 100) {
      return res.status(400).json({
        success: false,
        message: "Full name must be between 2 and 100 characters",
      });
    }

    if (!/^[0-9]{10}$/.test(mobile)) {
      return res.status(400).json({
        success: false,
        message: "Mobile number must contain exactly 10 digits",
      });
    }

    if (!EMAIL_REGEX.test(email) || !EMAIL_REGEX.test(parentEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid email address",
      });
    }

    const existingStudents = await db.find("students", { email, _id: { $ne: Number(id) } }, "id");
    if (existingStudents.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Another student already uses this email",
      });
    }

    const update = {
      name,
      email,
      mobile,
      parent_email: parentEmail,
      college,
      course,
      hostel,
      hostel_name: hostel,
    };

    if (Object.prototype.hasOwnProperty.call(body, "date_of_birth")) {
      const dobRes = validateDateOfBirth(body.date_of_birth);
      if (dobRes.error) return res.status(400).json({ success: false, message: dobRes.error });
      update.date_of_birth = dobRes.value;
    }

    if (Object.prototype.hasOwnProperty.call(body, "gender")) {
      const genderRes = validateGender(body.gender);
      if (genderRes.error) return res.status(400).json({ success: false, message: genderRes.error });
      update.gender = genderRes.value;
    }

    if (Object.prototype.hasOwnProperty.call(body, "address") || Object.prototype.hasOwnProperty.call(body, "permanent_address")) {
      update.address = normalizeOptionalString(body.address !== undefined ? body.address : body.permanent_address);
    }

    if (Object.prototype.hasOwnProperty.call(body, "admission_year")) {
      const admRes = validateAdmissionYear(body.admission_year);
      if (admRes.error) return res.status(400).json({ success: false, message: admRes.error });
      update.admission_year = admRes.value;
    }

    if (Object.prototype.hasOwnProperty.call(body, "current_semester")) {
      const semRes = validateCurrentSemester(body.current_semester);
      if (semRes.error) return res.status(400).json({ success: false, message: semRes.error });
      update.current_semester = semRes.value;
    }

    if (Object.prototype.hasOwnProperty.call(body, "parent_name") || Object.prototype.hasOwnProperty.call(body, "guardian_name")) {
      update.parent_name = normalizeOptionalString(body.parent_name !== undefined ? body.parent_name : body.guardian_name);
    }

    if (Object.prototype.hasOwnProperty.call(body, "parent_mobile") || Object.prototype.hasOwnProperty.call(body, "guardian_mobile")) {
      const pmRes = validateOptionalMobile(
        body.parent_mobile !== undefined ? body.parent_mobile : body.guardian_mobile,
        "Guardian mobile number",
      );
      if (pmRes.error) return res.status(400).json({ success: false, message: pmRes.error });
      update.parent_mobile = pmRes.value;
    }

    if (Object.prototype.hasOwnProperty.call(body, "guardian_relationship")) {
      const relRes = validateRelationship(body.guardian_relationship);
      if (relRes.error) return res.status(400).json({ success: false, message: relRes.error });
      update.guardian_relationship = relRes.value;
    }

    if (body.password !== undefined && String(body.password) !== "") {
      const pwd = String(body.password);
      if (pwd.length < 6) {
        return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
      }
      if (body.confirm_password !== undefined && pwd !== String(body.confirm_password)) {
        return res.status(400).json({ success: false, message: "Password and confirm password do not match" });
      }
      update.password = await bcrypt.hash(pwd, 10);
    }

    if (req.file) update.photo = req.file.filename;

    const result = await db.write("students", { id, update });
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found",
      });
    }

    const updatedRows = await db.find("students", { _id: Number(id) }, STUDENT_SAFE_FIELDS);
    return res.status(200).json({
      success: true,
      message: "Student updated successfully",
      student: formatAdminStudentRecord(updatedRows[0]),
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
