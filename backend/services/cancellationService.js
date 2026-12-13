const crypto = require("crypto");
const Razorpay = require("razorpay");
const db = require("../config/database");
const { sendCompletionBestWishesEmail } = require("./cancellationEmailService");
const {
    HC_UTC_SQL,
    HC_DATE_SQL,
    buildFinancialComputation,
    isFiveItemInspectionComplete,
    fetchCancellationInspection,
    toMoney
} = require("../utils/cancellationHelpers");

const generateNextCancellationCode = async (executor) => {
    await executor.query(
        `INSERT INTO hostel_cancellation_sequences (seq_key, last_number)
         VALUES ('HC', LAST_INSERT_ID(1))
         ON DUPLICATE KEY UPDATE last_number = LAST_INSERT_ID(last_number + 1)`
    );
    const [seqRows] = await executor.query(`SELECT LAST_INSERT_ID() AS seq_val`);
    const nextNum = Number(seqRows[0]?.seq_val || 1);
    return `HC-${String(nextNum).padStart(5, "0")}`;
};

const recordCancellationActivity = async (
    executor,
    {
        cancellationId,
        actorRole,
        actorId = null,
        actorName = null,
        eventKey,
        title,
        description,
        statusBadge = null,
        metadata = null,
        deduplicate = true
    }
) => {
    try {
        if (deduplicate && eventKey) {
            const [existing] = await executor.query(
                `SELECT id
                 FROM hostel_cancellation_activity_logs
                 WHERE cancellation_id = ? AND event_key = ?
                 LIMIT 1`,
                [cancellationId, eventKey]
            );
            if (existing.length > 0) return existing[0].id;
        }

        const [res] = await executor.query(
            `INSERT INTO hostel_cancellation_activity_logs (
                cancellation_id,
                actor_role,
                actor_id,
                actor_name,
                event_key,
                title,
                description,
                status_badge,
                metadata
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                cancellationId,
                actorRole,
                actorId,
                actorName ? String(actorName).slice(0, 120) : null,
                String(eventKey).slice(0, 80),
                String(title).slice(0, 180),
                String(description).slice(0, 500),
                statusBadge ? String(statusBadge).slice(0, 60) : null,
                metadata ? JSON.stringify(metadata) : null
            ]
        );
        return res.insertId;
    } catch (err) {
        console.warn("Cancellation activity log warning:", err.message);
        return null;
    }
};

const insertStudentCancellationNotification = async (executor, studentId, title, message) => {
    try {
        await executor.query(
            `INSERT INTO notifications (student_id, title, message, type, status)
             VALUES (?, ?, ?, 'Cancellation', 'Unread')`,
            [studentId, String(title).slice(0, 200), String(message)]
        );
    } catch (err) {
        if (String(err.message || "").toLowerCase().includes("truncated") || err.code === "WARN_DATA_TRUNCATED") {
            await executor.query(
                `INSERT INTO notifications (student_id, title, message, type, status)
                 VALUES (?, ?, ?, 'General', 'Unread')`,
                [studentId, String(title).slice(0, 200), String(message)]
            ).catch(() => {});
        }
    }
};

const resolveRazorpayTestClient = () => {
    const dedicatedId = String(process.env.RAZORPAY_TEST_KEY_ID || "").trim();
    const dedicatedSecret = String(process.env.RAZORPAY_TEST_KEY_SECRET || "").trim();
    const sharedId = String(process.env.RAZORPAY_KEY_ID || "").trim();
    const sharedSecret = String(process.env.RAZORPAY_KEY_SECRET || "").trim();

    if (dedicatedId.startsWith("rzp_live_") || (!dedicatedId && sharedId.startsWith("rzp_live_"))) {
        const err = new Error(
            "Live Razorpay credentials (rzp_live_*) are strictly forbidden for hostel cancellation refunds. Configure Test Mode credentials starting with rzp_test_."
        );
        err.code = "LIVE_MODE_REJECTED";
        err.statusCode = 400;
        throw err;
    }

    const keyId = dedicatedId || sharedId;
    const keySecret = dedicatedId ? dedicatedSecret : sharedSecret;

    if (!keyId || !keySecret) {
        const err = new Error(
            "Razorpay Test Mode credentials (RAZORPAY_TEST_KEY_ID / RAZORPAY_TEST_KEY_SECRET or rzp_test_* key pair) are not configured."
        );
        err.code = "TEST_CREDENTIALS_MISSING";
        err.statusCode = 500;
        throw err;
    }

    if (!keyId.startsWith("rzp_test_")) {
        const err = new Error(
            "Invalid Razorpay credential mode: only Test Mode key IDs starting with rzp_test_ are permitted for cancellation refunds."
        );
        err.code = "LIVE_MODE_REJECTED";
        err.statusCode = 400;
        throw err;
    }

    return {
        keyId,
        keySecret,
        client: new Razorpay({ key_id: keyId, key_secret: keySecret })
    };
};

const mapRazorpayRefundStatus = (rzpStatus) => {
    const normalized = String(rzpStatus || "").toLowerCase();
    if (normalized === "processed") return "Successful";
    if (normalized === "failed") return "Failed";
    return "Processing";
};

const verifyCancellationWebhookSignature = (rawBody, signature, secret) => {
    if (!rawBody || !signature || !secret) return false;
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(String(signature).trim(), "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
};

const dispatchCompletionEmailOnce = async (cancellationId) => {
    try {
        const [claimed] = await db.query(
            `UPDATE hostel_cancellation_requests
             SET completion_email_status = 'Pending',
                 completion_email_attempts = completion_email_attempts + 1
             WHERE id = ?
               AND final_cancellation_status = 'Completed'
               AND completion_email_status != 'Sent'`,
            [cancellationId]
        );

        if (claimed.affectedRows === 0) {
            return { skipped: true, reason: "Already sent or cancellation not yet completed." };
        }

        const [reqRows] = await db.query(
            `SELECT hc.*,
                    ${HC_UTC_SQL("hc.finalized_at", "finalized_at")},
                    chk.actual_checkout_at,
                    s.name AS s_name,
                    s.email AS s_email,
                    s.hostel AS s_hostel
             FROM hostel_cancellation_requests hc
             LEFT JOIN hostel_cancellation_checkout chk ON chk.cancellation_id = hc.id
             INNER JOIN students s ON s.id = hc.student_id
             WHERE hc.id = ?
             LIMIT 1`,
            [cancellationId]
        );

        if (reqRows.length === 0) {
            return { success: false, message: "Cancellation record missing." };
        }

        const row = reqRows[0];
        const [refundRows] = await db.query(
            `SELECT razorpay_refund_id, refund_amount, refund_status,
                    ${HC_UTC_SQL("completed_at", "completed_at")}
             FROM hostel_cancellation_refunds
             WHERE cancellation_id = ?
             ORDER BY id DESC`,
            [cancellationId]
        );

        const emailRes = await sendCompletionBestWishesEmail({
            requestRow: row,
            refundRows,
            student: {
                id: row.student_id,
                name: row.s_name,
                email: row.s_email,
                hostel: row.s_hostel
            }
        });

        if (emailRes?.success) {
            await db.query(
                `UPDATE hostel_cancellation_requests
                 SET completion_email_status = 'Sent',
                     completion_email_sent_at = UTC_TIMESTAMP(),
                     completion_email_error = NULL
                 WHERE id = ?`,
                [cancellationId]
            );
            await recordCancellationActivity(db, {
                cancellationId,
                actorRole: "system",
                eventKey: "completion_email_sent",
                title: "Final Completion Email Sent",
                description: `Best wishes & completion summary emailed to ${row.s_email}`,
                statusBadge: "Sent"
            });
            return { success: true };
        }

        await db.query(
            `UPDATE hostel_cancellation_requests
             SET completion_email_status = 'Failed',
                 completion_email_error = ?
             WHERE id = ?`,
            [String(emailRes?.message || "Email delivery failed.").slice(0, 500), cancellationId]
        );
        return { success: false, message: emailRes?.message || "Email delivery failed." };
    } catch (err) {
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET completion_email_status = 'Failed',
                 completion_email_error = ?
             WHERE id = ? AND completion_email_status != 'Sent'`,
            [String(err.message || "Email error").slice(0, 500), cancellationId]
        ).catch(() => {});
        return { success: false, message: err.message };
    }
};

/**
 * Atomically executes room/bed deallocation, student admission cancellation,
 * account deactivation, and JWT session revocation once checkout + refund gates pass.
 */
const finalizeHostelCancellation = async (cancellationId) => {
    const connection = await db.getConnection();
    let shouldSendEmail = false;

    try {
        await connection.beginTransaction();

        const [reqRows] = await connection.query(
            `SELECT *
             FROM hostel_cancellation_requests
             WHERE id = ?
             LIMIT 1
             FOR UPDATE`,
            [cancellationId]
        );

        if (reqRows.length === 0) {
            await connection.rollback();
            return { success: false, statusCode: 404, message: "Cancellation request not found." };
        }

        const reqRow = reqRows[0];

        if (reqRow.final_cancellation_status === "Completed") {
            await connection.commit();
            return { success: true, alreadyCompleted: true };
        }

        const insp = await fetchCancellationInspection(connection, cancellationId, { forUpdate: true });

        const isRefundDone =
            reqRow.refund_status === "Successful" || reqRow.refund_status === "Not Required";

        const allPreconditionsMet =
            Number(reqRow.parent_verified) === 1 &&
            reqRow.rector_approval_status === "Approved" &&
            reqRow.room_inspection_status === "Completed" &&
            isFiveItemInspectionComplete(insp) &&
            reqRow.admin_approval_status === "Approved" &&
            reqRow.financial_clearance_status === "Verified" &&
            reqRow.security_checkout_status === "Completed" &&
            isRefundDone;

        if (!allPreconditionsMet) {
            await connection.rollback();
            return {
                success: false,
                statusCode: 400,
                message: "Cannot finalize hostel cancellation: not all workflow stages are completed."
            };
        }

        // Lock student row
        await connection.query(
            `SELECT id FROM students WHERE id = ? LIMIT 1 FOR UPDATE`,
            [reqRow.student_id]
        );

        // 1. Deallocate ONLY this student's currently allocated bed (preserving roommate beds & allocation history)
        let bedReleasedNow = false;
        if (!reqRow.room_deallocated) {
            const [allocRows] = await connection.query(
                `SELECT ra.id, ra.room_id, ra.bed_no, r.total_beds, r.status AS room_status
                 FROM room_allocation ra
                 INNER JOIN rooms r ON r.id = ra.room_id
                 WHERE ra.student_id = ?
                   AND ra.status = 'Allocated'
                 ORDER BY ra.id DESC
                 LIMIT 1
                 FOR UPDATE`,
                [reqRow.student_id]
            );

            if (allocRows.length > 0) {
                const alloc = allocRows[0];
                const [updAlloc] = await connection.query(
                    `UPDATE room_allocation
                     SET status = 'Deallocated'
                     WHERE id = ? AND student_id = ? AND status = 'Allocated'`,
                    [alloc.id, reqRow.student_id]
                );

                if (updAlloc.affectedRows > 0) {
                    bedReleasedNow = true;
                    const [remRows] = await connection.query(
                        `SELECT COUNT(*) AS allocated_beds
                         FROM room_allocation
                         WHERE room_id = ? AND status = 'Allocated'`,
                        [alloc.room_id]
                    );
                    const remainingBeds = Number(remRows[0]?.allocated_beds || 0);
                    const totalBeds = Number(alloc.total_beds || 0);
                    let nextRoomStatus = alloc.room_status;
                    if (nextRoomStatus !== "Maintenance") {
                        nextRoomStatus = totalBeds > 0 && remainingBeds >= totalBeds ? "Occupied" : "Available";
                    }
                    await connection.query(
                        `UPDATE rooms SET status = ? WHERE id = ?`,
                        [nextRoomStatus, alloc.room_id]
                    );
                }
            }
        }

        // 2. Deactivate student hostel account & invalidate active JWT sessions via session_version bump
        await connection.query(
            `UPDATE students
             SET status = 'Cancelled',
                 admission_status = 'Cancelled',
                 portal_restricted = 0,
                 session_version = COALESCE(session_version, 1) + 1,
                 cancelled_at = COALESCE(cancelled_at, UTC_TIMESTAMP())
             WHERE id = ?`,
            [reqRow.student_id]
        );

        // 3. Finalize cancellation request
        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET overall_status = 'Completed',
                 final_cancellation_status = 'Completed',
                 finalized_at = UTC_TIMESTAMP(),
                 room_deallocated = 1,
                 room_deallocated_at = COALESCE(room_deallocated_at, UTC_TIMESTAMP()),
                 account_deactivated = 1,
                 account_deactivated_at = COALESCE(account_deactivated_at, UTC_TIMESTAMP())
             WHERE id = ?`,
            [cancellationId]
        );

        await recordCancellationActivity(connection, {
            cancellationId,
            actorRole: "system",
            eventKey: "room_deallocated",
            title: bedReleasedNow ? "Room & Bed Deallocated" : "Room Deallocation Confirmed",
            description: reqRow.room_no
                ? `Released Bed ${reqRow.bed_no || "-"} in Room ${reqRow.room_no} (${reqRow.hostel_name})`
                : "Verified no remaining active room allocation",
            statusBadge: "Available"
        });

        await recordCancellationActivity(connection, {
            cancellationId,
            actorRole: "system",
            eventKey: "cancellation_completed",
            title: "Hostel Cancellation Completed",
            description: "Admission marked Cancelled, portal deactivated, and existing sessions revoked.",
            statusBadge: "Completed"
        });

        await insertStudentCancellationNotification(
            connection,
            reqRow.student_id,
            `Hostel Cancellation Completed (${reqRow.cancellation_code})`,
            `Your hostel admission cancellation (${reqRow.cancellation_code}) is complete. Room ${reqRow.room_no || ""} bed has been released and your student portal is deactivated.`
        );

        await connection.commit();
        shouldSendEmail = true;
    } catch (err) {
        await connection.rollback();
        throw err;
    } finally {
        connection.release();
    }

    if (shouldSendEmail) {
        await dispatchCompletionEmailOnce(cancellationId);
    }

    return { success: true, finalized: true };
};

/**
 * Reconciles any Pending / Processing refunds for a cancellation via Razorpay Test API.
 */
const reconcileCancellationRefunds = async (cancellationId) => {
    const [reqRows] = await db.query(
        `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1`,
        [cancellationId]
    );
    if (reqRows.length === 0) {
        return { success: false, statusCode: 404, message: "Cancellation request not found." };
    }

    const reqRow = reqRows[0];
    const [refundRows] = await db.query(
        `SELECT * FROM hostel_cancellation_refunds
         WHERE cancellation_id = ?
         ORDER BY id ASC`,
        [cancellationId]
    );

    if (refundRows.length === 0) {
        return { success: true, status: reqRow.refund_status, refunds: [] };
    }

    const { client } = resolveRazorpayTestClient();
    const updatedRows = [];

    for (const row of refundRows) {
        if (!["Pending", "Processing"].includes(row.refund_status) || !row.razorpay_refund_id) {
            updatedRows.push(row);
            continue;
        }

        try {
            const remote = await client.payments.fetchRefund(row.razorpay_payment_id, row.razorpay_refund_id);
            const mapped = mapRazorpayRefundStatus(remote?.status);
            await db.query(
                `UPDATE hostel_cancellation_refunds
                 SET refund_status = ?,
                     completed_at = CASE WHEN ? = 'Successful' THEN COALESCE(completed_at, UTC_TIMESTAMP()) ELSE completed_at END,
                     failure_reason = CASE WHEN ? = 'Failed' THEN ? ELSE failure_reason END,
                     raw_response = ?
                 WHERE id = ?`,
                [
                    mapped,
                    mapped,
                    mapped,
                    remote?.error_description || remote?.error_reason || "Refund failed on Razorpay.",
                    JSON.stringify(remote || {}),
                    row.id
                ]
            );
            updatedRows.push({ ...row, refund_status: mapped });
        } catch (fetchErr) {
            console.warn("Razorpay refund status fetch warning:", fetchErr.message);
            updatedRows.push(row);
        }
    }

    return evaluateAndSyncAggregateRefundStatus(cancellationId);
};

const evaluateAndSyncAggregateRefundStatus = async (cancellationId) => {
    const [reqRows] = await db.query(
        `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1`,
        [cancellationId]
    );
    if (reqRows.length === 0) return { success: false, message: "Not found." };

    const reqRow = reqRows[0];
    const targetPaise = Math.round(toMoney(reqRow.approved_refund_amount) * 100);
    const [allRefunds] = await db.query(
        `SELECT * FROM hostel_cancellation_refunds
         WHERE cancellation_id = ?
         ORDER BY id ASC`,
        [cancellationId]
    );

    const succeededPaise = allRefunds
        .filter((r) => r.refund_status === "Successful")
        .reduce((sum, r) => sum + Number(r.refund_amount_paise || 0), 0);

    const processingPaise = allRefunds
        .filter((r) => ["Pending", "Processing"].includes(r.refund_status))
        .reduce((sum, r) => sum + Number(r.refund_amount_paise || 0), 0);

    const hasFailed = allRefunds.some((r) => r.refund_status === "Failed");

    if (targetPaise <= 0) {
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET refund_status = 'Not Required'
             WHERE id = ? AND final_cancellation_status != 'Completed'`,
            [cancellationId]
        );
        await finalizeHostelCancellation(cancellationId);
        return { success: true, refund_status: "Not Required" };
    }

    if (succeededPaise >= targetPaise) {
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET refund_status = 'Successful'
             WHERE id = ? AND final_cancellation_status != 'Completed'`,
            [cancellationId]
        );
        await recordCancellationActivity(db, {
            cancellationId,
            actorRole: "system",
            eventKey: "refund_successful",
            title: "Refund Successful",
            description: `Confirmed Razorpay refund of ₹${toMoney(succeededPaise / 100).toLocaleString("en-IN")}.`,
            statusBadge: "Successful"
        });
        await finalizeHostelCancellation(cancellationId);
        return { success: true, refund_status: "Successful" };
    }

    if (processingPaise > 0) {
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET refund_status = 'Processing',
                 overall_status = 'Refund Processing'
             WHERE id = ? AND final_cancellation_status = 'In Progress'`,
            [cancellationId]
        );
        return { success: true, refund_status: "Processing" };
    }

    if (hasFailed) {
        const lastFailure = [...allRefunds].reverse().find((r) => r.refund_status === "Failed");
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET refund_status = 'Failed',
                 overall_status = 'Refund Failed'
             WHERE id = ? AND final_cancellation_status = 'In Progress'`,
            [cancellationId]
        );
        await recordCancellationActivity(db, {
            cancellationId,
            actorRole: "system",
            eventKey: `refund_failed_${lastFailure?.id || Date.now()}`,
            title: "Refund Failed",
            description: lastFailure?.failure_reason || "Refund failed without deallocating bed.",
            statusBadge: "Failed",
            deduplicate: false
        });
        return {
            success: false,
            refund_status: "Failed",
            message: lastFailure?.failure_reason || "Razorpay refund failed."
        };
    }

    return { success: true, refund_status: reqRow.refund_status };
};

/**
 * Completes a zero-refund (₹0.00) hostel cancellation without calling Razorpay.
 */
const completeZeroRefundCancellation = async ({ cancellationId, adminId }) => {
    const [reqRows] = await db.query(
        `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1`,
        [cancellationId]
    );
    if (reqRows.length === 0) {
        return { success: false, statusCode: 404, message: "Cancellation request not found." };
    }

    const reqRow = reqRows[0];
    if (reqRow.final_cancellation_status === "Completed") {
        return {
            success: true,
            alreadyCompleted: true,
            refund_status: reqRow.refund_status || "Not Required",
            message: "Hostel cancellation is already completed."
        };
    }
    if (reqRow.final_cancellation_status === "Rejected") {
        return { success: false, statusCode: 400, message: "Rejected cancellation requests cannot be completed." };
    }
    if (reqRow.rector_approval_status !== "Approved" || reqRow.room_inspection_status !== "Completed") {
        return { success: false, statusCode: 400, message: "Rector approval and room inspection must be completed first." };
    }
    if (reqRow.financial_clearance_status !== "Verified") {
        return { success: false, statusCode: 400, message: "Financial clearance must be verified first." };
    }
    if (reqRow.admin_approval_status !== "Approved") {
        return { success: false, statusCode: 400, message: "Admin final checkout approval is required." };
    }
    if (reqRow.security_checkout_status !== "Completed") {
        return { success: false, statusCode: 400, message: "Security final hostel checkout must be completed first." };
    }

    const approvedRefundPaise = Math.round(toMoney(reqRow.approved_refund_amount) * 100);
    if (approvedRefundPaise > 0) {
        return {
            success: false,
            statusCode: 400,
            message: "This application has a positive refund amount. Use Process Refund instead."
        };
    }

    await db.query(
        `UPDATE hostel_cancellation_requests
         SET refund_status = 'Not Required'
         WHERE id = ? AND final_cancellation_status != 'Completed'`,
        [cancellationId]
    );

    await recordCancellationActivity(db, {
        cancellationId,
        actorRole: "admin",
        actorId: adminId,
        eventKey: "refund_not_required",
        title: "No Refund Required",
        description: "Approved refundable amount is ₹0.00. Financial settlement completed without Razorpay refund.",
        statusBadge: "Not Required"
    });

    const finalized = await finalizeHostelCancellation(cancellationId);
    return {
        success: true,
        alreadyCompleted: Boolean(finalized.alreadyCompleted),
        refund_status: "Not Required",
        message: "Hostel cancellation completed successfully."
    };
};

/**
 * Initiates or safely retries a Razorpay TEST MODE refund against original captured payments.
 */
const executeRazorpayTestRefund = async ({ cancellationId, adminId }) => {
    const [reqRows] = await db.query(
        `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1`,
        [cancellationId]
    );
    if (reqRows.length === 0) {
        return { success: false, statusCode: 404, message: "Cancellation request not found." };
    }

    const reqRow = reqRows[0];
    if (reqRow.final_cancellation_status === "Completed") {
        return {
            success: true,
            alreadyCompleted: true,
            refund_status: reqRow.refund_status,
            message: "Hostel cancellation is already completed."
        };
    }
    if (reqRow.final_cancellation_status === "Rejected") {
        return { success: false, statusCode: 400, message: "Rejected cancellation requests cannot be refunded." };
    }
    if (reqRow.rector_approval_status !== "Approved") {
        return { success: false, statusCode: 400, message: "Rector approval is required before initiating refund." };
    }
    if (reqRow.admin_approval_status !== "Approved") {
        return { success: false, statusCode: 400, message: "Admin final checkout approval is required." };
    }
    if (reqRow.financial_clearance_status !== "Verified") {
        return { success: false, statusCode: 400, message: "Financial clearance must be verified first." };
    }
    if (reqRow.security_checkout_status !== "Completed") {
        return { success: false, statusCode: 400, message: "Security final hostel checkout must be completed before refund." };
    }

    const approvedRefundPaise = Math.round(toMoney(reqRow.approved_refund_amount) * 100);

    // Zero-refund case: complete cleanly without touching Razorpay API
    if (approvedRefundPaise <= 0) {
        return completeZeroRefundCancellation({ cancellationId, adminId });
    }

    if (reqRow.refund_status === "Successful") {
        await finalizeHostelCancellation(cancellationId);
        return {
            success: true,
            alreadyCompleted: true,
            refund_status: "Successful",
            message: "Refund has already been completed and cancellation is finalized."
        };
    }

    // Verify Test Mode credentials only when an actual Razorpay refund is required
    const { client } = resolveRazorpayTestClient();

    // Reconcile any existing Pending/Processing refund first (prevents duplicate timeout refunds!)
    const [existingRefunds] = await db.query(
        `SELECT * FROM hostel_cancellation_refunds
         WHERE cancellation_id = ?
         ORDER BY id ASC`,
        [cancellationId]
    );

    if (existingRefunds.some((r) => ["Pending", "Processing"].includes(r.refund_status))) {
        const reconciled = await reconcileCancellationRefunds(cancellationId);
        return {
            success: reconciled.success,
            reconciled: true,
            refund_status: reconciled.refund_status,
            message:
                reconciled.refund_status === "Successful"
                    ? "Existing pending refund reconciled as Successful and cancellation completed."
                    : reconciled.message || "Reconciled existing pending refund status with Razorpay."
        };
    }

    // Recompute remaining eligible Razorpay payments cleanly
    const [finRows] = await db.query(
        `SELECT * FROM hostel_cancellation_financials WHERE cancellation_id = ? LIMIT 1`,
        [cancellationId]
    );
    const computation = await buildFinancialComputation(db, reqRow.student_id, {
        savedFinancial: finRows[0] || null,
        existingRefundRows: existingRefunds
    });

    const succeededPaise = existingRefunds
        .filter((r) => r.refund_status === "Successful")
        .reduce((sum, r) => sum + Number(r.refund_amount_paise || 0), 0);

    let remainingToRefundPaise = approvedRefundPaise - succeededPaise;
    if (remainingToRefundPaise <= 0) {
        await evaluateAndSyncAggregateRefundStatus(cancellationId);
        return {
            success: true,
            refund_status: "Successful",
            message: "All required refund amounts are already settled."
        };
    }

    const eligiblePayments = computation.eligible_payments.filter(
        (p) => p.is_razorpay_refundable && Math.round(p.remaining_refundable * 100) > 0
    );

    const totalEligiblePaise = eligiblePayments.reduce(
        (sum, p) => sum + Math.round(p.remaining_refundable * 100),
        0
    );

    if (totalEligiblePaise < remainingToRefundPaise) {
        return {
            success: false,
            statusCode: 400,
            message: `Insufficient remaining Razorpay refundable balance (Available: ₹${toMoney(
                totalEligiblePaise / 100
            )}, Required: ₹${toMoney(remainingToRefundPaise / 100)}).`
        };
    }

    await db.query(
        `UPDATE hostel_cancellation_requests
         SET refund_status = 'Pending',
             overall_status = 'Refund Pending'
         WHERE id = ? AND final_cancellation_status = 'In Progress'`,
        [cancellationId]
    );

    await recordCancellationActivity(db, {
        cancellationId,
        actorRole: "admin",
        actorId: adminId,
        eventKey: `refund_initiated_${existingRefunds.length + 1}`,
        title: "Refund Initiated",
        description: `Initiated Razorpay refund of ₹${toMoney(
            remainingToRefundPaise / 100
        ).toLocaleString("en-IN")}`,
        statusBadge: "Pending",
        deduplicate: false
    });

    const attemptBase = existingRefunds.length;

    for (let i = 0; i < eligiblePayments.length && remainingToRefundPaise > 0; i += 1) {
        const pay = eligiblePayments[i];
        const payRemainingPaise = Math.round(pay.remaining_refundable * 100);
        if (payRemainingPaise <= 0) continue;

        const slicePaise = Math.min(remainingToRefundPaise, payRemainingPaise);
        const sliceInr = toMoney(slicePaise / 100);

        const [insertRes] = await db.query(
            `INSERT INTO hostel_cancellation_refunds (
                cancellation_id,
                original_payment_id,
                razorpay_payment_id,
                refund_amount_paise,
                refund_amount,
                currency,
                is_test_mode,
                refund_status,
                initiated_by_admin_id,
                initiated_at,
                attempt_number
             ) VALUES (?, ?, ?, ?, ?, 'INR', 1, 'Pending', ?, UTC_TIMESTAMP(), ?)`,
            [
                cancellationId,
                pay.payment_id,
                pay.razorpay_payment_id,
                slicePaise,
                sliceInr,
                adminId,
                attemptBase + i + 1
            ]
        );
        const refundRowId = insertRes.insertId;

        try {
            const rzpRefund = await client.payments.refund(pay.razorpay_payment_id, {
                amount: slicePaise,
                speed: "normal",
                notes: {
                    cancellation_id: String(cancellationId),
                    cancellation_code: String(reqRow.cancellation_code),
                    student_id: String(reqRow.student_id),
                    mode: "razorpay_test_mode"
                }
            });

            const mappedStatus = mapRazorpayRefundStatus(rzpRefund?.status);
            await db.query(
                `UPDATE hostel_cancellation_refunds
                 SET razorpay_refund_id = ?,
                     refund_status = ?,
                     completed_at = CASE WHEN ? = 'Successful' THEN UTC_TIMESTAMP() ELSE NULL END,
                     failure_reason = CASE WHEN ? = 'Failed' THEN ? ELSE NULL END,
                     raw_response = ?
                 WHERE id = ?`,
                [
                    rzpRefund?.id || null,
                    mappedStatus,
                    mappedStatus,
                    mappedStatus,
                    rzpRefund?.error_description || "Razorpay returned failed status.",
                    JSON.stringify(rzpRefund || {}),
                    refundRowId
                ]
            );

            remainingToRefundPaise -= slicePaise;
        } catch (rzpErr) {
            const errDesc =
                rzpErr?.error?.description ||
                rzpErr?.description ||
                rzpErr?.message ||
                "Razorpay Test Mode refund API request failed.";

            await db.query(
                `UPDATE hostel_cancellation_refunds
                 SET refund_status = 'Failed',
                     failure_reason = ?,
                     raw_response = ?
                 WHERE id = ?`,
                [String(errDesc).slice(0, 1000), JSON.stringify(rzpErr?.error || { message: errDesc }), refundRowId]
            );

            await evaluateAndSyncAggregateRefundStatus(cancellationId);

            return {
                success: false,
                statusCode: 400,
                refund_status: "Failed",
                message: `Razorpay Test refund failed: ${errDesc}`
            };
        }
    }

    const finalState = await evaluateAndSyncAggregateRefundStatus(cancellationId);

    return {
        success: finalState.success !== false,
        refund_status: finalState.refund_status,
        message:
            finalState.refund_status === "Successful"
                ? "Razorpay Test Mode refund processed and hostel cancellation completed."
                : finalState.refund_status === "Processing"
                ? "Razorpay Test refund initiated and awaiting confirmation via verification/webhook."
                : finalState.message || "Refund processing finished."
    };
};

const processCancellationRefundWebhook = async ({ rawBody, signature, body }) => {
    const secret =
        process.env.RAZORPAY_TEST_WEBHOOK_SECRET || process.env.RAZORPAY_WEBHOOK_SECRET || "";
    if (!secret) {
        return { statusCode: 500, success: false, message: "Cancellation webhook secret is not configured." };
    }

    if (!verifyCancellationWebhookSignature(rawBody, signature, secret)) {
        return { statusCode: 400, success: false, message: "Invalid Razorpay webhook signature." };
    }

    const eventType = String(body?.event || "");
    const refundEntity = body?.payload?.refund?.entity || null;
    const refundId = refundEntity?.id || null;
    const eventId =
        String(body?.id || "") ||
        `${eventType}:${refundId || "none"}:${crypto.createHash("sha256").update(rawBody).digest("hex").slice(0, 16)}`;

    const [ins] = await db.query(
        `INSERT IGNORE INTO hostel_cancellation_webhook_events
         (gateway_event_id, event_type, razorpay_refund_id, payload, processing_status)
         VALUES (?, ?, ?, ?, 'received')`,
        [eventId, eventType, refundId, JSON.stringify(body || {})]
    );

    if (ins.affectedRows === 0) {
        return { statusCode: 200, success: true, message: "Duplicate webhook event ignored." };
    }

    try {
        if (!refundId) {
            await db.query(
                `UPDATE hostel_cancellation_webhook_events
                 SET processing_status = 'processed', processed_at = UTC_TIMESTAMP()
                 WHERE gateway_event_id = ?`,
                [eventId]
            );
            return { statusCode: 200, success: true, message: "Webhook event acknowledged (non-refund payload)." };
        }

        const [rows] = await db.query(
            `SELECT * FROM hostel_cancellation_refunds WHERE razorpay_refund_id = ? LIMIT 1`,
            [refundId]
        );

        if (rows.length === 0) {
            await db.query(
                `UPDATE hostel_cancellation_webhook_events
                 SET processing_status = 'processed', processed_at = UTC_TIMESTAMP()
                 WHERE gateway_event_id = ?`,
                [eventId]
            );
            return { statusCode: 200, success: true, message: "Refund ID does not belong to hostel cancellation." };
        }

        const refRow = rows[0];
        let nextStatus = mapRazorpayRefundStatus(refundEntity?.status);
        if (eventType === "refund.processed") nextStatus = "Successful";
        if (eventType === "refund.failed") nextStatus = "Failed";

        await db.query(
            `UPDATE hostel_cancellation_refunds
             SET refund_status = ?,
                 completed_at = CASE WHEN ? = 'Successful' THEN COALESCE(completed_at, UTC_TIMESTAMP()) ELSE completed_at END,
                 failure_reason = CASE WHEN ? = 'Failed' THEN COALESCE(failure_reason, ?) ELSE failure_reason END,
                 raw_response = ?
             WHERE id = ?`,
            [
                nextStatus,
                nextStatus,
                nextStatus,
                refundEntity?.error_description || "Webhook reported refund failure.",
                JSON.stringify(refundEntity || {}),
                refRow.id
            ]
        );

        await evaluateAndSyncAggregateRefundStatus(refRow.cancellation_id);

        await db.query(
            `UPDATE hostel_cancellation_webhook_events
             SET processing_status = 'processed', processed_at = UTC_TIMESTAMP()
             WHERE gateway_event_id = ?`,
            [eventId]
        );

        return { statusCode: 200, success: true, message: "Cancellation refund webhook processed." };
    } catch (err) {
        await db.query(
            `UPDATE hostel_cancellation_webhook_events
             SET processing_status = 'failed', last_error = ?
             WHERE gateway_event_id = ?`,
            [String(err.message || "").slice(0, 500), eventId]
        ).catch(() => {});
        return { statusCode: 500, success: false, message: err.message };
    }
};

const getLatestStudentCancellationState = async (studentId) => {
    const [rows] = await db.query(
        `SELECT
            hc.id,
            hc.cancellation_code,
            hc.overall_status,
            hc.final_cancellation_status,
            hc.admin_approval_status,
            hc.security_checkout_status,
            hc.refund_status,
            hc.approved_refund_amount,
            s.status AS student_status,
            s.admission_status,
            s.portal_restricted,
            s.session_version,
            ${HC_UTC_SQL("hc.created_at", "created_at")},
            ${HC_UTC_SQL("hc.finalized_at", "finalized_at")}
         FROM students s
         LEFT JOIN hostel_cancellation_requests hc ON hc.student_id = s.id
         WHERE s.id = ?
         ORDER BY hc.id DESC
         LIMIT 1`,
        [studentId]
    );
    return rows[0] || null;
};

module.exports = {
    generateNextCancellationCode,
    recordCancellationActivity,
    insertStudentCancellationNotification,
    resolveRazorpayTestClient,
    dispatchCompletionEmailOnce,
    finalizeHostelCancellation,
    reconcileCancellationRefunds,
    evaluateAndSyncAggregateRefundStatus,
    completeZeroRefundCancellation,
    executeRazorpayTestRefund,
    processCancellationRefundWebhook,
    getLatestStudentCancellationState
};
