const operations = require("../operations/feeService");
const db = require("../config/database");
const { sendEmail } = require("./emailService");

// =======================================================================
// INITIALIZE FEE TABLES (SAFE & NON-DESTRUCTIVE)
// =======================================================================

async function initFeeTables() {
  await db.connect();
  if (process.env.SEED_DEMO_FEES !== "true") return;
  {
    // 10. Check if standard initial fee structure exists
    const [existing] = await db.run(operations.readFeeStructures6, []);
    if (existing.length === 0) {
      await db.run(operations.createFeeStructures2, []);

      await db.run(operations.createFeeStructureCharges3, []);
      console.log("✅ Standard Semester Fee Structure (₹45,000) seeded successfully.");
    }

    console.log("✅ Fees Module database tables verified & ready.");
  }
}

// IDENTIFIER GENERATORS
// =======================================================================

function generateInvoiceNumber(id) {
  const year = new Date().getFullYear();
  const padded = String(id || Math.floor(1000 + Math.random() * 9000)).padStart(5, "0");
  return `INV-${year}-${padded}`;
}

function generateReceiptNumber(id) {
  const year = new Date().getFullYear();
  const padded = String(id || Math.floor(1000 + Math.random() * 9000)).padStart(5, "0");
  return `RCP-${year}-${padded}`;
}

// =======================================================================
// AUDIT LOGGER
// =======================================================================

async function logFeeAudit({ action, entityType, entityId, performedBy = "Admin", details = {} }) {
  try {
    await db.run(operations.createFeeAuditLogs2, [
      action,
      entityType,
      entityId,
      performedBy,
      JSON.stringify(details),
    ]);
  } catch (err) {
    console.error("Fee Audit Log Error:", err.message);
  }
}

// =======================================================================
// RECEIPT HTML EMAIL BUILDER & SENDER
// =======================================================================

async function sendFeePaymentReceiptEmail({ student, invoice, payment, receiptNo, charges = [] }) {
  if (!student?.email) return { success: false, message: "No student email provided" };

  const formattedAmount = Number(payment.amount).toLocaleString("en-IN", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });

  const paymentDateFormatted = new Date(payment.payment_date || Date.now()).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  const chargeRowsHtml = charges
    .map(
      (c) => `
            <tr>
                <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #334155;">
                    ${c.charge_name}
                </td>
                <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #0f172a; text-align: right; font-weight: 600;">
                    ₹${Number(c.amount).toLocaleString("en-IN")}
                </td>
            </tr>`,
    )
    .join("");

  const emailHtml = `
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <title>Fee Payment Receipt</title>
    </head>
    <body style="font-family: Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width: 620px; margin: 0 auto; background-color: #ffffff; border-radius: 14px; overflow: hidden; box-shadow: 0 4px 18px rgba(15,23,42,0.08); border: 1px solid #e2e8f0;">
            <!-- Header -->
            <tr>
                <td style="background-color: #0f172a; padding: 28px 30px; text-align: center; color: #ffffff;">
                    <h1 style="margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 0.5px;">VIRTUOUS HOSTEL</h1>
                    <p style="margin: 6px 0 0; font-size: 13px; color: #94a3b8;">Hostel Fees Payment Receipt</p>
                </td>
            </tr>

            <!-- Status Banner -->
            <tr>
                <td style="background-color: #f0fdf4; padding: 14px 30px; border-bottom: 1px solid #bbf7d0; text-align: center;">
                    <span style="display: inline-block; background-color: #16a34a; color: #ffffff; font-size: 12px; font-weight: 700; padding: 4px 14px; border-radius: 20px; text-transform: uppercase;">Payment Verified • Paid</span>
                </td>
            </tr>

            <!-- Key Meta Details -->
            <tr>
                <td style="padding: 24px 30px;">
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 20px;">
                        <tr>
                            <td width="50%" style="font-size: 13px; color: #64748b; line-height: 1.6;">
                                <strong style="color: #0f172a; font-size: 15px;">${student.name || "Student"}</strong><br>
                                Student ID: #${student.id}<br>
                                Mobile: ${student.mobile || "—"}<br>
                                College: ${student.college || "—"} (${student.course || "—"})
                            </td>
                            <td width="50%" style="font-size: 13px; color: #64748b; line-height: 1.6; text-align: right;">
                                <strong>Receipt No:</strong> <span style="color: #0f766e; font-weight: 700;">${receiptNo}</span><br>
                                <strong>Invoice No:</strong> ${invoice.invoice_no}<br>
                                <strong>Semester:</strong> ${invoice.semester} (${invoice.academic_year})<br>
                                <strong>Date:</strong> ${paymentDateFormatted}
                            </td>
                        </tr>
                    </table>

                    <!-- Breakdown Table -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse; margin-bottom: 24px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
                        <thead>
                            <tr style="background-color: #f1f5f9;">
                                <th style="padding: 10px 14px; text-align: left; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; border-bottom: 1px solid #cbd5e1;">Particulars</th>
                                <th style="padding: 10px 14px; text-align: right; font-size: 12px; font-weight: 700; color: #475569; text-transform: uppercase; border-bottom: 1px solid #cbd5e1;">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${
                              chargeRowsHtml.length > 0
                                ? chargeRowsHtml
                                : `
                            <tr>
                                <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #334155;">Hostel Semester Fee</td>
                                <td style="padding: 10px 14px; border-bottom: 1px solid #e2e8f0; font-size: 14px; color: #0f172a; text-align: right; font-weight: 600;">₹${formattedAmount}</td>
                            </tr>
                            `
                            }
                            <tr style="background-color: #f8fafc;">
                                <td style="padding: 14px; font-size: 15px; font-weight: 800; color: #0f172a;">Total Amount Paid</td>
                                <td style="padding: 14px; font-size: 18px; font-weight: 800; color: #0f766e; text-align: right;">₹${formattedAmount}</td>
                            </tr>
                        </tbody>
                    </table>

                    <!-- Payment Details Card -->
                    <table width="100%" cellpadding="12" cellspacing="0" style="background-color: #f8fafc; border-radius: 8px; border: 1px dashed #cbd5e1; font-size: 12px; color: #475569; line-height: 1.7;">
                        <tr>
                            <td>
                                <strong>Payment Method:</strong> ${payment.payment_method || "Razorpay Test"}<br>
                                <strong>Razorpay Payment ID:</strong> ${payment.razorpay_payment_id || "N/A"}<br>
                                <strong>Razorpay Order ID:</strong> ${payment.razorpay_order_id || "N/A"}<br>
                                <strong>Remaining Balance:</strong> ₹${Number(invoice.balance_amount || 0).toLocaleString("en-IN")}
                            </td>
                        </tr>
                    </table>

                    <p style="margin: 24px 0 0; font-size: 12px; color: #94a3b8; text-align: center;">
                        This is an electronically generated receipt for your records. For questions, contact the Hostel Administration.
                    </p>
                </td>
            </tr>

            <!-- Footer -->
            <tr>
                <td style="background-color: #f1f5f9; padding: 16px 30px; text-align: center; font-size: 11px; color: #64748b; border-top: 1px solid #e2e8f0;">
                    © ${new Date().getFullYear()} Virtuous Hostel Management System. All rights reserved.
                </td>
            </tr>
        </table>
    </body>
    </html>
    `;

  try {
    const sendResult = await sendEmail({
      to: student.email,
      subject: `Receipt: Fee Payment Confirmed - ${invoice.semester} (${receiptNo})`,
      html: emailHtml,
      text: `Dear ${student.name}, your payment of ₹${formattedAmount} for ${invoice.semester} has been received. Receipt No: ${receiptNo}.`,
    });

    await db.run(operations.createFeeEmailLogs1, [
      receiptNo,
      student.id,
      student.email,
      sendResult.success ? "Sent" : "Failed",
      sendResult.message || null,
    ]);

    return sendResult;
  } catch (err) {
    console.error("Send Fee Receipt Email Error:", err.message);
    await db.run(operations.createFeeEmailLogs2, [receiptNo, student.id, student.email, err.message]);
    return { success: false, error: err.message };
  }
}

module.exports = {
  initFeeTables,
  generateInvoiceNumber,
  generateReceiptNumber,
  logFeeAudit,
  sendFeePaymentReceiptEmail,
};
