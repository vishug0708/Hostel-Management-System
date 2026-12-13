const axios = require("axios");
const nodemailer = require("nodemailer");

// ======================================================
// BREVO EMAIL CONFIGURATION (API + SMTP FALLBACK)
// ======================================================

const brevoApiKey = String(process.env.BREVO_API_KEY || "").trim();
const preferredTransport = String(process.env.BREVO_EMAIL_TRANSPORT || "").trim().toLowerCase();

const smtpHost =
    process.env.BREVO_SMTP_HOST ||
    "smtp-relay.brevo.com";

const smtpPort = Number(
    process.env.BREVO_SMTP_PORT ||
    2525
);

const smtpUser =
    process.env.BREVO_SMTP_USER ||
    "";

const smtpPass = String(
    process.env.BREVO_SMTP_PASS ||
    ""
).replace(/\s/g, "");

const fromEmail =
    process.env.BREVO_FROM_EMAIL ||
    "";

const fromName =
    process.env.BREVO_FROM_NAME ||
    "Hostel Management System";

// ======================================================
// NODEMAILER TRANSPORTER (SMTP FALLBACK)
// ======================================================

const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
    auth: {
        user: smtpUser,
        pass: smtpPass
    }
});

const sanitizeEmailError = (error) => {
    const status = error?.response?.status;
    const code = error?.code || error?.responseCode || (status ? `HTTP_${status}` : "EMAIL_DELIVERY_ERROR");
    const rawDetail =
        error?.response?.data?.message ||
        error?.response?.data?.code ||
        error?.message ||
        "Unknown email error";
    const safeDetail = String(rawDetail).replace(/xkeysib-[A-Za-z0-9_-]+/g, "[REDACTED]").slice(0, 220);
    return { code: String(code), detail: safeDetail };
};

const sendViaBrevoApi = async ({ to, subject, html, text }) => {
    const payload = {
        sender: {
            name: fromName,
            email: fromEmail
        },
        to: Array.isArray(to)
            ? to.map((email) => ({ email: String(email).trim() }))
            : [{ email: String(to).trim() }],
        subject,
        htmlContent: html
    };

    if (text) {
        payload.textContent = text;
    }

    const response = await axios.post("https://api.brevo.com/v3/smtp/email", payload, {
        headers: {
            "api-key": brevoApiKey,
            "Content-Type": "application/json",
            Accept: "application/json"
        },
        timeout: 20000
    });

    return {
        messageId: response?.data?.messageId || "brevo-api-accepted",
        transport: "brevo-api"
    };
};

const sendViaSmtp = async ({ to, subject, html, text }) => {
    const info = await transporter.sendMail({
        from: `"${fromName}" <${fromEmail}>`,
        to,
        subject,
        text,
        html
    });

    return {
        messageId: info.messageId,
        transport: "brevo-smtp"
    };
};

// ======================================================
// SEND EMAIL
// ======================================================

const sendEmail = async ({
    to,
    subject,
    html,
    text = ""
}) => {
    try {
        if (!to) {
            throw new Error("Recipient email is required.");
        }

        if (!fromEmail) {
            throw new Error("BREVO_FROM_EMAIL is not configured.");
        }

        const useApi = Boolean(brevoApiKey) && preferredTransport !== "smtp";
        const useSmtp = !useApi && Boolean(smtpUser && smtpPass);

        if (!useApi && !useSmtp) {
            throw new Error("Email provider credentials are not configured.");
        }

        const result = useApi
            ? await sendViaBrevoApi({ to, subject, html, text })
            : await sendViaSmtp({ to, subject, html, text });

        console.log(
            `✅ Brevo Email Sent (${result.transport}):`,
            result.messageId
        );

        return {
            success: true,
            messageId: result.messageId,
            transport: result.transport
        };
    } catch (error) {
        const sanitized = sanitizeEmailError(error);
        console.error(
            "❌ Brevo Email Error:",
            `${sanitized.code} — ${sanitized.detail}`
        );

        return {
            success: false,
            errorCode: sanitized.code,
            message: "Unable to send email at the moment. Please try again later."
        };
    }
};

module.exports = {
    transporter,
    sendEmail
};