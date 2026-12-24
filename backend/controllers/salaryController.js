const operations = require("../operations/salaryController");
const db = require("../config/database");

// =====================================================
// CREATE SALARY
// =====================================================
const createSalary = async (req, res) => {
  try {
    const { person_id, person_type, salary_month, salary_year, monthly_salary, remarks } = req.body;

    if (
      !person_id ||
      !person_type ||
      !salary_month ||
      !salary_year ||
      monthly_salary === undefined ||
      monthly_salary === null ||
      monthly_salary === ""
    ) {
      return res.status(400).json({
        success: false,
        message: "All required salary fields are required.",
      });
    }

    if (!["staff", "rector"].includes(String(person_type).toLowerCase())) {
      return res.status(400).json({
        success: false,
        message: "Person type must be staff or rector.",
      });
    }

    const month = Number(salary_month);
    const year = Number(salary_year);
    const amount = Number(monthly_salary);

    if (month < 1 || month > 12) {
      return res.status(400).json({
        success: false,
        message: "Salary month must be between 1 and 12.",
      });
    }

    if (!Number.isInteger(year) || year < 2000) {
      return res.status(400).json({
        success: false,
        message: "Invalid salary year.",
      });
    }

    if (Number.isNaN(amount) || amount < 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid monthly salary.",
      });
    }

    const type = String(person_type).toLowerCase();

    // =================================================
    // CHECK PERSON
    // =================================================
    let personRows;

    if (type === "staff") {
      [personRows] = await db.run(operations.readStaff11, [person_id]);
    } else {
      [personRows] = await db.run(operations.readRectors14, [person_id]);
    }

    if (personRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: `${type === "staff" ? "Staff" : "Rector"} not found.`,
      });
    }

    const person = personRows[0];

    // =================================================
    // CHECK DUPLICATE MONTHLY SALARY
    // =================================================
    const [existing] = await db.run(operations.readSalary9, [person_id, type, month, year]);

    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Salary record for this month already exists.",
      });
    }

    // =================================================
    // CREATE SALARY
    // =================================================
    const [result] = await db.run(operations.createSalary1, [
      person_id,
      type,
      month,
      year,
      amount,
      remarks || null,
    ]);

    // =================================================
    // CREATE DUE NOTIFICATION
    // =================================================
    const monthName = new Date(year, month - 1, 1).toLocaleString("en-US", { month: "long" });

    const title = "Salary Due";

    const message = `Your ${monthName} ${year} salary is due.`;

    await db.run(operations.createSalaryNotifications1, [result.insertId, person_id, type, title, message]);

    return res.status(201).json({
      success: true,
      message: "Salary created successfully.",
      salary: {
        id: result.insertId,
        person_id,
        person_type: type,
        salary_month: month,
        salary_year: year,
        monthly_salary: amount,
        payment_status: "pending",
        person,
      },
    });
  } catch (error) {
    console.error("Create Salary Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while creating salary.",
      error: error.message,
    });
  }
};

// =====================================================
// GET ALL SALARIES
// =====================================================
const getAllSalaries = async (req, res) => {
  try {
    const { person_type, payment_status, salary_month, salary_year } = req.query;

    let activeFilters = "";

    const params = [];

    if (person_type) {
      activeFilters += "person_type;";
      params.push(person_type);
    }

    if (payment_status) {
      activeFilters += "payment_status;";
      params.push(payment_status);
    }

    if (salary_month) {
      activeFilters += "salary_month;";
      params.push(Number(salary_month));
    }

    if (salary_year) {
      activeFilters += "salary_year;";
      params.push(Number(salary_year));
    }

    const [rows] = await db.run(operations.readSalary10, params, { flags: activeFilters });

    return res.json({
      success: true,
      salaries: rows,
    });
  } catch (error) {
    console.error("Get Salaries Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching salaries.",
      error: error.message,
    });
  }
};

// =====================================================
// GET SINGLE SALARY
// =====================================================
const getSalary = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.run(operations.readSalary11, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Salary record not found.",
      });
    }

    return res.json({
      success: true,
      salary: rows[0],
    });
  } catch (error) {
    console.error("Get Salary Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching salary.",
      error: error.message,
    });
  }
};

// =====================================================
// MARK SALARY AS PAID
// =====================================================
const markSalaryPaid = async (req, res) => {
  try {
    const { id } = req.params;

    const {
      payment_date,
      payment_method,
      transaction_reference,
      razorpay_payout_id,
      razorpay_status,
      remarks,
    } = req.body;

    const [salaryRows] = await db.run(operations.readSalary12, [id]);

    if (salaryRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Salary record not found.",
      });
    }

    const salary = salaryRows[0];

    if (salary.payment_status === "paid") {
      return res.status(400).json({
        success: false,
        message: "Salary is already marked as paid.",
      });
    }

    const finalPaymentDate = payment_date || new Date().toISOString().slice(0, 10);

    await db.run(operations.updateSalary7, [
      finalPaymentDate,
      payment_method || null,
      transaction_reference || null,
      razorpay_payout_id || null,
      razorpay_status || null,
      remarks || salary.remarks || null,
      id,
    ]);

    // =================================================
    // PAID NOTIFICATION
    // =================================================
    const monthName = new Date(Number(salary.salary_year), Number(salary.salary_month) - 1, 1).toLocaleString(
      "en-US",
      { month: "long" },
    );

    await db.run(operations.createSalaryNotifications2, [
      salary.id,
      salary.person_id,
      salary.person_type,
      "Salary Paid",
      `Your ${monthName} ${salary.salary_year} salary has been paid.`,
    ]);

    const [updatedRows] = await db.run(operations.readSalary13, [id]);

    return res.json({
      success: true,
      message: "Salary marked as paid successfully.",
      salary: updatedRows[0],
    });
  } catch (error) {
    console.error("Mark Salary Paid Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while marking salary as paid.",
      error: error.message,
    });
  }
};

// =====================================================
// DELETE SALARY
// =====================================================
const deleteSalary = async (req, res) => {
  try {
    const { id } = req.params;

    const [rows] = await db.run(operations.readSalary14, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Salary record not found.",
      });
    }

    await db.run(operations.removeSalary1, [id]);

    return res.json({
      success: true,
      message: "Salary record deleted successfully.",
    });
  } catch (error) {
    console.error("Delete Salary Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while deleting salary.",
      error: error.message,
    });
  }
};

// =====================================================
// GET STAFF SALARY
// =====================================================
const getStaffSalaries = async (req, res) => {
  try {
    const { salary_month, salary_year, payment_status } = req.query;

    let activeFilters = "";

    const params = [];

    if (salary_month) {
      activeFilters += "salary_month_560;";
      params.push(Number(salary_month));
    }

    if (salary_year) {
      activeFilters += "salary_year_565;";
      params.push(Number(salary_year));
    }

    if (payment_status) {
      activeFilters += "payment_status_570;";
      params.push(payment_status);
    }

    const [rows] = await db.run(operations.readSalary15, params, { flags: activeFilters });

    return res.json({
      success: true,
      salaries: rows,
    });
  } catch (error) {
    console.error("Get Staff Salaries Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching staff salaries.",
      error: error.message,
    });
  }
};

// =====================================================
// GET RECTOR SALARY
// =====================================================
const getRectorSalaries = async (req, res) => {
  try {
    const { salary_month, salary_year, payment_status } = req.query;

    let activeFilters = "";

    const params = [];

    if (salary_month) {
      activeFilters += "salary_month_641;";
      params.push(Number(salary_month));
    }

    if (salary_year) {
      activeFilters += "salary_year_646;";
      params.push(Number(salary_year));
    }

    if (payment_status) {
      activeFilters += "payment_status_651;";
      params.push(payment_status);
    }

    const [rows] = await db.run(operations.readSalary16, params, { flags: activeFilters });

    return res.json({
      success: true,
      salaries: rows,
    });
  } catch (error) {
    console.error("Get Rector Salaries Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching rector salaries.",
      error: error.message,
    });
  }
};

// =====================================================
// GET PENDING SALARIES
// =====================================================
const getPendingSalaries = async (req, res) => {
  try {
    const { person_type, salary_month, salary_year } = req.query;

    let activeFilters = "";

    const params = [];

    if (person_type) {
      if (!["staff", "rector"].includes(person_type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid person type.",
        });
      }

      activeFilters += "person_type_737;";
      params.push(person_type);
    }

    if (salary_month) {
      activeFilters += "salary_month_742;";
      params.push(Number(salary_month));
    }

    if (salary_year) {
      activeFilters += "salary_year_747;";
      params.push(Number(salary_year));
    }

    const [rows] = await db.run(operations.readSalary17, params, { flags: activeFilters });

    return res.json({
      success: true,
      salaries: rows,
    });
  } catch (error) {
    console.error("Get Pending Salaries Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching pending salaries.",
      error: error.message,
    });
  }
};

// =====================================================
// GET PAYMENT HISTORY
// =====================================================
const getPaymentHistory = async (req, res) => {
  try {
    const { person_type, salary_month, salary_year, payment_method } = req.query;

    let activeFilters = "";

    const params = [];

    if (person_type) {
      if (!["staff", "rector"].includes(person_type)) {
        return res.status(400).json({
          success: false,
          message: "Invalid person type.",
        });
      }

      activeFilters += "person_type_837;";
      params.push(person_type);
    }

    if (salary_month) {
      activeFilters += "salary_month_842;";
      params.push(Number(salary_month));
    }

    if (salary_year) {
      activeFilters += "salary_year_847;";
      params.push(Number(salary_year));
    }

    if (payment_method) {
      activeFilters += "payment_method;";
      params.push(payment_method);
    }

    const [rows] = await db.run(operations.readSalary18, params, { flags: activeFilters });

    return res.json({
      success: true,
      salaries: rows,
    });
  } catch (error) {
    console.error("Get Payment History Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while fetching payment history.",
      error: error.message,
    });
  }
};

// =====================================================
// MONTHLY SALARY REPORT
// =====================================================
const getSalaryReport = async (req, res) => {
  try {
    const { salary_month, salary_year } = req.query;

    if (!salary_month || !salary_year) {
      return res.status(400).json({
        success: false,
        message: "Salary month and year are required.",
      });
    }

    const month = Number(salary_month);
    const year = Number(salary_year);

    if (month < 1 || month > 12) {
      return res.status(400).json({
        success: false,
        message: "Invalid salary month.",
      });
    }

    const [rows] = await db.run(operations.readSalary19, [month, year]);

    const [overallRows] = await db.run(operations.readSalary20, [month, year]);

    return res.json({
      success: true,
      month,
      year,
      report: rows,
      overall: overallRows[0],
    });
  } catch (error) {
    console.error("Salary Report Error:", error);

    return res.status(500).json({
      success: false,
      message: "Server error while generating salary report.",
      error: error.message,
    });
  }
};

// =====================================================
// EXPORT
// =====================================================
module.exports = {
  createSalary,
  getAllSalaries,
  getSalary,
  markSalaryPaid,
  deleteSalary,
  getStaffSalaries,
  getRectorSalaries,
  getPendingSalaries,
  getPaymentHistory,
  getSalaryReport,
};
