const crypto = require("crypto");
const db = require("../config/database");
const { publishAnnouncementInTx } = require("./announcementService");
const { processPendingEmailJobs } = require("./announcementEmailService");

let isCycleRunning = false;
let lastThrottleSyncMs = 0;

const runSchedulerCycle = async () => {
    if (isCycleRunning) {
        return { skipped: true, reason: "already_running" };
    }

    isCycleRunning = true;
    const summary = {
        expiredCount: 0,
        publishedCount: 0,
        emailJobs: { processed: 0, sent: 0, failed: 0, skipped: 0 }
    };

    try {
        // 1. Mark expired active announcements immediately
        const [expireResult] = await db.query(
            `UPDATE announcements
             SET status = 'Expired'
             WHERE status = 'Published'
               AND deleted_at IS NULL
               AND expires_at IS NOT NULL
               AND expires_at <= UTC_TIMESTAMP()`
        );
        summary.expiredCount = Number(expireResult.affectedRows || 0);

        // 2. Claim due scheduled announcements safely across restarts/workers
        const claimToken = crypto.randomUUID();
        const [claimRes] = await db.query(
            `UPDATE announcements
             SET scheduler_claim_token = ?
             WHERE status = 'Scheduled'
               AND deleted_at IS NULL
               AND publish_at IS NOT NULL
               AND publish_at <= UTC_TIMESTAMP()
               AND scheduler_claim_token IS NULL
             LIMIT 10`,
            [claimToken]
        );

        if (claimRes.affectedRows > 0) {
            const [claimedRows] = await db.query(
                `SELECT id, send_email
                 FROM announcements
                 WHERE scheduler_claim_token = ?
                 ORDER BY publish_at ASC, id ASC`,
                [claimToken]
            );

            for (const row of claimedRows) {
                let conn;
                let pubResult;
                try {
                    conn = await db.getConnection();
                    await conn.beginTransaction();
                    pubResult = await publishAnnouncementInTx(conn, Number(row.id));
                    await conn.commit();
                    if (!pubResult.error) {
                        summary.publishedCount += 1;
                    }
                } catch (err) {
                    if (conn) {
                        try {
                            await conn.rollback();
                        } catch {
                            // ignore rollback failure
                        }
                    }
                    await db.query(
                        `UPDATE announcements SET scheduler_claim_token = NULL WHERE id = ?`,
                        [row.id]
                    ).catch(() => {});
                    console.error(`Scheduler publish error for announcement #${row.id}:`, err.message);
                } finally {
                    if (conn) conn.release();
                }

                if (pubResult && !pubResult.error && Number(row.send_email) === 1 && pubResult.emailJobsQueued > 0) {
                    const emailRes = await processPendingEmailJobs({
                        announcementId: Number(row.id),
                        batchSize: 50
                    });
                    summary.emailJobs.processed += emailRes.processed;
                    summary.emailJobs.sent += emailRes.sent;
                    summary.emailJobs.failed += emailRes.failed;
                    summary.emailJobs.skipped += emailRes.skipped;
                }
            }
        }

        // 3. Process any due retry email jobs
        const retryEmailRes = await processPendingEmailJobs({ batchSize: 20 });
        summary.emailJobs.processed += retryEmailRes.processed;
        summary.emailJobs.sent += retryEmailRes.sent;
        summary.emailJobs.failed += retryEmailRes.failed;
        summary.emailJobs.skipped += retryEmailRes.skipped;
    } catch (error) {
        if (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR") {
            console.warn("Announcement scheduler awaiting SQL migration:", error.message);
        } else {
            console.error("Announcement Scheduler Error:", error);
        }
    } finally {
        isCycleRunning = false;
        lastThrottleSyncMs = Date.now();
    }

    return summary;
};

const ensureFreshAnnouncementState = async (minIntervalMs = 15000) => {
    if (Date.now() - lastThrottleSyncMs < minIntervalMs) {
        return;
    }
    await runSchedulerCycle();
};

const startAnnouncementScheduler = () => {
    const intervalMs = Math.max(
        15000,
        Number(process.env.ANNOUNCEMENT_SCHEDULER_INTERVAL_MS || 60000)
    );

    // Recover overdue scheduled announcements shortly after boot
    setTimeout(() => {
        runSchedulerCycle().catch((err) =>
            console.warn("Startup announcement scheduler notice:", err.message)
        );
    }, 3000);

    const timer = setInterval(() => {
        runSchedulerCycle().catch((err) =>
            console.warn("Periodic announcement scheduler notice:", err.message)
        );
    }, intervalMs);

    if (typeof timer.unref === "function") {
        timer.unref();
    }

    return timer;
};

module.exports = {
    runSchedulerCycle,
    ensureFreshAnnouncementState,
    startAnnouncementScheduler
};
