const { sendEmail } = require("./emailService");
const { formatIstDate, formatIstDateTime } = require("../utils/cancellationHelpers");

const escapeHtml = (str) =>
    String(str || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const sendParentCancellationOtpEmail = async ({
    studentName,
    parentEmail,
    hostelName,
    roomNo,
    block,
    expectedLeavingDate,
    cancellationReason,
    otp,
    expiresMinutes = 5
}) => {
    const leavingLabel = formatIstDate(expectedLeavingDate);
    const roomLabel = roomNo ? `Room ${roomNo}${block ? ` (Block ${block})` : ""}` : "Not Allocated";

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Hostel Cancellation Request — Parent Verification</title>
</head>
<body style="margin:0;padding:24px;background-color:#eff4f8;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe4ee;box-shadow:0 8px 24px rgba(15,23,42,0.07);">
    <tr>
      <td style="background:linear-gradient(135deg,#111827 0%,#0f766e 100%);padding:28px 28px;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#99f6e4;margin-bottom:6px;">
          HOSTEL MANAGEMENT SYSTEM
        </div>
        <h1 style="margin:0;font-size:21px;font-weight:700;line-height:1.3;">
          Hostel Cancellation Request — Parent Verification
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;">
        <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#334155;">
          Dear Parent / Guardian,
        </p>
        <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#334155;">
          A hostel admission cancellation request has been initiated for your ward. Please verify the details below and share the verification OTP only if you authorize this cancellation.
        </p>

        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:20px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;width:42%;">Student Name</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(studentName)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Hostel</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(hostelName || "Hostel")}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Room Number</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(roomLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Expected Leaving Date</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(leavingLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;font-size:13px;color:#64748b;vertical-align:top;">Cancellation Reason</td>
            <td style="padding:10px 14px;font-size:13.5px;color:#0f172a;line-height:1.5;">${escapeHtml(cancellationReason)}</td>
          </tr>
        </table>

        <div style="text-align:center;background:#f0fdfa;border:1px solid #99f6e4;border-radius:12px;padding:20px;margin-bottom:18px;">
          <div style="font-size:11.5px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:#0f766e;margin-bottom:8px;">
            ONE-TIME VERIFICATION CODE
          </div>
          <div style="font-size:32px;font-weight:800;letter-spacing:8px;color:#111827;font-family:'Courier New',monospace;">
            ${escapeHtml(otp)}
          </div>
          <div style="font-size:12.5px;color:#475569;margin-top:8px;">
            This OTP expires in <strong>${expiresMinutes} minutes</strong>.
          </div>
        </div>

        <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#92400e;line-height:1.55;">
          <strong>Security Warning:</strong> Do not share this OTP with anyone unless you explicitly approve and authorize this hostel admission cancellation request for ${escapeHtml(studentName)}.
        </div>
      </td>
    </tr>
    <tr>
      <td style="background:#f8fafc;padding:14px 28px;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;text-align:center;">
        © ${new Date().getFullYear()} ${escapeHtml(hostelName || "Hostel Management System")} · Official Verification Notice
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = `Hostel Cancellation Request — Parent Verification
Student: ${studentName}
Hostel: ${hostelName || "Hostel"}
Room: ${roomLabel}
Expected Leaving Date: ${leavingLabel}
Reason: ${cancellationReason}
Verification OTP: ${otp} (Valid for ${expiresMinutes} minutes)
Warning: Do not share this OTP unless you authorize this hostel cancellation.`;

    return sendEmail({
        to: parentEmail,
        subject: "Hostel Cancellation Request — Parent Verification",
        html,
        text
    });
};

const sendFinalApprovalCheckoutEmail = async ({
    studentName,
    studentEmail,
    cancellationCode,
    hostelName,
    roomNo,
    expectedLeavingDate,
    passCode,
    approvedRefundAmount
}) => {
    if (!studentEmail) return { success: false, message: "No student email available." };

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Final Hostel Checkout Approved</title>
</head>
<body style="margin:0;padding:24px;background-color:#eff4f8;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe4ee;">
    <tr>
      <td style="background:linear-gradient(135deg,#111827 0%,#0f766e 100%);padding:26px 28px;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.3px;text-transform:uppercase;color:#99f6e4;margin-bottom:6px;">
          FINAL CHECKOUT PASS READY
        </div>
        <h1 style="margin:0;font-size:20px;font-weight:700;">
          Hostel Cancellation Approved for Final Checkout
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px;font-size:14px;color:#334155;line-height:1.6;">
        <p style="margin-top:0;">Dear <strong>${escapeHtml(studentName)}</strong>,</p>
        <p>
          Your hostel cancellation request <strong>${escapeHtml(cancellationCode)}</strong> has received financial clearance and Admin final approval. Your unique Final Checkout QR Pass (<strong>${escapeHtml(passCode)}</strong>) is now active on the Hostel Cancellation page.
        </p>
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;border-collapse:collapse;margin:16px 0;">
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;">Hostel &amp; Room</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:13px;">${escapeHtml(hostelName)}${roomNo ? ` · Room ${escapeHtml(roomNo)}` : ""}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:13px;">Expected Leaving Date</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-weight:700;color:#0f172a;font-size:13px;">${escapeHtml(formatIstDate(expectedLeavingDate))}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;color:#64748b;font-size:13px;">Approved Refund (Test Mode)</td>
            <td style="padding:10px 14px;font-weight:700;color:#0f766e;font-size:13.5px;">₹${Number(approvedRefundAmount || 0).toLocaleString("en-IN")}</td>
          </tr>
        </table>
        <p style="margin-bottom:0;font-size:13px;color:#475569;">
          Your student portal access is now limited to Hostel Cancellation tracking until checkout and refund settlement complete. Present your Final Checkout QR Pass to Hostel Security when leaving.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;

    return sendEmail({
        to: studentEmail,
        subject: `Final Checkout Pass Ready — ${cancellationCode}`,
        html,
        text: `Dear ${studentName}, your hostel cancellation ${cancellationCode} is approved for final checkout. Present Pass ${passCode} on the Hostel Cancellation page to Hostel Security.`
    });
};

const sendCompletionBestWishesEmail = async ({ requestRow, refundRows = [], student }) => {
    const recipientEmail = student?.email;
    if (!recipientEmail) {
        return { success: false, message: "Registered student email address is missing." };
    }

    const hostelName = requestRow.hostel_name || student?.hostel || "Virtuous Hostel";
    const roomLabel = requestRow.room_no
        ? `${requestRow.room_no}${requestRow.block ? ` (Block ${requestRow.block})` : ""}`
        : "N/A";
    const refundAmount = Number(requestRow.approved_refund_amount || 0);
    const isZeroRefund = refundAmount <= 0 || requestRow.refund_status === "Not Required";

    const successfulRefundIds = refundRows
        .filter((r) => r.refund_status === "Successful" && r.razorpay_refund_id)
        .map((r) => r.razorpay_refund_id);
    const refundRefLabel = successfulRefundIds.length > 0 ? successfulRefundIds.join(", ") : "N/A (No Refund Required)";

    const latestRefundCompletedAt = refundRows
        .filter((r) => r.refund_status === "Successful" && r.completed_at)
        .map((r) => r.completed_at)
        .sort()
        .pop();

    const refundCompletionDisplay = latestRefundCompletedAt
        ? formatIstDateTime(latestRefundCompletedAt)
        : formatIstDateTime(requestRow.finalized_at || new Date());

    const checkoutDisplay = formatIstDateTime(requestRow.actual_checkout_at || requestRow.finalized_at);

    const subject = isZeroRefund
        ? `Hostel Admission Cancellation Completed — ${requestRow.cancellation_code}`
        : `Hostel Cancellation & Refund Completed — ${requestRow.cancellation_code}`;

    const headlineText = isZeroRefund
        ? "Cancellation Completed Successfully"
        : "Refund Completed Successfully";

    const introText = isZeroRefund
        ? "Your hostel admission cancellation request has been successfully completed, including your room clearance, final checkout and financial settlement."
        : "Your hostel admission cancellation request has been successfully completed, including your room clearance, final checkout and refund settlement.";

    const refundStatusLabel = isZeroRefund ? "Not Required" : "Successful";

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:24px;background-color:#eff4f8;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #dbe4ee;box-shadow:0 8px 24px rgba(15,23,42,0.08);">
    <tr>
      <td style="background:linear-gradient(135deg,#111827 0%,#0f766e 100%);padding:30px 28px;color:#ffffff;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;color:#99f6e4;margin-bottom:6px;">
          HOSTEL MANAGEMENT SYSTEM · ${escapeHtml(hostelName.toUpperCase())}
        </div>
        <h1 style="margin:0;font-size:21px;font-weight:800;line-height:1.3;">
          Hostel Cancellation Completed
        </h1>
      </td>
    </tr>

    <tr>
      <td style="background:#f0fdf4;padding:14px 28px;border-bottom:1px solid #bbf7d0;text-align:center;">
        <span style="display:inline-block;width:24px;height:24px;line-height:24px;border-radius:999px;background:#16a34a;color:#ffffff;font-size:14px;font-weight:800;vertical-align:middle;margin-right:8px;">✓</span>
        <span style="font-size:15px;font-weight:800;color:#14532d;vertical-align:middle;">
          ${escapeHtml(headlineText)}
        </span>
        <div style="font-size:12px;color:#166534;margin-top:4px;">
          Hostel admission cancellation completed.
        </div>
      </td>
    </tr>

    <tr>
      <td style="padding:26px 28px;">
        <p style="margin:0 0 14px;font-size:14.5px;color:#0f172a;">
          Dear <strong>${escapeHtml(student.name || "Student")}</strong>,
        </p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.65;color:#334155;">
          ${escapeHtml(introText)}
        </p>

        <div style="font-size:13px;font-weight:800;letter-spacing:0.6px;text-transform:uppercase;color:#0f766e;margin-bottom:10px;">
          Cancellation Details
        </div>

        <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;margin-bottom:18px;">
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;width:44%;">Cancellation ID</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(requestRow.cancellation_code)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Hostel</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(hostelName)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Room Number</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13.5px;font-weight:700;color:#0f172a;">${escapeHtml(roomLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Refund Amount</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:14px;font-weight:800;color:#0f766e;">₹${refundAmount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
          </tr>
          ${!isZeroRefund ? `
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Refund Method</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#0f172a;">Razorpay</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Razorpay Refund Reference ID</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#0f172a;font-family:'Courier New',monospace;">${escapeHtml(refundRefLabel)}</td>
          </tr>
          ` : `
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Financial Clearance</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#0f766e;">Completed</td>
          </tr>
          `}
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Refund Status</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#0f766e;">${escapeHtml(refundStatusLabel)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">${isZeroRefund ? "Settlement Completion Date &amp; Time" : "Refund Completion Date &amp; Time"}</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(refundCompletionDisplay)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Final Checkout Date &amp; Time</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#0f172a;">${escapeHtml(checkoutDisplay)}</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#64748b;">Admission Status</td>
            <td style="padding:10px 14px;border-bottom:1px solid #e2e8f0;font-size:13px;font-weight:700;color:#b91c1c;">Cancelled</td>
          </tr>
          <tr>
            <td style="padding:10px 14px;font-size:13px;color:#64748b;">Portal Access</td>
            <td style="padding:10px 14px;font-size:13px;font-weight:700;color:#b91c1c;">Deactivated</td>
          </tr>
        </table>

        ${!isZeroRefund ? `
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#0f766e;margin-bottom:22px;font-weight:600;">
          This is a simulated refund. No real money has been transferred.
        </div>
        ` : `
        <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:12px 14px;font-size:12.5px;color:#475569;margin-bottom:22px;">
          Your financial settlement has been completed. No refund is applicable to your hostel cancellation.
        </div>
        `}

        <div style="border-top:1px solid #e2e8f0;padding-top:18px;">
          <h2 style="margin:0 0 10px;font-size:17px;color:#111827;">Best Wishes for Your Future!</h2>
          <p style="margin:0 0 10px;font-size:14px;line-height:1.65;color:#334155;">
            Thank you for being a part of <strong>${escapeHtml(hostelName)}</strong>. We hope your stay with us was comfortable and memorable.
          </p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.65;color:#334155;">
            We wish you continued success, happiness and wonderful opportunities in your future academic and professional journey.
          </p>
          <p style="margin:0;font-size:14px;line-height:1.6;color:#0f172a;">
            Warm Regards,<br /><br />
            <strong>Hostel Administration</strong><br />
            ${escapeHtml(hostelName)}<br />
            Hostel Management System
          </p>
        </div>
      </td>
    </tr>

    <tr>
      <td style="background:#f1f5f9;padding:14px 28px;border-top:1px solid #e2e8f0;text-align:center;font-size:11.5px;color:#64748b;">
        © ${new Date().getFullYear()} ${escapeHtml(hostelName)} · Hostel Management System
      </td>
    </tr>
  </table>
</body>
</html>`;

    return sendEmail({
        to: recipientEmail,
        subject,
        html,
        text: `Dear ${student.name}, your hostel admission cancellation (${requestRow.cancellation_code}) at ${hostelName} is completed. Admission Status: Cancelled. Portal Status: Deactivated.`
    });
};

module.exports = {
    sendParentCancellationOtpEmail,
    sendFinalApprovalCheckoutEmail,
    sendCompletionBestWishesEmail
};
