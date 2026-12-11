const crypto = require("crypto");
const db = require("../config/database");
const { sendParentCancellationOtpEmail } = require("../services/cancellationEmailService");
const {
    generateNextCancellationCode,
    recordCancellationActivity,
    insertStudentCancellationNotification,
    reconcileCancellationRefunds
} = require("../services/cancellationService");
const {
    HC_UTC_SQL,
    HC_DATE_SQL,
    sanitizeText,
    maskEmail,
    normalizeLeavingDateYmd,
    getTodayIstYmd,
    buildApplicationContextHash,
    generateSecureOtp,
    hashCancellationOtp,
    hashVerificationToken,
    decryptQrToken,
    buildFinancialComputation,
    buildCancellationTimeline
} = require("../utils/cancellationHelpers");

const OTP_EXPIRY_MINUTES = 5;
const OTP_RESEND_COOLDOWN_SECONDS = 60;
const OTP_MAX_VERIFY_ATTEMPTS = 5;
const OTP_MAX_RESENDS_PER_HOUR = 6;
const REFUND_METHOD_LABEL = "Razorpay — Original Payment Method (Test Mode)";

const fetchStudentProfileAndRoom = async (executor, studentId) => {
    const [[coreRows], [roomRows]] = await Promise.all([
        executor.query(
            `SELECT
                id,
                name,
                email,
                mobile,
                photo,
                parent_email,
                college,
                course,
                hostel
             FROM students
             WHERE id = ?
             LIMIT 1`,
            [studentId]
        ),
        executor.query(
            `SELECT
                ra.id AS allocation_id,
                ra.room_id,
                ra.bed_no,
                ra.allocation_date,
                r.room_no,
                r.block,
                r.hostel AS room_hostel
             FROM room_allocation ra
             INNER JOIN rooms r ON r.id = ra.room_id
             WHERE ra.student_id = ?
               AND ra.status = 'Allocated'
             ORDER BY ra.id DESC
             LIMIT 1`,
            [studentId]
        )
    ]);

    const student = coreRows[0] || null;
    if (!student) return null;

    let ext = {
        permanent_address: "",
        status: "Active",
        admission_status: "Active",
        portal_restricted: 0,
        session_version: 1,
        cancelled_at: null
    };

    try {
        const [extRows] = await executor.query(
            `SELECT
                permanent_address,
                status,
                admission_status,
                portal_restricted,
                session_version,
                ${HC_UTC_SQL("cancelled_at", "cancelled_at")}
             FROM students
             WHERE id = ?
             LIMIT 1`,
            [studentId]
        );
        if (extRows[0]) {
            ext = { ...ext, ...extRows[0] };
        }
    } catch (extErr) {
        if (extErr.code !== "ER_BAD_FIELD_ERROR") {
            throw extErr;
        }
    }

    const room = roomRows[0] || null;

    return {
        id: student.id,
        full_name: student.name || "",
        photo: student.photo || null,
        student_id: `STU-${String(student.id).padStart(4, "0")}`,
        raw_student_id: student.id,
        hostel_name: room?.room_hostel || student.hostel || "Virtuous Hostel",
        room_id: room?.room_id || null,
        room_no: room?.room_no || null,
        block: room?.block || null,
        bed_no: room?.bed_no || null,
        institute: student.college || "",
        course: student.course || "",
        mobile: student.mobile || "",
        email: student.email || "",
        parent_email: student.parent_email || "",
        masked_parent_email: maskEmail(student.parent_email || ""),
        permanent_address: ext.permanent_address || "",
        status: ext.status || "Active",
        admission_status: ext.admission_status || "Active",
        portal_restricted: Boolean(ext.portal_restricted),
        cancelled_at: ext.cancelled_at || null
    };
};

const hydrateRequestForStudent = async (executor, reqRow) => {
    const [[inspRows], [finRows], [chkRows], [refundRows], [logRows]] = await Promise.all([
        executor.query(
            `SELECT *,
                    ${HC_UTC_SQL("actual_inspection_at", "actual_inspection_at")},
                    ${HC_UTC_SQL("key_submission_at", "key_submission_at")},
                    ${HC_UTC_SQL("inspection_completed_at", "inspection_completed_at")}
             FROM hostel_cancellation_inspections
             WHERE cancellation_id = ?
             LIMIT 1`,
            [reqRow.id]
        ),
        executor.query(
            `SELECT *,
                    ${HC_UTC_SQL("verified_at", "verified_at")}
             FROM hostel_cancellation_financials
             WHERE cancellation_id = ?
             LIMIT 1`,
            [reqRow.id]
        ),
        executor.query(
            `SELECT id, pass_code, qr_token_encrypted, qr_status,
                    ${HC_UTC_SQL("generated_at", "generated_at")},
                    ${HC_UTC_SQL("actual_checkout_at", "actual_checkout_at")},
                    verified_by_security_name, identity_verified
             FROM hostel_cancellation_checkout
             WHERE cancellation_id = ?
             LIMIT 1`,
            [reqRow.id]
        ),
        executor.query(
            `SELECT id, razorpay_payment_id, razorpay_refund_id, refund_amount, refund_status,
                    failure_reason, is_test_mode,
                    ${HC_UTC_SQL("initiated_at", "initiated_at")},
                    ${HC_UTC_SQL("completed_at", "completed_at")}
             FROM hostel_cancellation_refunds
             WHERE cancellation_id = ?
             ORDER BY id DESC`,
            [reqRow.id]
        ),
        executor.query(
            `SELECT id, actor_role, actor_name, event_key, title, description, status_badge,
                    ${HC_UTC_SQL("created_at", "created_at")}
             FROM hostel_cancellation_activity_logs
             WHERE cancellation_id = ?
             ORDER BY id ASC`,
            [reqRow.id]
        )
    ]);

    const inspection = inspRows[0] || null;
    const financial = finRows[0] || null;
    const checkout = chkRows[0] || null;

    // Only expose checkout QR pass to student after Admin approval & while request is not rejected
    let checkoutPass = null;
    const isCheckoutEligible =
        reqRow.admin_approval_status === "Approved" &&
        reqRow.financial_clearance_status === "Verified" &&
        reqRow.final_cancellation_status !== "Rejected" &&
        checkout &&
        checkout.qr_status !== "Revoked";

    if (isCheckoutEligible) {
        checkoutPass = {
            pass_code: checkout.pass_code,
            qr_status: checkout.qr_status,
            qr_value: checkout.qr_status === "Active" ? decryptQrToken(checkout.qr_token_encrypted) : null,
            generated_at: checkout.generated_at,
            actual_checkout_at: checkout.actual_checkout_at,
            verified_by_security_name: checkout.verified_by_security_name || null
        };
    }

    const successfulRefund = refundRows.find((r) => r.refund_status === "Successful") || null;
    const latestRefund = refundRows[0] || null;

    return {
        ...reqRow,
        inspection: inspection
            ? {
                  room_inspected: Boolean(inspection.room_inspected),
                  bed_mattress_inspected: Boolean(inspection.bed_mattress_inspected),
                  furniture_inspected: Boolean(inspection.furniture_inspected),
                  electrical_inspected: Boolean(inspection.electrical_inspected),
                  hostel_property_inspected: Boolean(inspection.hostel_property_inspected),
                  belongings_removed: Boolean(inspection.belongings_removed),
                  room_condition_verified: Boolean(inspection.room_condition_verified),
                  inspection_remarks: inspection.inspection_remarks || "",
                  damage_details: inspection.damage_details || "",
                  recommended_damage_charges: Number(inspection.recommended_damage_charges || 0),
                  actual_inspection_at: inspection.actual_inspection_at,
                  key_returned:
                      inspection.key_returned === null ? null : Boolean(inspection.key_returned),
                  key_submission_at: inspection.key_submission_at,
                  key_remarks: inspection.key_remarks || "",
                  inspection_completed_at: inspection.inspection_completed_at
              }
            : null,
        financial: financial
            ? {
                  total_hostel_fees: Number(financial.total_hostel_fees || 0),
                  total_fees_paid: Number(financial.total_fees_paid || 0),
                  refund_eligible_payments: Number(financial.refund_eligible_payments || 0),
                  security_deposit: Number(financial.security_deposit || 0),
                  pending_hostel_fees: Number(financial.pending_hostel_fees || 0),
                  pending_electricity_charges: Number(financial.pending_electricity_charges || 0),
                  damage_charges: Number(financial.damage_charges || 0),
                  other_deductions: Number(financial.other_deductions || 0),
                  total_deductions: Number(financial.total_deductions || 0),
                  calculated_refundable_amount: Number(financial.calculated_refundable_amount || 0),
                  final_refundable_amount: Number(financial.final_refundable_amount || 0),
                  dues_waived: Boolean(financial.dues_waived),
                  clearance_status: financial.clearance_status,
                  verified_at: financial.verified_at
              }
            : null,
        checkout_pass: checkoutPass,
        refund: {
            refund_method: reqRow.refund_method,
            status: reqRow.refund_status,
            approved_refund_amount:
                reqRow.approved_refund_amount !== null ? Number(reqRow.approved_refund_amount) : null,
            reference_id: successfulRefund?.razorpay_refund_id || latestRefund?.razorpay_refund_id || null,
            initiated_at: latestRefund?.initiated_at || null,
            completed_at: successfulRefund?.completed_at || null,
            failure_reason: latestRefund?.refund_status === "Failed" ? latestRefund.failure_reason : null
        },
        timeline: buildCancellationTimeline(reqRow, inspection, financial, checkout, refundRows),
        activity_logs: logRows
    };
};

// GET /api/student/hostel-cancellation/portal-state
const getStudentPortalRestrictionState = async (req, res) => {
    try {
        const studentId = Number(req.student?.id || req.user?.student_id || req.user?.id || 0);
        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(401).json({ success: false, message: "Student authentication required." });
        }

        let rows;
        let migrationPending = false;
        try {
            [rows] = await db.query(
                `SELECT id, status, admission_status, portal_restricted
                 FROM students
                 WHERE id = ?
                 LIMIT 1`,
                [studentId]
            );
        } catch (colErr) {
            if (colErr.code !== "ER_BAD_FIELD_ERROR") throw colErr;
            migrationPending = true;
            [rows] = await db.query(
                `SELECT id FROM students WHERE id = ? LIMIT 1`,
                [studentId]
            );
        }

        if (rows.length === 0) {
            return res.status(401).json({ success: false, message: "Student not found." });
        }

        const st = rows[0];
        return res.json({
            success: true,
            status: st.status || "Active",
            admission_status: st.admission_status || "Active",
            portal_restricted: Boolean(st.portal_restricted),
            migration_pending: migrationPending
        });
    } catch (err) {
        console.error("Get Student Portal State Error:", err.code || err.message);
        return res.status(500).json({
            success: false,
            message: "Unable to verify student portal status."
        });
    }
};

// GET /api/student/hostel-cancellation
const getStudentCancellationOverview = async (req, res) => {
    try {
        const studentId = Number(req.student?.id || req.user?.student_id || req.user?.id || 0);
        if (!Number.isInteger(studentId) || studentId <= 0) {
            return res.status(401).json({ success: false, message: "Student authentication required." });
        }

        const profile = await fetchStudentProfileAndRoom(db, studentId);
        if (!profile) {
            return res.status(404).json({ success: false, message: "Student record not found." });
        }

        let requests = [];
        try {
            const [reqRows] = await db.query(
                `SELECT hc.*,
                        ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                        ${HC_UTC_SQL("hc.parent_verified_at", "parent_verified_at")},
                        ${HC_UTC_SQL("hc.rector_action_at", "rector_action_at")},
                        ${HC_UTC_SQL("hc.rejected_at", "rejected_at")},
                        ${HC_UTC_SQL("hc.admin_approved_at", "admin_approved_at")},
                        ${HC_UTC_SQL("hc.portal_restricted_at", "portal_restricted_at")},
                        ${HC_UTC_SQL("hc.finalized_at", "finalized_at")},
                        ${HC_UTC_SQL("hc.created_at", "created_at")},
                        rec.name AS rector_name,
                        adm.name AS admin_name
                 FROM hostel_cancellation_requests hc
                 LEFT JOIN rectors rec ON rec.id = hc.rector_id
                 LEFT JOIN admins adm ON adm.id = hc.admin_id
                 WHERE hc.student_id = ?
                 ORDER BY hc.id DESC`,
                [studentId]
            );
            requests = reqRows;
        } catch (tblErr) {
            if (tblErr.code === "ER_NO_SUCH_TABLE" || tblErr.code === "ER_BAD_FIELD_ERROR") {
                console.error("Hostel Cancellation Schema Not Migrated:", tblErr.code, tblErr.message);
                return res.status(503).json({
                    success: false,
                    code: "MIGRATION_REQUIRED",
                    message:
                        "Hostel Cancellation database tables are not initialized yet. Please run hostel_cancellation_migration_fixed.sql on the database."
                });
            }
            throw tblErr;
        }

        // If any refund is currently Processing, reconcile opportunistically when student refreshes tracking
        const activeOrCompleted =
            requests.find((r) => r.final_cancellation_status === "In Progress") ||
            requests.find((r) => r.final_cancellation_status === "Completed") ||
            null;

        if (activeOrCompleted && activeOrCompleted.refund_status === "Processing") {
            await reconcileCancellationRefunds(activeOrCompleted.id).catch(() => {});
        }

        const currentRequestRaw = activeOrCompleted
            ? (
                  await db.query(
                      `SELECT hc.*,
                              ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                              ${HC_UTC_SQL("hc.parent_verified_at", "parent_verified_at")},
                              ${HC_UTC_SQL("hc.rector_action_at", "rector_action_at")},
                              ${HC_UTC_SQL("hc.rejected_at", "rejected_at")},
                              ${HC_UTC_SQL("hc.admin_approved_at", "admin_approved_at")},
                              ${HC_UTC_SQL("hc.portal_restricted_at", "portal_restricted_at")},
                              ${HC_UTC_SQL("hc.finalized_at", "finalized_at")},
                              ${HC_UTC_SQL("hc.created_at", "created_at")},
                              rec.name AS rector_name,
                              adm.name AS admin_name
                       FROM hostel_cancellation_requests hc
                       LEFT JOIN rectors rec ON rec.id = hc.rector_id
                       LEFT JOIN admins adm ON adm.id = hc.admin_id
                       WHERE hc.id = ?
                       LIMIT 1`,
                      [activeOrCompleted.id]
                  )
              )[0][0]
            : null;

        const currentApplication = currentRequestRaw
            ? await hydrateRequestForStudent(db, currentRequestRaw)
            : null;

        const rejectedHistory = requests
            .filter((r) => r.final_cancellation_status === "Rejected")
            .map((r) => ({
                id: r.id,
                cancellation_code: r.cancellation_code,
                overall_status: r.overall_status,
                expected_leaving_date: r.expected_leaving_date,
                cancellation_reason: r.cancellation_reason,
                rejection_reason: r.rejection_reason,
                rejected_by_role: r.rejected_by_role,
                rejected_at: r.rejected_at,
                created_at: r.created_at
            }));

        // Check if student currently has a verified unused OTP in case page refreshed
        const [otpRows] = await db.query(
            `SELECT id, context_hash, is_verified,
                    ${HC_UTC_SQL("expires_at", "expires_at")},
                    ${HC_UTC_SQL("last_sent_at", "last_sent_at")}
             FROM hostel_cancellation_otps
             WHERE student_id = ?
               AND invalidated_at IS NULL
               AND is_used = 0
               AND expires_at > UTC_TIMESTAMP()
             ORDER BY id DESC
             LIMIT 1`,
            [studentId]
        );

        const canApply =
            !currentApplication &&
            profile.status !== "Cancelled" &&
            profile.admission_status !== "Cancelled";

        return res.json({
            success: true,
            student: {
                full_name: profile.full_name,
                photo: profile.photo,
                student_id: profile.student_id,
                hostel_name: profile.hostel_name,
                room_no: profile.room_no,
                block: profile.block,
                bed_no: profile.bed_no,
                institute: profile.institute,
                course: profile.course,
                mobile: profile.mobile,
                email: profile.email,
                masked_parent_email: profile.masked_parent_email,
                permanent_address: profile.permanent_address,
                portal_restricted: profile.portal_restricted,
                admission_status: profile.admission_status
            },
            refund_info: {
                method: REFUND_METHOD_LABEL,
                test_mode_notice:
                    "Simulated refund via Razorpay Test Mode. No real money will be transferred."
            },
            can_apply: canApply,
            active_application: currentApplication,
            rejected_history: rejectedHistory,
            active_otp: otpRows[0]
                ? {
                      has_active_otp: true,
                      is_verified: Boolean(otpRows[0].is_verified),
                      context_hash: otpRows[0].context_hash,
                      expires_at: otpRows[0].expires_at,
                      last_sent_at: otpRows[0].last_sent_at
                  }
                : { has_active_otp: false, is_verified: false }
        });
    } catch (err) {
        console.error("Get Student Cancellation Overview Error:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to load hostel cancellation details.",
            error: err.message
        });
    }
};

// POST /api/student/hostel-cancellation/send-otp
const sendParentOtp = async (req, res) => {
    try {
        const studentId = Number(req.student?.id || req.user?.student_id || req.user?.id || 0);
        const profile = await fetchStudentProfileAndRoom(db, studentId);
        if (!profile) {
            return res.status(404).json({ success: false, message: "Student record not found." });
        }

        if (profile.status === "Cancelled" || profile.admission_status === "Cancelled") {
            return res.status(403).json({
                success: false,
                message: "Hostel admission is already cancelled. New applications are not permitted."
            });
        }

        if (!profile.parent_email) {
            return res.status(400).json({
                success: false,
                message: "No registered parent email found on your profile. Please contact Hostel Administration."
            });
        }

        // Prevent OTP generation if an active cancellation application already exists
        const [activeRows] = await db.query(
            `SELECT id, cancellation_code
             FROM hostel_cancellation_requests
             WHERE student_id = ?
               AND final_cancellation_status IN ('In Progress', 'Completed')
             LIMIT 1`,
            [studentId]
        );
        if (activeRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: `Cancellation request ${activeRows[0].cancellation_code} already exists.`
            });
        }

        const permanentAddress = sanitizeText(req.body?.permanent_address, 500);
        const expectedLeavingDate = normalizeLeavingDateYmd(req.body?.expected_leaving_date);
        const cancellationReason = sanitizeText(req.body?.cancellation_reason, 1000);

        if (!permanentAddress || permanentAddress.length < 6) {
            return res.status(400).json({
                success: false,
                message: "Please enter a valid permanent address before requesting Parent OTP."
            });
        }

        if (!expectedLeavingDate) {
            return res.status(400).json({
                success: false,
                message: "Please select a valid expected leaving date."
            });
        }

        const todayYmd = getTodayIstYmd();
        if (expectedLeavingDate < todayYmd) {
            return res.status(400).json({
                success: false,
                message: "Expected leaving date cannot be in the past."
            });
        }

        if (!cancellationReason || cancellationReason.length < 10) {
            return res.status(400).json({
                success: false,
                message: "Please enter a clear cancellation reason (at least 10 characters)."
            });
        }

        // Enforce 60-second resend cooldown & hourly resend ceiling
        const [recentRows] = await db.query(
            `SELECT id,
                    TIMESTAMPDIFF(SECOND, last_sent_at, UTC_TIMESTAMP()) AS seconds_since_last,
                    (
                        SELECT COUNT(*)
                        FROM hostel_cancellation_otps
                        WHERE student_id = ?
                          AND created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 HOUR)
                    ) AS hourly_count
             FROM hostel_cancellation_otps
             WHERE student_id = ?
             ORDER BY id DESC
             LIMIT 1`,
            [studentId, studentId]
        );

        if (recentRows.length > 0) {
            const elapsed = Number(recentRows[0].seconds_since_last ?? 999);
            if (elapsed < OTP_RESEND_COOLDOWN_SECONDS) {
                const waitSec = OTP_RESEND_COOLDOWN_SECONDS - elapsed;
                return res.status(429).json({
                    success: false,
                    cooldown_seconds: waitSec,
                    message: `Please wait ${waitSec} seconds before requesting another Parent OTP.`
                });
            }
            if (Number(recentRows[0].hourly_count || 0) >= OTP_MAX_RESENDS_PER_HOUR) {
                return res.status(429).json({
                    success: false,
                    message: "OTP request limit reached for the hour. Please try again later."
                });
            }
        }

        const contextHash = buildApplicationContextHash({
            permanentAddress,
            expectedLeavingDate,
            cancellationReason
        });

        const otp = generateSecureOtp();
        const otpHash = hashCancellationOtp({ studentId, otp, contextHash });

        // Invalidate any previous unused OTPs for this student
        await db.query(
            `UPDATE hostel_cancellation_otps
             SET invalidated_at = UTC_TIMESTAMP()
             WHERE student_id = ?
               AND invalidated_at IS NULL
               AND is_used = 0`,
            [studentId]
        );

        const [insertOtp] = await db.query(
            `INSERT INTO hostel_cancellation_otps (
                student_id,
                context_hash,
                parent_email,
                otp_hash,
                expires_at,
                attempts,
                max_attempts,
                resend_count,
                last_sent_at
             ) VALUES (?, ?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? MINUTE), 0, ?, 1, UTC_TIMESTAMP())`,
            [
                studentId,
                contextHash,
                profile.parent_email,
                otpHash,
                OTP_EXPIRY_MINUTES,
                OTP_MAX_VERIFY_ATTEMPTS
            ]
        );

        const emailResult = await sendParentCancellationOtpEmail({
            studentName: profile.full_name,
            parentEmail: profile.parent_email,
            hostelName: profile.hostel_name,
            roomNo: profile.room_no,
            block: profile.block,
            expectedLeavingDate,
            cancellationReason,
            otp,
            expiresMinutes: OTP_EXPIRY_MINUTES
        });

        if (!emailResult?.success) {
            await db.query(
                `UPDATE hostel_cancellation_otps SET invalidated_at = UTC_TIMESTAMP() WHERE id = ?`,
                [insertOtp.insertId]
            );
            return res.status(502).json({
                success: false,
                message:
                    emailResult?.message ||
                    "Failed to deliver verification email to parent email. Please check email service configuration."
            });
        }

        return res.status(200).json({
            success: true,
            message: `6-digit verification OTP sent to ${profile.masked_parent_email}. Valid for ${OTP_EXPIRY_MINUTES} minutes.`,
            masked_parent_email: profile.masked_parent_email,
            cooldown_seconds: OTP_RESEND_COOLDOWN_SECONDS,
            expires_in_seconds: OTP_EXPIRY_MINUTES * 60
        });
    } catch (err) {
        console.error("Send Parent Cancellation OTP Error:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to send parent verification OTP.",
            error: err.message
        });
    }
};

// POST /api/student/hostel-cancellation/verify-otp
const verifyParentOtp = async (req, res) => {
    try {
        const studentId = Number(req.student?.id || req.user?.student_id || req.user?.id || 0);
        const otpInput = String(req.body?.otp || "").replace(/\s/g, "");
        const permanentAddress = sanitizeText(req.body?.permanent_address, 500);
        const expectedLeavingDate = normalizeLeavingDateYmd(req.body?.expected_leaving_date);
        const cancellationReason = sanitizeText(req.body?.cancellation_reason, 1000);

        if (!/^\d{6}$/.test(otpInput)) {
            return res.status(400).json({
                success: false,
                message: "Please enter the valid 6-digit OTP sent to your parent's email."
            });
        }

        const currentContextHash = buildApplicationContextHash({
            permanentAddress,
            expectedLeavingDate,
            cancellationReason
        });

        const [otpRows] = await db.query(
            `SELECT *
             FROM hostel_cancellation_otps
             WHERE student_id = ?
               AND invalidated_at IS NULL
               AND is_used = 0
             ORDER BY id DESC
             LIMIT 1`,
            [studentId]
        );

        if (otpRows.length === 0) {
            return res.status(400).json({
                success: false,
                message: "No active OTP request found. Please send a fresh Parent OTP."
            });
        }

        const otpRecord = otpRows[0];

        if (new Date(otpRecord.expires_at).getTime() <= Date.now()) {
            await db.query(
                `UPDATE hostel_cancellation_otps SET invalidated_at = UTC_TIMESTAMP() WHERE id = ?`,
                [otpRecord.id]
            );
            return res.status(400).json({
                success: false,
                message: "This OTP has expired. Please request a new Parent OTP."
            });
        }

        if (otpRecord.context_hash !== currentContextHash) {
            await db.query(
                `UPDATE hostel_cancellation_otps SET invalidated_at = UTC_TIMESTAMP() WHERE id = ?`,
                [otpRecord.id]
            );
            return res.status(400).json({
                success: false,
                requires_new_otp: true,
                message:
                    "Application details changed after OTP was sent. Previous verification was invalidated — please send a new OTP."
            });
        }

        if (Number(otpRecord.attempts || 0) >= Number(otpRecord.max_attempts || OTP_MAX_VERIFY_ATTEMPTS)) {
            await db.query(
                `UPDATE hostel_cancellation_otps SET invalidated_at = UTC_TIMESTAMP() WHERE id = ?`,
                [otpRecord.id]
            );
            return res.status(400).json({
                success: false,
                message: "Maximum OTP verification attempts exceeded. Please request a fresh OTP."
            });
        }

        const candidateHash = hashCancellationOtp({
            studentId,
            otp: otpInput,
            contextHash: currentContextHash
        });

        const a = Buffer.from(candidateHash, "hex");
        const b = Buffer.from(String(otpRecord.otp_hash || ""), "hex");
        const isMatch = a.length === b.length && crypto.timingSafeEqual(a, b);

        if (!isMatch) {
            const nextAttempts = Number(otpRecord.attempts || 0) + 1;
            const exhausted = nextAttempts >= Number(otpRecord.max_attempts || OTP_MAX_VERIFY_ATTEMPTS);
            await db.query(
                `UPDATE hostel_cancellation_otps
                 SET attempts = ?,
                     invalidated_at = CASE WHEN ? THEN UTC_TIMESTAMP() ELSE NULL END
                 WHERE id = ?`,
                [nextAttempts, exhausted ? 1 : 0, otpRecord.id]
            );
            const left = Math.max(0, Number(otpRecord.max_attempts || OTP_MAX_VERIFY_ATTEMPTS) - nextAttempts);
            return res.status(400).json({
                success: false,
                attempts_remaining: left,
                message: exhausted
                    ? "Maximum incorrect OTP attempts reached. Please request a new OTP."
                    : `Invalid OTP. ${left} attempt${left === 1 ? "" : "s"} remaining.`
            });
        }

        const verificationToken = crypto.randomBytes(24).toString("hex");
        const verificationTokenHash = hashVerificationToken(verificationToken);

        await db.query(
            `UPDATE hostel_cancellation_otps
             SET is_verified = 1,
                 verified_at = UTC_TIMESTAMP(),
                 verification_token_hash = ?
             WHERE id = ?`,
            [verificationTokenHash, otpRecord.id]
        );

        return res.status(200).json({
            success: true,
            message: "Parent OTP verified successfully. You may now submit your cancellation application.",
            verification_token: verificationToken,
            context_hash: currentContextHash
        });
    } catch (err) {
        console.error("Verify Parent Cancellation OTP Error:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to verify OTP.",
            error: err.message
        });
    }
};

// POST /api/student/hostel-cancellation
const submitCancellationApplication = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const studentId = Number(req.student?.id || req.user?.student_id || req.user?.id || 0);
        const permanentAddress = sanitizeText(req.body?.permanent_address, 500);
        const expectedLeavingDate = normalizeLeavingDateYmd(req.body?.expected_leaving_date);
        const cancellationReason = sanitizeText(req.body?.cancellation_reason, 1000);
        const confirmed = Boolean(req.body?.student_confirmed);
        const verificationToken = String(req.body?.verification_token || "").trim();

        if (!permanentAddress || permanentAddress.length < 6) {
            return res.status(400).json({ success: false, message: "Permanent address is required." });
        }
        if (!expectedLeavingDate || expectedLeavingDate < getTodayIstYmd()) {
            return res.status(400).json({
                success: false,
                message: "Expected leaving date must be today or a future date."
            });
        }
        if (!cancellationReason || cancellationReason.length < 10) {
            return res.status(400).json({
                success: false,
                message: "Cancellation reason must be at least 10 characters."
            });
        }
        if (!confirmed) {
            return res.status(400).json({
                success: false,
                message: "You must accept the mandatory confirmation checkbox before submitting."
            });
        }
        if (!verificationToken) {
            return res.status(400).json({
                success: false,
                message: "Parent OTP verification is required before submitting."
            });
        }

        const expectedContextHash = buildApplicationContextHash({
            permanentAddress,
            expectedLeavingDate,
            cancellationReason
        });

        await connection.beginTransaction();

        // Lock student row so concurrent submissions cannot duplicate active requests
        const [studentLock] = await connection.query(
            `SELECT id, status, admission_status
             FROM students
             WHERE id = ?
             LIMIT 1
             FOR UPDATE`,
            [studentId]
        );
        if (studentLock.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Student record not found." });
        }
        if (
            studentLock[0].status === "Cancelled" ||
            studentLock[0].admission_status === "Cancelled"
        ) {
            await connection.rollback();
            return res.status(403).json({
                success: false,
                message: "Your hostel admission is already cancelled."
            });
        }

        const [existingActive] = await connection.query(
            `SELECT id, cancellation_code
             FROM hostel_cancellation_requests
             WHERE student_id = ?
               AND final_cancellation_status IN ('In Progress', 'Completed')
             LIMIT 1`,
            [studentId]
        );
        if (existingActive.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `You already have cancellation request ${existingActive[0].cancellation_code}.`
            });
        }

        // Validate OTP verification record bound to this student & exact form payload
        const [otpRows] = await connection.query(
            `SELECT *
             FROM hostel_cancellation_otps
             WHERE student_id = ?
               AND invalidated_at IS NULL
               AND is_used = 0
               AND is_verified = 1
             ORDER BY id DESC
             LIMIT 1
             FOR UPDATE`,
            [studentId]
        );

        if (otpRows.length === 0) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "No verified Parent OTP found. Please verify OTP first."
            });
        }

        const otpRec = otpRows[0];
        const tokenHash = hashVerificationToken(verificationToken);
        if (
            otpRec.verification_token_hash !== tokenHash ||
            new Date(otpRec.expires_at).getTime() <= Date.now() ||
            otpRec.context_hash !== expectedContextHash
        ) {
            await connection.query(
                `UPDATE hostel_cancellation_otps SET invalidated_at = UTC_TIMESTAMP() WHERE id = ?`,
                [otpRec.id]
            );
            await connection.commit();
            return res.status(400).json({
                success: false,
                requires_new_otp: true,
                message:
                    "Parent OTP verification expired or application details changed. Please verify a fresh Parent OTP."
            });
        }

        const profile = await fetchStudentProfileAndRoom(connection, studentId);
        const cancellationCode = await generateNextCancellationCode(connection);

        const [insReq] = await connection.query(
            `INSERT INTO hostel_cancellation_requests (
                cancellation_code,
                student_id,
                hostel_name,
                room_id,
                room_no,
                block,
                bed_no,
                permanent_address,
                expected_leaving_date,
                cancellation_reason,
                student_confirmed,
                refund_method,
                parent_email,
                parent_verified,
                parent_verified_at,
                overall_status,
                parent_verification_status,
                rector_approval_status,
                room_inspection_status,
                key_submission_status,
                admin_approval_status,
                financial_clearance_status,
                security_checkout_status,
                refund_status,
                final_cancellation_status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 1, ?, 'Pending Rector Approval', 'Verified', 'Pending', 'Pending', 'Pending', 'Pending', 'Pending', 'Not Ready', 'Not Initiated', 'In Progress')`,
            [
                cancellationCode,
                studentId,
                profile.hostel_name,
                profile.room_id,
                profile.room_no,
                profile.block,
                profile.bed_no,
                permanentAddress,
                expectedLeavingDate,
                cancellationReason,
                REFUND_METHOD_LABEL,
                profile.parent_email,
                otpRec.verified_at || new Date()
            ]
        );
        const cancellationId = insReq.insertId;

        await connection.query(
            `UPDATE hostel_cancellation_otps
             SET is_used = 1,
                 used_for_request_id = ?
             WHERE id = ?`,
            [cancellationId, otpRec.id]
        );

        await connection.query(
            `UPDATE students
             SET permanent_address = ?,
                 admission_status = 'Pending Cancellation'
             WHERE id = ?`,
            [permanentAddress, studentId]
        );

        // Pre-seed financial snapshot from real DB invoices/payments cleanly
        const finSnapshot = await buildFinancialComputation(connection, studentId);
        await connection.query(
            `INSERT INTO hostel_cancellation_financials (
                cancellation_id,
                total_hostel_fees,
                total_fees_paid,
                refund_eligible_payments,
                security_deposit,
                pending_hostel_fees,
                pending_electricity_charges,
                damage_charges,
                other_deductions,
                total_deductions,
                max_razorpay_refundable,
                calculated_refundable_amount,
                final_refundable_amount,
                clearance_status
             ) VALUES (?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, ?, ?, ?, ?, 'Pending')`,
            [
                cancellationId,
                finSnapshot.total_hostel_fees,
                finSnapshot.total_fees_paid,
                finSnapshot.refund_eligible_payments,
                finSnapshot.security_deposit,
                finSnapshot.pending_hostel_fees,
                finSnapshot.pending_electricity_charges,
                finSnapshot.total_deductions,
                finSnapshot.max_razorpay_refundable,
                finSnapshot.calculated_refundable_amount,
                finSnapshot.final_refundable_amount
            ]
        );

        await recordCancellationActivity(connection, {
            cancellationId,
            actorRole: "parent",
            actorName: profile.masked_parent_email,
            eventKey: "parent_otp_verified",
            title: "Parent Verification Completed",
            description: `Parent verification OTP confirmed via ${profile.masked_parent_email}.`,
            statusBadge: "Verified"
        });

        await recordCancellationActivity(connection, {
            cancellationId,
            actorRole: "student",
            actorId: studentId,
            actorName: profile.full_name,
            eventKey: "application_submitted",
            title: "Cancellation Application Submitted",
            description: `${cancellationCode} submitted for leaving on ${expectedLeavingDate}. Forwarded to Rector.`,
            statusBadge: "Pending Rector Approval"
        });

        await insertStudentCancellationNotification(
            connection,
            studentId,
            `Hostel Cancellation Submitted (${cancellationCode})`,
            `Your hostel cancellation request ${cancellationCode} has been submitted with Parent verification and forwarded to the Rector.`
        );

        await connection.commit();

        return res.status(201).json({
            success: true,
            message: `Hostel cancellation request ${cancellationCode} submitted successfully.`,
            cancellation_id: cancellationId,
            cancellation_code: cancellationCode
        });
    } catch (err) {
        await connection.rollback();
        console.error("Submit Cancellation Application Error:", err);
        return res.status(500).json({
            success: false,
            message: "Unable to submit hostel cancellation request.",
            error: err.message
        });
    } finally {
        connection.release();
    }
};

module.exports = {
    getStudentPortalRestrictionState,
    getStudentCancellationOverview,
    sendParentOtp,
    verifyParentOtp,
    submitCancellationApplication
};
