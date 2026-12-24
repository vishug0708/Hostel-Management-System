const operations = require("../operations/studentFeeController");
const crypto = require("crypto");
const Razorpay = require("razorpay");
const db = require("../config/database");
const { generateReceiptNumber, sendFeePaymentReceiptEmail, logFeeAudit } = require("../services/feeService");

// =======================================================================
// GET STUDENT INVOICES
// =======================================================================

const getMyInvoices = async (req, res) => {
  try {
    const studentId = Number(req.user?.id);
    if (!studentId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    const [invoices] = await db.run(operations.readFeeInvoices17, [studentId]);

    for (const inv of invoices) {
      const [items] = await db.run(operations.readFeeInvoiceItems4, [inv.id]);
      inv.items = items;

      const [payments] = await db.run(operations.readFeePayments10, [inv.id]);
      inv.payments = payments;
    }

    // Aggregate summary
    const totalPayable = invoices.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);
    const totalPaid = invoices.reduce((sum, inv) => sum + Number(inv.paid_amount || 0), 0);
    const totalPending = invoices.reduce((sum, inv) => sum + Number(inv.balance_amount || 0), 0);

    return res.status(200).json({
      success: true,
      invoices,
      summary: {
        totalPayable,
        totalPaid,
        totalPending,
      },
    });
  } catch (err) {
    console.error("Get My Invoices Error:", err);
    return res.status(500).json({ success: false, message: "Failed to fetch invoices.", error: err.message });
  }
};

// =======================================================================
// CREATE RAZORPAY TEST ORDER
// =======================================================================

const createPaymentOrder = async (req, res) => {
  try {
    const studentId = Number(req.user?.id);
    const rawInvoiceId = req.params?.invoiceId || req.body?.invoice_id || req.body?.invoiceId;
    const invoiceId = Number(rawInvoiceId);

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    if (!rawInvoiceId || isNaN(invoiceId) || invoiceId <= 0) {
      return res.status(400).json({ success: false, message: "Valid invoice ID is required." });
    }

    const [invRows] = await db.run(operations.readFeeInvoices18, [invoiceId, studentId]);

    if (invRows.length === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found or unauthorized access." });
    }

    const invoice = invRows[0];

    if (invoice.status === "Paid" || Number(invoice.balance_amount || 0) <= 0) {
      return res.status(400).json({ success: false, message: "This invoice is already fully paid." });
    }

    if (invoice.status === "Cancelled") {
      return res.status(400).json({ success: false, message: "This invoice has been cancelled." });
    }

    const balanceAmount = Number(invoice.balance_amount);
    const amountInPaise = Math.round(balanceAmount * 100);

    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return res.status(500).json({
        success: false,
        message: "Razorpay test credentials are not configured on the server.",
      });
    }

    const razorpay = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });

    const order = await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: `fee_${invoice.id}_${Date.now()}`,
      notes: {
        student_id: String(studentId),
        invoice_id: String(invoice.id),
        invoice_no: String(invoice.invoice_no),
        semester: String(invoice.semester),
      },
    });

    // Insert pending payment attempt
    await db.run(operations.createFeePayments1, [invoice.id, studentId, balanceAmount, order.id]);

    return res.status(200).json({
      success: true,
      key: keyId,
      key_id: keyId,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
      },
      order_id: order.id,
      amount: order.amount,
      currency: order.currency,
      invoice_id: invoice.id,
      invoice_no: invoice.invoice_no,
      semester: invoice.semester,
      student: {
        name: invoice.student_name || "",
        email: invoice.student_email || "",
        mobile: invoice.student_mobile || "",
      },
    });
  } catch (err) {
    console.error("Create Fee Razorpay Order Error:", err);
    return res.status(500).json({
      success: false,
      message: "Unable to create payment order.",
      error: err.message,
    });
  }
};

// =======================================================================
// VERIFY RAZORPAY PAYMENT
// =======================================================================

const verifyPayment = async (req, res) => {
  let connection;
  try {
    const studentId = Number(req.user?.id);
    const rawInvoiceId = req.body?.invoice_id || req.body?.invoiceId || req.params?.invoiceId;
    const invoice_id = Number(rawInvoiceId);
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!studentId) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }

    if (!invoice_id || !razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ success: false, message: "Incomplete payment verification payload." });
    }

    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const keyId = process.env.RAZORPAY_KEY_ID;

    if (!keyId || !keySecret) {
      return res.status(500).json({ success: false, message: "Razorpay credentials missing." });
    }

    // Idempotency check: has this payment already been verified?
    const [existingPayment] = await db.run(operations.readFeePayments11, [razorpay_payment_id]);

    if (existingPayment.length > 0) {
      return res.status(200).json({
        success: true,
        message: "Payment is already verified.",
        receipt_no: existingPayment[0].receipt_no,
        receipt: {
          receipt_no: existingPayment[0].receipt_no,
          amount: existingPayment[0].amount,
          invoice_id: existingPayment[0].invoice_id,
        },
      });
    }

    // Fetch invoice
    const [invRows] = await db.run(operations.readFeeInvoices19, [invoice_id, studentId]);

    if (invRows.length === 0) {
      return res.status(404).json({ success: false, message: "Invoice not found or unauthorized access." });
    }

    const invoice = invRows[0];
    const expectedAmountInPaise = Math.round(Number(invoice.balance_amount) * 100);

    // Fetch order from Razorpay
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });
    const order = await razorpay.orders.fetch(razorpay_order_id);

    if (!order || order.id !== razorpay_order_id || order.currency !== "INR") {
      return res.status(400).json({ success: false, message: "Razorpay order mismatch." });
    }

    // Verify Signature
    const generatedSignature = crypto
      .createHmac("sha256", keySecret)
      .update(`${order.id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generatedSignature !== razorpay_signature) {
      return res.status(400).json({ success: false, message: "Invalid Razorpay payment signature." });
    }

    // Fetch payment entity from Razorpay
    const payment = await razorpay.payments.fetch(razorpay_payment_id);
    if (!payment || payment.id !== razorpay_payment_id || payment.status !== "captured") {
      return res.status(400).json({ success: false, message: "Payment has not been captured by Razorpay." });
    }

    const paidAmount = Number(payment.amount) / 100;
    const newPaidTotal = Number(invoice.paid_amount || 0) + paidAmount;
    const newBalance = Math.max(Number(invoice.total_amount) - newPaidTotal, 0);
    const newStatus = newBalance <= 0 ? "Paid" : "Partially Paid";

    // Begin DB Transaction
    connection = await db.getConnection();
    await connection.beginTransaction();

    // 1. Update or Insert fee_payments record
    const [updatePayResult] = await connection.run(operations.updateFeePayments1, [
      razorpay_signature,
      paidAmount,
      razorpay_order_id,
      studentId,
    ]);

    let paymentId;
    if (updatePayResult.affectedRows === 0) {
      const [newPay] = await connection.run(operations.createFeePayments2, [
        invoice.id,
        studentId,
        paidAmount,
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
      ]);
      paymentId = newPay.insertId;
    } else {
      const [payRow] = await connection.run(operations.readFeePayments12, [razorpay_order_id]);
      paymentId = payRow[0]?.id;
      await connection.run(operations.updateFeePayments2, [razorpay_payment_id, paymentId]);
    }

    // 2. Generate unique receipt number
    const receiptNo = generateReceiptNumber(paymentId);
    await connection.run(operations.updateFeePayments3, [receiptNo, paymentId]);

    // 3. Create fee_receipts entry
    await connection.run(operations.createFeeReceipts1, [
      receiptNo,
      paymentId,
      invoice.id,
      studentId,
      paidAmount,
    ]);

    // 4. Update Invoice Balance & Status
    await connection.run(operations.updateFeeInvoices4, [newPaidTotal, newBalance, newStatus, invoice.id]);

    // 5. Update legacy fees table
    await connection.run(operations.createFees2, [
      studentId,
      paidAmount,
      newStatus === "Paid" ? "Paid" : "Pending",
    ]);

    await connection.commit();

    // 6. Fetch items for email and dispatch confirmation
    const [chargeItems] = await db.run(operations.readFeeInvoiceItems5, [invoice.id]);

    sendFeePaymentReceiptEmail({
      student: invoice,
      invoice: { ...invoice, balance_amount: newBalance },
      payment: {
        amount: paidAmount,
        payment_method: "Razorpay Test",
        razorpay_payment_id,
        razorpay_order_id,
        payment_date: new Date(),
      },
      receiptNo,
      charges: chargeItems,
    }).catch((err) => console.error("Async Receipt Email Error:", err));

    await logFeeAudit({
      action: "ONLINE_FEE_PAYMENT_VERIFIED",
      entityType: "fee_payments",
      entityId: paymentId,
      performedBy: `Student #${studentId}`,
      details: { invoice_id: invoice.id, receiptNo, amount: paidAmount, razorpay_payment_id },
    });

    return res.status(200).json({
      success: true,
      message: "Payment successfully verified and receipt generated.",
      receipt_no: receiptNo,
      receipt: {
        receipt_no: receiptNo,
        amount: paidAmount,
        invoice_id: invoice.id,
      },
      status: newStatus,
      paid_amount: paidAmount,
      remaining_balance: newBalance,
    });
  } catch (err) {
    if (connection) await connection.rollback();
    console.error("Razorpay Fee Payment Verification Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Payment verification failed.", error: err.message });
  } finally {
    if (connection) connection.release();
  }
};

// =======================================================================
// GET SINGLE RECEIPT
// =======================================================================

const getMyReceipt = async (req, res) => {
  try {
    const studentId = Number(req.user?.id);
    const { receiptNo } = req.params;

    const [receiptRows] = await db.run(operations.readFeeReceipts3, [receiptNo, studentId]);

    if (receiptRows.length === 0) {
      return res.status(404).json({ success: false, message: "Receipt not found." });
    }

    const receipt = receiptRows[0];
    const [items] = await db.run(operations.readFeeInvoiceItems6, [receiptNo]);
    receipt.items = items;

    return res.status(200).json({ success: true, receipt });
  } catch (err) {
    return res.status(500).json({ success: false, message: "Failed to fetch receipt.", error: err.message });
  }
};

module.exports = {
  getMyInvoices,
  createPaymentOrder,
  verifyPayment,
  getMyReceipt,
};
