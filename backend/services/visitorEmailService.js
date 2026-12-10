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

    const subject = `Approved Hostel Visitor Pass (${passCode}) — ${request.hostel_name || "Hostel"}`;

    const text = [
        `Dear ${member.full_name},`,
        "",
        `Your hostel visit request (${request.request_code}) has been APPROVED by the Rector.`,
        "",
        `Individual Pass ID: ${passCode}`,
        `Visitor Name: ${member.full_name} (${member.relationship})`,
        `Visiting Student: ${student.name || request.student_name}`,
        `Hostel & Room: ${request.hostel_name} · ${roomStr}`,
        `Entry Date & Time: ${visitDateStr}, ${entryStr} IST`,
        `Exit Date & Time: ${visitDateStr}, ${exitStr} IST`,
        `QR Valid Until: ${visitDateStr}, ${exitStr} IST`,
        `Purpose: ${request.purpose}`,
        "",
        "IMPORTANT SECURITY INSTRUCTIONS:",
        `1. Maximum permitted visiting time is ${MAX_VISITOR_EXIT_LABEL} on the same calendar day (${visitDateStr}).`,
        "2. This QR code is strictly personal to you and must be presented at the Security Gate for BOTH Entry and Exit.",
        "3. Carry a valid original Government Photo ID for gate verification.",
        `4. Entry is only allowed between ${entryStr} and ${exitStr} IST on ${visitDateStr} (never after ${MAX_VISITOR_EXIT_LABEL}). Exits after ${exitStr} IST will be recorded as Late Exit.`,
        "",
        `${safeHostel} — Hostel Management System`
    ].join("\n");

    const html = `
    <div style="max-width:640px;margin:0 auto;font-family:Arial,Helvetica,sans-serif;background:#f1f5f9;padding:24px;">
      <div style="background:#ffffff;border:1px solid #dce5ec;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#0f172a,#0f766e);padding:24px 28px;color:#ffffff;">
          <div style="font-size:11px;letter-spacing:1.4px;text-transform:uppercase;color:#99f6e4;font-weight:700;">APPROVED VISITOR PASS</div>
          <h2 style="margin:6px 0 4px;font-size:22px;">${safeHostel}</h2>
          <div style="font-size:13px;color:#e2e8f0;">Pass ID: <strong>${safePassCode}</strong> · Request: ${escapeHtml(request.request_code)}</div>
        </div>
        <div style="padding:26px 28px;color:#0f172a;">
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">Dear <strong>${safeVisitorName}</strong>,</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
            Your hostel visit request submitted by <strong>${safeStudentName}</strong> has been approved. Present your individual QR pass below at the hostel security gate for check-in and check-out.
          </p>

          <div style="text-align:center;background:#f8fafc;border:1px solid #cbd5e1;border-radius:14px;padding:20px;margin-bottom:22px;">
            <div style="font-size:11px;font-weight:700;letter-spacing:1.2px;color:#0f766e;text-transform:uppercase;margin-bottom:10px;">
              INDIVIDUAL ENTRY &amp; EXIT QR CODE
            </div>
            <img src="cid:${cid}" alt="Visitor Pass QR Code ${safePassCode}" width="210" height="210" style="display:inline-block;border:1px solid #e2e8f0;border-radius:10px;background:#ffffff;padding:8px;" />
            <div style="margin-top:10px;font-size:16px;font-weight:800;color:#0f172a;letter-spacing:0.6px;">${safePassCode}</div>
            <div style="margin-top:4px;font-size:12px;color:#64748b;">Valid on ${escapeHtml(visitDateStr)} until ${escapeHtml(exitStr)} IST</div>
          </div>

          <table style="width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:20px;">
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Visitor Name</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${safeVisitorName} (${safeRelation})</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Student</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${safeStudentName}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Hostel &amp; Room</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${safeHostel} · ${safeRoom}</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Entry Date &amp; Time</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(visitDateStr)}, ${escapeHtml(entryStr)} IST</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;border-bottom:1px solid #e2e8f0;">Exit Date &amp; Time</td><td style="padding:8px 0;font-weight:700;text-align:right;border-bottom:1px solid #e2e8f0;">${escapeHtml(visitDateStr)}, ${escapeHtml(exitStr)} IST</td></tr>
            <tr><td style="padding:8px 0;color:#64748b;">Purpose</td><td style="padding:8px 0;font-weight:600;text-align:right;">${safePurpose}</td></tr>
          </table>

          <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:14px 16px;font-size:12.5px;color:#92400e;line-height:1.6;">
            <strong>Security &amp; Gate Guidelines:</strong><br/>
            • Maximum permitted visiting time is <strong>${escapeHtml(MAX_VISITOR_EXIT_LABEL)}</strong> on the same calendar day (${escapeHtml(visitDateStr)}).<br/>
            • Carry your original Government Photo ID.<br/>
            • Do not share this QR code with other visitors; each visitor has their own individual QR pass.<br/>
            • Entry is allowed only between <strong>${escapeHtml(entryStr)}</strong> and <strong>${escapeHtml(exitStr)} IST</strong>. Scan again upon leaving the hostel.
          </div>
        </div>
        <div style="padding:14px 28px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:11.5px;color:#64748b;">
          ${safeHostel} · Hostel Management System · Automated Visitor Pass Notification
        </div>
      </div>
    </div>
    `;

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
                cid
            },
            {
                filename: `${passCode}-visitor-pass-qr.png`,
                content: qrPngBuffer,
                contentType: "image/png"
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
