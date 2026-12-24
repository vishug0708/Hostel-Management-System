const operations = require("../operations/adminFeeController");
const db = require("../config/database");
const { generateInvoiceNumber, logFeeAudit } = require("../services/feeService");

// =======================================================================
// A. FEES DASHBOARD
// =======================================================================

const getFeesDashboard = async (req, res) => {
  try {
    const { academic_year, semester } = req.query;

    let invoiceFilter = "all;";
    const invoiceParams = [];

    if (academic_year && academic_year !== "all") {
      invoiceFilter += "academic_year;";
      invoiceParams.push(academic_year);
    }

    if (semester && semester !== "all") {
      const semNum = parseInt(String(semester).replace(/\D/g, ""), 10);
      invoiceFilter += "semester_number;";
      invoiceParams.push(semNum || 1);
    }

    // 1. Total assigned fees and balances from fee_invoices (fallback to fees table if empty)
    const [invoiceStats] = await db.run(operations.readFeeInvoices3, invoiceParams, { flags: invoiceFilter });

    // 2. Monthly Collection (current month)
    const [monthlyResult] = await db.run(operations.readFeePayments3, []);

    // 3. Fallback check: if no fee_invoices exist yet, check legacy fees table
    let totalFees = Number(invoiceStats[0]?.total_assigned || 0);
    let collectedFees = Number(invoiceStats[0]?.total_collected || 0);
    let pendingFees = Number(invoiceStats[0]?.pending_fees || 0);
    let overdueFees = Number(invoiceStats[0]?.overdue_fees || 0);
    let paidStudents = Number(invoiceStats[0]?.paid_students_count || 0);
    let pendingStudents = Number(invoiceStats[0]?.pending_students_count || 0);

    const [studentCountResult] = await db.run(operations.readStudents3, []);
    const totalStudents = Number(studentCountResult[0]?.count || 0);

    if (Number(invoiceStats[0]?.total_invoices || 0) === 0) {
      // Use legacy tables calculation as fallback
      const [legacyStats] = await db.run(operations.readInfo1, []);
      totalFees = Number(legacyStats[0]?.legacyTotal || 0);
      collectedFees = Number(legacyStats[0]?.legacyCollected || 0);
      pendingFees = Math.max(totalFees - collectedFees, 0);
    }

    // 4. Semester Summary breakdown
    const [semesterSummary] = await db.run(operations.readFeeInvoices4, []);

    // 5. Recent Payments
    let [recentPayments] = await db.run(operations.readFeePayments4, []);

    // Fallback to legacy fees table if no fee_payments rows yet
    if (!recentPayments || recentPayments.length === 0) {
      const [legacyPayments] = await db.run(operations.readFees1, []);
      recentPayments = legacyPayments;
    }

    return res.status(200).json({
      success: true,
      stats: {
        totalFees,
        collectedFees,
        pendingFees,
        overdueFees,
        monthlyCollection: Number(monthlyResult[0]?.monthly_collected || 0),
        totalStudents,
        paidStudents,
        pendingStudents,
      },
      semesterSummary,
      recentPayments,
    });
  } catch (err) {
    console.error("Fees Dashboard Error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to load fees dashboard.",
      error: err.message,
    });
  }
};

// =======================================================================
// B. FEE STRUCTURE MANAGEMENT
// =======================================================================

const getFeeStructures = async (req, res) => {
  try {
    const [structures] = await db.run(operations.readFeeStructures1, []);

    for (const structure of structures) {
      const [charges] = await db.run(operations.readFeeStructureCharges1, [structure.id]);
      structure.charges = charges;
    }

    return res.status(200).json({
      success: true,
      structures,
    });
  } catch (err) {
    console.error("Get Fee Structures Error:", err);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch fee structures.",
      error: err.message,
    });
  }
};

const getFeeStructureById = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.run(operations.readFeeStructures2, [id]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Fee structure not found." });
    }

    const structure = rows[0];
    const [charges] = await db.run(operations.readFeeStructureCharges2, [id]);
    structure.charges = charges;

    return res.status(200).json({ success: true, structure });
  } catch (err) {
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch structure details.", error: err.message });
  }
};

const createFeeStructure = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { title, academic_year, semester, charges, description, is_active } = req.body;

    if (!title || !academic_year || !semester) {
      return res
        .status(400)
        .json({ success: false, message: "Title, academic year, and semester are required." });
    }

    if (!Array.isArray(charges) || charges.length === 0) {
      return res.status(400).json({ success: false, message: "At least one charge line item is required." });
    }

    let calculatedTotal = 0;
    for (const c of charges) {
      const amount = Number(c.amount || 0);
      if (amount < 0 || isNaN(amount)) {
        return res
          .status(400)
          .json({ success: false, message: `Invalid amount for charge '${c.charge_name}'.` });
      }
      if (c.is_active !== false && c.is_active !== 0) {
        calculatedTotal += amount;
      }
    }

    const semNumber = parseInt(String(semester).replace(/\D/g, ""), 10) || 1;
    const semTitle = `Semester ${semNumber}`;

    await connection.beginTransaction();

    const [insertResult] = await connection.run(operations.createFeeStructures1, [
      title.trim(),
      title.trim(),
      academic_year.trim(),
      semTitle,
      semNumber,
      calculatedTotal,
      is_active === false ? 0 : 1,
      is_active === false ? "inactive" : "active",
      description || null,
    ]);

    const structureId = insertResult.insertId;

    for (const c of charges) {
      await connection.run(operations.createFeeStructureCharges1, [
        structureId,
        c.charge_name.trim(),
        Number(c.amount || 0),
        c.is_active === false ? 0 : 1,
      ]);
    }

    await connection.commit();

    await logFeeAudit({
      action: "CREATE_FEE_STRUCTURE",
      entityType: "fee_structures",
      entityId: structureId,
      performedBy: req.user?.email || "Admin",
      details: { title, academic_year, semester, total_amount: calculatedTotal, charges_count: charges.length },
    });

    return res.status(201).json({
      success: true,
      message: "Fee structure created successfully.",
      structureId,
      total_amount: calculatedTotal,
    });
  } catch (err) {
    await connection.rollback();
    console.error("Create Fee Structure Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to create fee structure.", error: err.message });
  } finally {
    connection.release();
  }
};

const updateFeeStructure = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { id } = req.params;
    const { title, academic_year, semester, charges, description, is_active } = req.body;

    const [existing] = await connection.run(operations.readFeeStructures3, [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: "Fee structure not found." });
    }

    let calculatedTotal = 0;
    if (Array.isArray(charges)) {
      for (const c of charges) {
        const amount = Number(c.amount || 0);
        if (c.is_active !== false && c.is_active !== 0) {
          calculatedTotal += amount;
        }
      }
    }

    const semNumber = semester
      ? parseInt(String(semester).replace(/\D/g, ""), 10) || 1
      : existing[0].semester_number || 1;
    const semTitle = `Semester ${semNumber}`;

    await connection.beginTransaction();

    await connection.run(operations.updateFeeStructures1, [
      title ? title.trim() : existing[0].title || existing[0].structure_name,
      title ? title.trim() : existing[0].structure_name || existing[0].title,
      academic_year ? academic_year.trim() : existing[0].academic_year,
      semTitle,
      semNumber,
      calculatedTotal > 0 ? calculatedTotal : existing[0].total_amount,
      is_active !== undefined ? (is_active ? 1 : 0) : existing[0].is_active,
      is_active !== undefined ? (is_active ? "active" : "inactive") : existing[0].status || "active",
      description !== undefined ? description : existing[0].description,
      id,
    ]);

    if (Array.isArray(charges) && charges.length > 0) {
      await connection.run(operations.removeFeeStructureCharges1, [id]);
      for (const c of charges) {
        await connection.run(operations.createFeeStructureCharges2, [
          id,
          c.charge_name.trim(),
          Number(c.amount || 0),
          c.is_active === false ? 0 : 1,
        ]);
      }
    }

    await connection.commit();

    await logFeeAudit({
      action: "UPDATE_FEE_STRUCTURE",
      entityType: "fee_structures",
      entityId: id,
      performedBy: req.user?.email || "Admin",
      details: { title, total_amount: calculatedTotal },
    });

    return res.status(200).json({ success: true, message: "Fee structure updated successfully." });
  } catch (err) {
    await connection.rollback();
    console.error("Update Fee Structure Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update fee structure.", error: err.message });
  } finally {
    connection.release();
  }
};

const toggleFeeStructureStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const [rows] = await db.run(operations.readFeeStructures4, [id]);
    if (rows.length === 0) return res.status(404).json({ success: false, message: "Structure not found." });

    const newStatus = rows[0].is_active ? 0 : 1;
    await db.run(operations.updateFeeStructures2, [newStatus, id]);

    return res.status(200).json({
      success: true,
      message: `Fee structure marked as ${newStatus ? "Active" : "Inactive"}.`,
      is_active: newStatus,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to toggle status.", error: err.message });
  }
};

// =======================================================================
// C. STUDENT FEE ASSIGNMENT
// =======================================================================

const getEligibleStudents = async (req, res) => {
  try {
    const { academic_year, semester, search } = req.query;
    const semNumber = semester && semester !== "all" ? parseInt(String(semester).replace(/\D/g, ""), 10) : null;

    let query = "";

    const params = [];
    if (search) {
      query += "search;";
      const term = `%${search}%`;
      params.push(term, term, term, Number(search) || 0);
    }

    const [students] = await db.run(operations.readStudents4, params, {
      flags: query,
      optYear: academic_year || null,
      optSem: semNumber || null,
    });

    return res.status(200).json({ success: true, students });
  } catch (err) {
    console.error("Get Eligible Students Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch eligible students.", error: err.message });
  }
};

const assignFeeStructure = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { fee_structure_id, student_ids, academic_year, semester, issue_date, due_date, remarks } = req.body;

    if (!fee_structure_id || !Array.isArray(student_ids) || student_ids.length === 0) {
      return res
        .status(400)
        .json({ success: false, message: "Fee structure and at least one student are required." });
    }

    if (!academic_year || !semester || !issue_date || !due_date) {
      return res
        .status(400)
        .json({ success: false, message: "Academic year, semester, issue date, and due date are required." });
    }

    // Fetch structure and charges
    const [structRows] = await connection.run(operations.readFeeStructures5, [fee_structure_id]);
    if (structRows.length === 0) {
      return res.status(404).json({ success: false, message: "Selected fee structure does not exist." });
    }
    const structure = structRows[0];

    const [charges] = await connection.run(operations.readFeeStructureCharges3, [fee_structure_id]);

    if (charges.length === 0) {
      return res.status(400).json({ success: false, message: "Selected fee structure has no active charges." });
    }

    const totalAmount = charges.reduce((sum, c) => sum + Number(c.amount || 0), 0);

    const semNumber = parseInt(String(semester).replace(/\D/g, ""), 10) || 1;
    const semTitle = `Semester ${semNumber}`;

    // Check for duplicates
    const [duplicates] = await connection.run(operations.readFeeInvoices5, [
      student_ids,
      academic_year,
      semNumber,
    ]);

    if (duplicates.length > 0) {
      const names = duplicates.map((d) => `${d.name} (${d.invoice_no})`).join(", ");
      return res.status(409).json({
        success: false,
        message: `The following students already have an invoice for ${semester} (${academic_year}): ${names}. Cancel or revise their existing invoice first.`,
      });
    }

    await connection.beginTransaction();

    const createdInvoices = [];

    for (const studentId of student_ids) {
      let assignmentId = null;
      try {
        const [assignRes] = await connection.run(operations.createStudentFeeAssignments1, [
          studentId,
          fee_structure_id,
          academic_year,
          semNumber,
          totalAmount,
        ]);
        assignmentId = assignRes.insertId;
      } catch (assignErr) {
        console.warn("student_fee_assignments sync notice:", assignErr.message);
      }

      const tempNo = `TEMP-${Date.now()}-${studentId}`;
      const [insertRes] = await connection.run(operations.createFeeInvoices1, [
        tempNo,
        tempNo,
        studentId,
        fee_structure_id,
        assignmentId,
        academic_year,
        semTitle,
        semNumber,
        totalAmount,
        totalAmount,
        issue_date,
        due_date,
        remarks || null,
      ]);

      const invoiceId = insertRes.insertId;
      const finalInvoiceNo = generateInvoiceNumber(invoiceId);

      await connection.run(operations.updateFeeInvoices1, [finalInvoiceNo, finalInvoiceNo, invoiceId]);

      // Insert itemized charges
      for (const c of charges) {
        await connection.run(operations.createFeeInvoiceItems1, [
          invoiceId,
          c.charge_name,
          Number(c.amount || 0),
        ]);
      }

      // Sync with legacy fees table for backward compatibility
      await connection.run(operations.createFees1, [studentId, totalAmount, issue_date]);

      // Also update student's hostel_fee column for legacy dashboard displays
      await connection.run(operations.updateStudents3, [totalAmount, studentId]);

      createdInvoices.push({ invoiceId, invoiceNo: finalInvoiceNo, studentId, totalAmount });
    }

    await connection.commit();

    await logFeeAudit({
      action: "ASSIGN_FEE_STRUCTURE",
      entityType: "fee_invoices",
      entityId: null,
      performedBy: req.user?.email || "Admin",
      details: {
        fee_structure_id,
        students_count: student_ids.length,
        academic_year,
        semester,
        totalAmount,
      },
    });

    return res.status(201).json({
      success: true,
      message: `Successfully assigned fees and generated ${createdInvoices.length} invoices.`,
      count: createdInvoices.length,
      invoices: createdInvoices,
    });
  } catch (err) {
    await connection.rollback();
    console.error("Assign Fee Structure Error:", err);
    return res.status(500).json({ success: false, message: "Failed to assign fees.", error: err.message });
  } finally {
    connection.release();
  }
};

// =======================================================================
// D. INVOICE MANAGEMENT
// =======================================================================

const getInvoices = async (req, res) => {
  try {
    const { academic_year, semester, status, search, page = 1, limit = 50 } = req.query;

    let whereClause = "all_651;";
    const params = [];

    if (academic_year && academic_year !== "all") {
      whereClause += "academic_year_655;";
      params.push(academic_year);
    }

    if (semester && semester !== "all") {
      const semNum = parseInt(String(semester).replace(/\D/g, ""), 10);
      whereClause += "semester_number_661;";
      params.push(semNum || 1);
    }

    if (status && status !== "all") {
      whereClause += "status;";
      params.push(status);
    }

    if (search) {
      whereClause += "search_671;";
      const term = `%${search}%`;
      params.push(term, term, term, term, term);
    }

    const offset = (Number(page) - 1) * Number(limit);

    const [invoices] = await db.run(operations.readFeeInvoices6, [...params, Number(limit), Number(offset)], {
      flags: whereClause,
    });

    const [countResult] = await db.run(operations.readFeeInvoices7, params, { flags: whereClause });

    return res.status(200).json({
      success: true,
      invoices,
      total: countResult[0]?.total || 0,
      page: Number(page),
      limit: Number(limit),
    });
  } catch (err) {
    console.error("Get Invoices Error:", err);
    return res.status(500).json({ success: false, message: "Failed to fetch invoices.", error: err.message });
  }
};

const getInvoiceDetails = async (req, res) => {
  try {
    const { id } = req.params;

    const [invRows] = await db.run(operations.readFeeInvoices8, [id]);

    if (invRows.length === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found." });
    }

    const invoice = invRows[0];

    const [items] = await db.run(operations.readFeeInvoiceItems1, [id]);

    const [payments] = await db.run(operations.readFeePayments5, [id]);

    invoice.items = items;
    invoice.payments = payments;

    return res.status(200).json({ success: true, invoice });
  } catch (err) {
    console.error("Get Invoice Details Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch invoice details.", error: err.message });
  }
};

const reviseInvoice = async (req, res) => {
  const connection = await db.getConnection();
  try {
    const { id } = req.params;
    const { items, due_date, remarks } = req.body;

    const [invRows] = await connection.run(operations.readFeeInvoices9, [id]);
    if (invRows.length === 0) return res.status(404).json({ success: false, message: "Invoice not found." });

    const invoice = invRows[0];
    if (invoice.status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "Paid invoices cannot be revised. Historical financial integrity must be preserved.",
      });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: "At least one charge line item is required." });
    }

    const newTotal = items.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const newBalance = Math.max(newTotal - Number(invoice.paid_amount || 0), 0);
    const newStatus = newBalance === 0 ? "Paid" : Number(invoice.paid_amount) > 0 ? "Partially Paid" : "Unpaid";

    await connection.beginTransaction();

    await connection.run(operations.removeFeeInvoiceItems1, [id]);

    for (const item of items) {
      await connection.run(operations.createFeeInvoiceItems2, [
        id,
        item.charge_name.trim(),
        Number(item.amount || 0),
      ]);
    }

    await connection.run(operations.updateFeeInvoices2, [
      newTotal,
      newBalance,
      newStatus,
      due_date || null,
      remarks || null,
      id,
    ]);

    await connection.commit();

    await logFeeAudit({
      action: "REVISE_INVOICE",
      entityType: "fee_invoices",
      entityId: id,
      performedBy: req.user?.email || "Admin",
      details: { old_total: invoice.total_amount, new_total: newTotal, invoice_no: invoice.invoice_no },
    });

    return res.status(200).json({
      success: true,
      message: "Invoice revised successfully.",
      total_amount: newTotal,
      balance_amount: newBalance,
      status: newStatus,
    });
  } catch (err) {
    await connection.rollback();
    console.error("Revise Invoice Error:", err);
    return res.status(500).json({ success: false, message: "Failed to revise invoice.", error: err.message });
  } finally {
    connection.release();
  }
};

const cancelInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;

    const [invRows] = await db.run(operations.readFeeInvoices10, [id]);
    if (invRows.length === 0) return res.status(404).json({ success: false, message: "Invoice not found." });

    const invoice = invRows[0];
    if (invoice.status === "Paid" || Number(invoice.paid_amount || 0) > 0) {
      return res
        .status(400)
        .json({ success: false, message: "Cannot cancel an invoice with recorded payments." });
    }

    await db.run(operations.updateFeeInvoices3, [reason || "Cancelled by admin", id]);

    await logFeeAudit({
      action: "CANCEL_INVOICE",
      entityType: "fee_invoices",
      entityId: id,
      performedBy: req.user?.email || "Admin",
      details: { invoice_no: invoice.invoice_no, reason },
    });

    return res.status(200).json({ success: true, message: "Invoice cancelled successfully." });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to cancel invoice.", error: err.message });
  }
};

// =======================================================================
// E. STUDENT-SPECIFIC FEE DETAILS (Fixes 404 for StudentFeeDetails.jsx)
// =======================================================================

const getStudentFeeDetails = async (req, res) => {
  try {
    const { id } = req.params;

    const [students] = await db.run(operations.readStudents5, [id]);

    if (students.length === 0) {
      return res.status(404).json({ success: false, message: "Student not found." });
    }

    const student = students[0];

    // Fetch invoices
    const [invoices] = await db.run(operations.readFeeInvoices11, [id]);

    for (const inv of invoices) {
      const [items] = await db.run(operations.readFeeInvoiceItems2, [inv.id]);
      inv.items = items;
    }

    // Fetch payments
    const [payments] = await db.run(operations.readFeePayments6, [id]);

    // Calculate aggregate sums
    let totalFee = 0;
    let paidAmount = 0;
    let pendingAmount = 0;

    if (invoices.length > 0) {
      for (const inv of invoices) {
        if (inv.status !== "Cancelled") {
          totalFee += Number(inv.total_amount || 0);
          paidAmount += Number(inv.paid_amount || 0);
          pendingAmount += Number(inv.balance_amount || 0);
        }
      }
    } else {
      // Fallback to legacy
      totalFee = Number(student.hostel_fee || 0);
      paidAmount = payments.reduce((sum, p) => (p.status === "Success" ? sum + Number(p.amount) : sum), 0);
      pendingAmount = Math.max(totalFee - paidAmount, 0);
    }

    student.paid_amount = paidAmount;
    student.pending_amount = pendingAmount;
    student.total_fee = totalFee;

    return res.status(200).json({
      success: true,
      student,
      invoices,
      payments,
    });
  } catch (err) {
    console.error("Get Student Fee Details Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load student fee details.", error: err.message });
  }
};

// =======================================================================
// F. PAYMENT HISTORY
// =======================================================================

const getPaymentHistory = async (req, res) => {
  try {
    const { search, status } = req.query;

    let query = "";

    const params = [];

    if (status && status !== "all") {
      query += "status_1053;";
      params.push(status);
    }

    if (search) {
      query += "search_1058;";
      const term = `%${search}%`;
      params.push(term, term, term, term, term, term);
    }

    let [payments] = await db.run(operations.readFeePayments7, params, { flags: query });

    // Fallback to legacy payments if fee_payments is empty
    if (payments.length === 0) {
      const [legacy] = await db.run(operations.readFees2, []);
      payments = legacy;
    }

    return res.status(200).json({ success: true, payments });
  } catch (err) {
    console.error("Get Payment History Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load payment history.", error: err.message });
  }
};

// =======================================================================
// G. PENDING FEES
// =======================================================================

const getPendingFees = async (req, res) => {
  try {
    const { search, academic_year, semester } = req.query;

    let whereClause = "status_balance_amount;";
    const params = [];

    if (academic_year && academic_year !== "all") {
      whereClause += "academic_year_1107;";
      params.push(academic_year);
    }

    if (semester && semester !== "all") {
      const semNum = parseInt(String(semester).replace(/\D/g, ""), 10);
      whereClause += "semester_number_1113;";
      params.push(semNum || 1);
    }

    if (search) {
      whereClause += "search_1118;";
      const term = `%${search}%`;
      params.push(term, term, term, term, term);
    }

    let [pendingInvoices] = await db.run(operations.readFeeInvoices12, params, { flags: whereClause });

    // Fallback to legacy if no fee_invoices
    if (pendingInvoices.length === 0) {
      const [legacy] = await db.run(operations.readStudents6, []);
      pendingInvoices = legacy.map((s) => ({
        ...s,
        pending_amount: Math.max(Number(s.hostel_fee || 0) - Number(s.paid_amount || 0), 0),
      }));
    }

    return res.status(200).json({ success: true, students: pendingInvoices });
  } catch (err) {
    console.error("Get Pending Fees Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to load pending fees.", error: err.message });
  }
};

// =======================================================================
// H. FEE REPORTS & ANALYTICS
// =======================================================================

const getFeeReports = async (req, res) => {
  try {
    const { academic_year, semester, from_date, to_date } = req.query;

    let dateFilter = "";
    const dateParams = [];

    if (from_date && to_date) {
      dateFilter = "payment_date;";
      dateParams.push(from_date + " 00:00:00", to_date + " 23:59:59");
    }

    // 1. Overall stats
    const [overall] = await db.run(operations.readFeeInvoices13, []);

    // 2. Semester Wise collection
    const [semesterBreakdown] = await db.run(operations.readFeeInvoices14, []);

    // 3. Date-wise payments
    const [paymentsList] = await db.run(operations.readFeePayments8, dateParams, { flags: dateFilter });

    return res.status(200).json({
      success: true,
      report: {
        overall: overall[0] || {},
        semesterBreakdown,
        paymentsList,
      },
    });
  } catch (err) {
    console.error("Get Fee Reports Error:", err);
    return res.status(500).json({ success: false, message: "Failed to load fee reports.", error: err.message });
  }
};

// =======================================================================
// I. RECEIPT DETAILS
// =======================================================================

const getReceiptDetails = async (req, res) => {
  try {
    const { receiptNo } = req.params;

    const [receiptRows] = await db.run(operations.readFeeReceipts1, [receiptNo]);

    if (receiptRows.length === 0) {
      return res.status(404).json({ success: false, message: "Receipt not found." });
    }

    const receipt = receiptRows[0];

    const [items] = await db.run(operations.readFeeInvoiceItems3, [receiptNo]);

    receipt.items = items;

    return res.status(200).json({ success: true, receipt });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to fetch receipt.", error: err.message });
  }
};

module.exports = {
  getFeesDashboard,
  getFeeStructures,
  getFeeStructureById,
  createFeeStructure,
  updateFeeStructure,
  toggleFeeStructureStatus,
  getEligibleStudents,
  assignFeeStructure,
  getInvoices,
  getInvoiceDetails,
  reviseInvoice,
  cancelInvoice,
  getStudentFeeDetails,
  getPaymentHistory,
  getPendingFees,
  getFeeReports,
  getReceiptDetails,
};
