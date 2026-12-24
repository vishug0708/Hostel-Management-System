const operations = require("../operations/adminRectorController");
const db = require("../config/database");
const bcrypt = require("bcryptjs");
const { syncEmployeeCurrentMonthSalary } = require("../services/salaryService");

const findRector = async (id) => {
  const [rows] = await db.run(operations.readRectors1, [id]);
  return rows[0] || null;
};

exports.getRectors = async (req, res) => {
  try {
    const [rectors] = await db.run(operations.readRectors2, []);
    res.json({ success: true, rectors });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch rectors.", error: error.message });
  }
};

exports.getRector = async (req, res) => {
  try {
    const rector = await findRector(req.params.id);
    if (!rector) return res.status(404).json({ success: false, message: "Rector not found." });
    delete rector.password;
    res.json({ success: true, rector });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to fetch rector.", error: error.message });
  }
};

exports.addRector = async (req, res) => {
  try {
    const { rector_id, name, email, phone, mobile, password, status, salary } = req.body;
    const cleanPhone = String(phone ?? mobile ?? "").trim();
    if (!rector_id || !name || !email || !password || salary === undefined || salary === "")
      return res
        .status(400)
        .json({ success: false, message: "Rector ID, name, email, password and salary are required." });
    const cleanRectorId = String(rector_id).trim();
    const cleanEmail = String(email).trim().toLowerCase();
    const cleanSalary = Number(salary);
    if (!Number.isFinite(cleanSalary) || cleanSalary < 0) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Salary must be a valid non-negative number.",
          errors: { salary: "Salary must be a valid non-negative number." },
        });
    }
    const [dup] = await db.run(operations.readRectors3, [cleanRectorId]);
    if (dup.length)
      return res
        .status(409)
        .json({
          success: false,
          message: "Rector ID already exists.",
          errors: { rector_id: "This Rector ID is already in use." },
        });
    const hashed = await bcrypt.hash(String(password), 10);
    const photo = req.file ? `rectors/${req.file.filename}` : null;
    const [result] = await db.run(operations.createRectors1, [
      cleanRectorId,
      String(name).trim(),
      cleanEmail,
      cleanPhone || null,
      hashed,
      String(status || "active").toLowerCase(),
      photo,
      cleanSalary,
    ]);
    await syncEmployeeCurrentMonthSalary(db, {
      personId: result.insertId,
      personType: "rector",
      salary: cleanSalary,
      status: String(status || "active").toLowerCase(),
    });
    res
      .status(201)
      .json({
        success: true,
        message: "Rector added successfully.",
        rector: await findRector(result.insertId),
      });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to add rector.", error: error.message });
  }
};

exports.updateRector = async (req, res) => {
  try {
    const old = await findRector(req.params.id);
    if (!old) return res.status(404).json({ success: false, message: "Rector not found." });
    const { rector_id, name, email, phone, mobile, password, status, salary } = req.body;
    const cleanPhone = String(phone ?? mobile ?? "").trim();
    const cleanRectorId = String(rector_id || "").trim();
    const cleanName = String(name || "").trim();
    const cleanEmail = String(email || "")
      .trim()
      .toLowerCase();
    if (!cleanRectorId || !cleanName || !cleanEmail || salary === undefined || salary === "") {
      return res
        .status(400)
        .json({ success: false, message: "Rector ID, name, email and salary are required." });
    }
    const cleanSalary = Number(salary);
    if (!Number.isFinite(cleanSalary) || cleanSalary < 0) {
      return res
        .status(400)
        .json({
          success: false,
          message: "Salary must be a valid non-negative number.",
          errors: { salary: "Salary must be a valid non-negative number." },
        });
    }
    const [dup] = await db.run(operations.readRectors4, [cleanRectorId, Number(req.params.id)]);
    if (dup.length)
      return res
        .status(409)
        .json({
          success: false,
          message: "Rector ID already exists.",
          errors: { rector_id: "This Rector ID is already in use." },
        });
    const hashed = password && String(password).trim() ? await bcrypt.hash(String(password), 10) : old.password;
    const photo = req.file ? `rectors/${req.file.filename}` : old.photo;
    await db.run(operations.updateRectors1, [
      cleanRectorId,
      cleanName,
      cleanEmail,
      cleanPhone || null,
      hashed,
      String(status || "active").toLowerCase(),
      photo,
      cleanSalary,
      req.params.id,
    ]);
    await syncEmployeeCurrentMonthSalary(db, {
      personId: Number(req.params.id),
      personType: "rector",
      salary: cleanSalary,
      status: String(status || "active").toLowerCase(),
    });
    res.json({
      success: true,
      message: "Rector updated successfully.",
      rector: await findRector(req.params.id),
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to update rector.", error: error.message });
  }
};

exports.updateRectorStatus = async (req, res) => {
  try {
    const rector = await findRector(req.params.id);
    if (!rector) return res.status(404).json({ success: false, message: "Rector not found." });
    const status = String(req.body.status || "").toLowerCase();
    if (!["active", "inactive"].includes(status))
      return res.status(400).json({ success: false, message: "Status must be active or inactive." });
    await db.run(operations.updateRectors2, [status, req.params.id]);
    res.json({ success: true, message: "Rector status updated.", rector: await findRector(req.params.id) });
  } catch (error) {
    res.status(500).json({ success: false, message: "Failed to update status.", error: error.message });
  }
};
