const { transporter } = require("./emailService");
const { generateQrPngBuffer } = require("../utils/qrCodeGenerator");
const {
    MAX_VISITOR_EXIT_LABEL,
    buildQrPayloadForMember,
    formatIstDateDisplay,
    formatIstTimeDisplay
} = require("../utils/visitorHelpers");

const escapeHtml = (value) =>
    String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

const sendIndividualVisitorApprovalEmail = async ({ request, member, student }) => {
    const passCode = member.pass_code || `${request.request_code}-0${member.visitor_number}`;
    const qrPayload = buildQrPayloadForMember(member);
    if (!qrPayload) {
        throw new Error("QR token is unavailable for this visitor pass.");
    }

    const smtpUser = process.env.BREVO_SMTP_USER || "";
    const smtpPass = String(process.env.BREVO_SMTP_PASS || "").replace(/\s/g, "");
    const fromEmail = process.env.BREVO_FROM_EMAIL || "";
    const fromName = process.env.BREVO_FROM_NAME || "Hostel Management System";

    if (!smtpUser || !smtpPass || !fromEmail) {
        throw new Error("Brevo SMTP credentials are not configured.");
    }

    const qrPngBuffer = generateQrPngBuffer(qrPayload, { scale: 8, margin: 4 });
    const cid = `visitor-qr-${passCode.replace(/[^A-Za-z0-9_-]/g, "")}@hms`;

    const visitDateStr = formatIstDateDisplay(request.visit_date);
    const entryStr = formatIstTimeDisplay(request.scheduled_entry_time);
    const exitStr = formatIstTimeDisplay(request.scheduled_exit_time);
    const roomStr = request.room_no
        ? `${request.room_no}${request.block ? ` (Block ${request.block})` : ""}`
        : "Not Allocated";

    const safeVisitorName = escapeHtml(member.full_name);
    const safeRelation = escapeHtml(member.relationship);
    const safePassCode = escapeHtml(passCode);
    const safeStudentName = escapeHtml(student.name || request.student_name);
    const safeHostel = escapeHtml(request.hostel_name || student.hostel || "Hostel");
    const safeRoom = escapeHtml(roomStr);
    const safePurpose = escapeHtml(request.purpose);

    const subject = `Visitor Pass Approved (${passCode}) — ${request.hostel_name || "Hostel"}`;

    const text = [
        `Dear ${member.full_name},`,
        "",
        `Your hostel visit request (${request.request_code}) has been APPROVED by the Rector.`,
        "",
        `Visitor Pass ID: ${passCode}`,
        `Visitor Name: ${member.full_name} (${member.relationship})`,
        `Student Name: ${student.name || request.student_name}`,
        `Hostel & Room Number: ${request.hostel_name || "Hostel"} · ${roomStr}`,
        `Scheduled Entry: ${visitDateStr}, ${entryStr} IST`,
        `Scheduled Exit: ${visitDateStr}, ${exitStr} IST`,
        `Purpose of Visit: ${request.purpose}`,
        "",
        "SECURITY & VISITOR GUIDELINES:",
        `1. Maximum permitted visiting time is ${MAX_VISITOR_EXIT_LABEL} IST on the same day (${visitDateStr}).`,
        "2. Present your individual QR code shown in this email to Hostel Security for BOTH entry and exit.",
        "3. Carry an original Government Photo ID for gate verification.",
        `4. Entry is permitted only between ${entryStr} and ${exitStr} IST on ${visitDateStr}. Exits after ${exitStr} IST will be marked as Late Exit.`,
        "",
        `${safeHostel} — Hostel Management System`
    ].join("\n");

    const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Visitor Pass Approved — ${safePassCode}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:600px;background-color:#ffffff;border:1px solid #dce5ec;border-radius:16px;overflow:hidden;">
          <!-- Navy-to-Teal Email Header -->
          <tr>
            <td style="background-color:#0f172a;background:linear-gradient(135deg,#0f172a 0%,#0f766e 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#99f6e4;font-weight:700;">
                VISITOR PASS APPROVED
              </div>
              <h1 style="margin:6px 0 4px;font-size:22px;line-height:1.25;color:#ffffff;font-weight:700;">
                ${safeHostel}
              </h1>
              <div style="font-size:13px;color:#e2e8f0;line-height:1.4;">
                Visitor Pass ID: <strong style="color:#ffffff;">${safePassCode}</strong>
              </div>
            </td>
          </tr>

          <!-- Confirmation Message -->
          <tr>
            <td style="padding:26px 28px 16px;">
              <p style="margin:0 0 12px;font-size:15px;line-height:1.5;color:#0f172a;">
                Dear <strong>${safeVisitorName}</strong>,
              </p>
              <p style="margin:0;font-size:14px;line-height:1.65;color:#334155;">
                Your visit request submitted by <strong>${safeStudentName}</strong> has been <strong>approved</strong> by the Hostel Rector. Please present the individual QR pass below at the Hostel Security Gate during check-in and check-out.
              </p>
            </td>
          </tr>

          <!-- Embedded Individual QR Code -->
          <tr>
            <td style="padding:8px 28px 22px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#f8fafc;border:1px solid #cbd5e1;border-radius:14px;">
                <tr>
                  <td align="center" style="padding:22px 16px;">
                    <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#0f766e;text-transform:uppercase;margin-bottom:12px;">
                      INDIVIDUAL SECURITY QR CODE
                    </div>
                    <img
                      src="cid:${cid}"
                      alt="Visitor QR Pass ${safePassCode}"
                      width="200"
                      height="200"
                      style="display:block;margin:0 auto;width:200px;height:200px;max-width:100%;border:1px solid #e2e8f0;border-radius:10px;background-color:#ffffff;padding:8px;"
                    />
                    <div style="margin-top:12px;font-size:16px;font-weight:700;color:#0f172a;letter-spacing:0.6px;">
                      ${safePassCode}
                    </div>
                    <div style="margin-top:4px;font-size:12px;color:#64748b;">
                      Valid only on ${escapeHtml(visitDateStr)} between ${escapeHtml(entryStr)} and ${escapeHtml(exitStr)} IST
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Visit Summary Table -->
          <tr>
            <td style="padding:0 28px 22px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border-collapse:collapse;font-size:13.5px;">
                <tr>
                  <td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e2e8f0;width:44%;">Visitor Name</td>
                  <td style="padding:9px 0;font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #e2e8f0;">${safeVisitorName} (${safeRelation})</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Student Name</td>
                  <td style="padding:9px 0;font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #e2e8f0;">${safeStudentName}</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Hostel &amp; Room Number</td>
                  <td style="padding:9px 0;font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #e2e8f0;">${safeHostel} · ${safeRoom}</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Scheduled Entry Date &amp; Time</td>
                  <td style="padding:9px 0;font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(visitDateStr)}, ${escapeHtml(entryStr)} IST</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Scheduled Exit Date &amp; Time</td>
                  <td style="padding:9px 0;font-weight:700;color:#0f172a;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(visitDateStr)}, ${escapeHtml(exitStr)} IST</td>
                </tr>
                <tr>
                  <td style="padding:9px 0;color:#64748b;vertical-align:top;">Purpose of Visit</td>
                  <td style="padding:9px 0;font-weight:600;color:#0f172a;text-align:right;">${safePurpose}</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Security & Visitor Guidelines -->
          <tr>
            <td style="padding:0 28px 26px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:#fffbeb;border:1px solid #fde68a;border-radius:10px;">
                <tr>
                  <td style="padding:14px 16px;font-size:12.5px;color:#92400e;line-height:1.65;">
                    <strong style="display:block;margin-bottom:4px;font-size:13px;">Security &amp; Visitor Guidelines</strong>
                    • Maximum permitted visiting time is <strong>${escapeHtml(MAX_VISITOR_EXIT_LABEL)}</strong> on the same calendar day (${escapeHtml(visitDateStr)}).<br />
                    • Carry a valid original Government Photo ID for gate inspection.<br />
                    • This QR code is strictly personal and must be scanned at Security for both entry and checkout.<br />
                    • Your QR code becomes permanently invalid after checkout or if entry is missed past <strong>${escapeHtml(exitStr)} IST</strong>.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:14px 28px;background-color:#f8fafc;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;line-height:1.4;">
              ${safeHostel} · Hostel Management System · Automated Visitor Notification
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim();

    // Embed ONLY inline CID QR image (no separate downloadable attachments or PDFs)
    const info = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to: member.email,
        subject,
        text,
        html,
        attachments: [
            {
                filename: `${passCode}-qr.png`,
                content: qrPngBuffer,
                contentType: "image/png",
                cid,
                contentDisposition: "inline"
            }
        ]
    });

    return {
        success: true,
        messageId: info.messageId
    };
};

module.exports = {
    sendIndividualVisitorApprovalEmail
};
