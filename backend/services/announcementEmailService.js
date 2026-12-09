const db = require("../config/database");
const { sendEmail } = require("./emailService");

const RETRY_DELAY_MINUTES = [5, 15, 60];
const SEND_THROTTLE_MS = 120;

const escapeHtml = (value) => {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
};

const formatISTDisplay = (isoOrDate) => {
    if (!isoOrDate) return "—";
    const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return String(isoOrDate);
    return d.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const getPriorityBadgeColors = (priority) => {
    switch (String(priority || "Normal")) {
        case "Urgent":
            return { bg: "#fee2e2", color: "#991b1b", border: "#fecaca" };
        case "Important":
            return { bg: "#fef3c7", color: "#92400e", border: "#fde68a" };
        default:
            return { bg: "#e2e8f0", color: "#334155", border: "#cbd5e1" };
    }
};

const getRoleAnnouncementUrl = (role, announcementId) => {
    const baseUrl = String(process.env.FRONTEND_URL || "http://localhost:5173").replace(/\/+$/, "");
    const normalizedRole = String(role || "student").toLowerCase();
    if (normalizedRole === "rector") {
        return `${baseUrl}/rector/announcements/view/${announcementId}`;
    }
    if (normalizedRole === "staff") {
        return `${baseUrl}/staff/announcements/view/${announcementId}`;
    }
    return `${baseUrl}/student/announcements/view/${announcementId}`;
};

const buildAnnouncementEmailHtml = ({ announcement, recipientRole, recipientName }) => {
    const badge = getPriorityBadgeColors(announcement.priority);
    const viewUrl = getRoleAnnouncementUrl(recipientRole, announcement.id);
    const safeTitle = escapeHtml(announcement.title);
    const safeCode = escapeHtml(announcement.announcement_code || `ANN-${announcement.id}`);
    const safeCategory = escapeHtml(announcement.category || "General");
    const safePriority = escapeHtml(announcement.priority || "Normal");
    const safeName = escapeHtml(recipientName || "Member");
    const safeDescription = escapeHtml(announcement.description || announcement.message || "")
        .replace(/\n/g, "<br/>");
    const publishedDisplay = escapeHtml(
        formatISTDisplay(announcement.published_at || new Date())
    );

    return `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>[Hostel Announcement] ${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:28px 14px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="background:#0f172a;padding:22px 26px;color:#ffffff;">
              <div style="font-size:11px;font-weight:700;letter-spacing:1.4px;color:#5eead4;text-transform:uppercase;">Hostel Management System</div>
              <div style="margin-top:6px;font-size:20px;font-weight:700;color:#ffffff;">Official Hostel Announcement</div>
            </td>
          </tr>
          <tr>
            <td style="padding:26px;">
              <p style="margin:0 0 14px;font-size:14px;color:#334155;">Dear ${safeName},</p>
              <div style="margin-bottom:14px;">
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#f0fdfa;border:1px solid #99f6e4;color:#0f766e;font-size:12px;font-weight:700;margin-right:6px;">${safeCode}</span>
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:#f8fafc;border:1px solid #cbd5e1;color:#334155;font-size:12px;font-weight:700;margin-right:6px;">${safeCategory}</span>
                <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${badge.bg};border:1px solid ${badge.border};color:${badge.color};font-size:12px;font-weight:700;">${safePriority} Priority</span>
              </div>
              <h1 style="margin:0 0 12px;font-size:21px;line-height:1.3;color:#0f172a;">${safeTitle}</h1>
              <div style="padding:16px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:14px;line-height:1.6;color:#334155;">
                ${safeDescription}
              </div>
              <p style="margin:16px 0 22px;font-size:13px;color:#64748b;">
                <strong>Published:</strong> ${publishedDisplay} (IST)
              </p>
              <table role="presentation" cellspacing="0" cellpadding="0">
                <tr>
                  <td style="border-radius:8px;background:#0f766e;">
                    <a href="${viewUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">
                      View Announcement
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:22px 0 0;font-size:13px;color:#64748b;">
                Note: Please sign in to the portal to view full notice details and restricted attachments.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:18px 26px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;line-height:1.5;">
              <strong style="color:#0f172a;">Hostel Administration</strong><br/>
              This is an automated email notification from the Hostel Management System. Please do not reply directly to this message.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `.trim();
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isValidEmailAddress = (email) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || "").trim());
};

const processPendingEmailJobs = async ({ announcementId = null, batchSize = 20 } = {}) => {
    const summary = {
        processed: 0,
        sent: 0,
        failed: 0,
        skipped: 0
    };

    try {
        const params = [];
        let filterSql = "";
        if (announcementId) {
            filterSql = "AND j.announcement_id = ?";
            params.push(Number(announcementId));
        }

        const [jobs] = await db.query(
            `SELECT
                j.id AS job_id,
                j.announcement_id,
                j.announcement_recipient_id,
                j.recipient_role,
                j.recipient_user_id,
                j.recipient_email,
                j.attempt_count,
                j.max_attempts,
                ar.recipient_name,
                a.announcement_code,
                a.title,
                COALESCE(a.description, a.message) AS description,
                a.category,
                a.priority,
                DATE_FORMAT(a.published_at, '%Y-%m-%dT%H:%i:%sZ') AS published_at
            FROM announcement_email_jobs j
            INNER JOIN announcement_recipients ar
                ON ar.id = j.announcement_recipient_id
            INNER JOIN announcements a
                ON a.id = j.announcement_id
            WHERE a.deleted_at IS NULL
              AND a.status = 'Published'
              AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())
              AND (
                  j.delivery_status = 'pending'
                  OR (
                      j.delivery_status = 'failed'
                      AND j.attempt_count < j.max_attempts
                      AND j.next_retry_at IS NOT NULL
                      AND j.next_retry_at <= UTC_TIMESTAMP()
                  )
              )
              ${filterSql}
            ORDER BY j.id ASC
            LIMIT ?`,
            [...params, Number(batchSize) || 20]
        );

        for (const job of jobs) {
            const [claimResult] = await db.query(
                `UPDATE announcement_email_jobs
                 SET delivery_status = 'processing',
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ?
                   AND delivery_status IN ('pending', 'failed')`,
                [job.job_id]
            );

            if (!claimResult.affectedRows) {
                continue;
            }

            summary.processed += 1;

            if (!isValidEmailAddress(job.recipient_email)) {
                await db.query(
                    `UPDATE announcement_email_jobs
                     SET delivery_status = 'skipped',
                         next_retry_at = NULL,
                         last_error = 'Missing or invalid recipient email address.'
                     WHERE id = ?`,
                    [job.job_id]
                );
                await db.query(
                    `UPDATE announcement_recipients
                     SET email_status = 'skipped'
                     WHERE id = ?`,
                    [job.announcement_recipient_id]
                );
                summary.skipped += 1;
                continue;
            }

            const html = buildAnnouncementEmailHtml({
                announcement: {
                    id: job.announcement_id,
                    announcement_code: job.announcement_code,
                    title: job.title,
                    description: job.description,
                    category: job.category,
                    priority: job.priority,
                    published_at: job.published_at
                },
                recipientRole: job.recipient_role,
                recipientName: job.recipient_name
            });

            const subject = `[Hostel Announcement] ${job.title}`;
            const plainText = `${job.title}\n\n${job.description || ""}\n\nView announcement: ${getRoleAnnouncementUrl(job.recipient_role, job.announcement_id)}`;

            const result = await sendEmail({
                to: String(job.recipient_email).trim(),
                subject,
                html,
                text: plainText
            });

            if (result.success) {
                await db.query(
                    `UPDATE announcement_email_jobs
                     SET delivery_status = 'sent',
                         attempt_count = attempt_count + 1,
                         sent_at = UTC_TIMESTAMP(),
                         next_retry_at = NULL,
                         provider_message_id = ?,
                         last_error = NULL
                     WHERE id = ?`,
                    [result.messageId || null, job.job_id]
                );
                await db.query(
                    `UPDATE announcement_recipients
                     SET email_status = 'sent',
                         email_sent_at = UTC_TIMESTAMP()
                     WHERE id = ?`,
                    [job.announcement_recipient_id]
                );
                summary.sent += 1;
            } else {
                const nextAttempt = Number(job.attempt_count || 0) + 1;
                const maxAttempts = Number(job.max_attempts || 3);
                const isPermanentConfigError =
                    String(result.message || "").includes("not configured") ||
                    String(result.message || "").includes("required");
                const canRetry = !isPermanentConfigError && nextAttempt < maxAttempts;
                const delayMinutes = RETRY_DELAY_MINUTES[Math.min(nextAttempt - 1, RETRY_DELAY_MINUTES.length - 1)] || 60;

                await db.query(
                    `UPDATE announcement_email_jobs
                     SET delivery_status = 'failed',
                         attempt_count = ?,
                         next_retry_at = ${canRetry ? `DATE_ADD(UTC_TIMESTAMP(), INTERVAL ${delayMinutes} MINUTE)` : "NULL"},
                         last_error = ?
                     WHERE id = ?`,
                    [nextAttempt, String(result.message || "Email delivery error.").slice(0, 1000), job.job_id]
                );
                await db.query(
                    `UPDATE announcement_recipients
                     SET email_status = 'failed'
                     WHERE id = ?`,
                    [job.announcement_recipient_id]
                );
                summary.failed += 1;
            }

            if (SEND_THROTTLE_MS > 0) {
                await sleep(SEND_THROTTLE_MS);
            }
        }
    } catch (error) {
        if (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR") {
            console.warn("Announcement email job table not yet migrated:", error.message);
        } else {
            console.error("Process Announcement Email Jobs Error:", error);
        }
    }

    return summary;
};

module.exports = {
    buildAnnouncementEmailHtml,
    getRoleAnnouncementUrl,
    isValidEmailAddress,
    processPendingEmailJobs
};
