const crypto = require("crypto");

const INDIA_TIME_ZONE = "Asia/Kolkata";

const HC_UTC_SQL = (col, alias) =>
    `CASE WHEN ${col} IS NOT NULL THEN DATE_FORMAT(${col}, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS ${alias}`;

const HC_DATE_SQL = (col, alias) =>
    `DATE_FORMAT(${col}, '%Y-%m-%d') AS ${alias}`;

const getCancellationSecret = () => {
    const secret =
        process.env.CANCELLATION_QR_SECRET ||
        process.env.VISITOR_QR_SECRET ||
        process.env.GATEPASS_TOKEN_SECRET ||
        process.env.JWT_SECRET ||
        process.env.JWT_SECRET_KEY ||
        "";

    if (!secret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("CANCELLATION_QR_SECRET or JWT_SECRET must be configured in production.");
        }
        return "dev-only-hostel-cancellation-secret-change-in-prod";
    }
    return secret;
};

const getEncryptionKey = () =>
    crypto.createHash("sha256").update(`hc-qr-enc:${getCancellationSecret()}`).digest();

const getOtpHmacKey = () =>
    crypto.createHash("sha256").update(`hc-otp-hmac:${getCancellationSecret()}`).digest();

const normalizeHostelKey = (value) =>
    String(value || "")
        .trim()
        .toLowerCase()
        .replace(/\bhostel\b/g, "")
        .replace(/\s+/g, " ")
        .trim();

const doesHostelMatch = (actorHostel, targetHostel) => {
    const a = normalizeHostelKey(actorHostel);
    const b = normalizeHostelKey(targetHostel);
    if (!a || !b) return true;
    return a === b || a.includes(b) || b.includes(a);
};

const sanitizeText = (value, maxLen = 500) =>
    String(value || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maxLen);

const maskEmail = (email) => {
    const str = String(email || "").trim();
    const parts = str.split("@");
    if (parts.length !== 2) return str;
    const [local, domain] = parts;
    if (local.length <= 2) return `${local[0] || "*"}***@${domain}`;
    const visibleStart = local.slice(0, 2);
    const visibleEnd = local.slice(-1);
    return `${visibleStart}${"*".repeat(Math.max(3, Math.min(6, local.length - 3)))}${visibleEnd}@${domain}`;
};

const normalizeLeavingDateYmd = (value) => {
    const clean = String(value || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return "";
    const parsed = new Date(`${clean}T00:00:00+05:30`);
    return Number.isNaN(parsed.getTime()) ? "" : clean;
};

const getTodayIstYmd = (now = new Date()) =>
    new Intl.DateTimeFormat("en-CA", {
        timeZone: INDIA_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).format(now);

const buildApplicationContextHash = ({
    permanentAddress = "",
    expectedLeavingDate = "",
    cancellationReason = ""
}) => {
    const canonical = JSON.stringify({
        permanent_address: sanitizeText(permanentAddress, 500),
        expected_leaving_date: normalizeLeavingDateYmd(expectedLeavingDate),
        cancellation_reason: sanitizeText(cancellationReason, 1000)
    });
    return crypto.createHash("sha256").update(canonical).digest("hex");
};

const generateSecureOtp = () => String(crypto.randomInt(100000, 1000000));

const hashCancellationOtp = ({ studentId, otp, contextHash }) =>
    crypto
        .createHmac("sha256", getOtpHmacKey())
        .update(`${Number(studentId)}:${String(otp).trim()}:${String(contextHash)}`)
        .digest("hex");

const hashVerificationToken = (token) =>
    crypto
        .createHmac("sha256", getOtpHmacKey())
        .update(`verified:${String(token).trim()}`)
        .digest("hex");

const encryptQrToken = (plainToken) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plainToken, "utf8"), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
};

const decryptQrToken = (payload) => {
    if (!payload) return null;
    try {
        const [ivHex, tagHex, encHex] = String(payload).split(":");
        if (!ivHex || !tagHex || !encHex) return null;
        const decipher = crypto.createDecipheriv(
            "aes-256-gcm",
            getEncryptionKey(),
            Buffer.from(ivHex, "hex")
        );
        decipher.setAuthTag(Buffer.from(tagHex, "hex"));
        return Buffer.concat([
            decipher.update(Buffer.from(encHex, "hex")),
            decipher.final()
        ]).toString("utf8");
    } catch {
        return null;
    }
};

const hashQrToken = (plainToken) =>
    crypto.createHash("sha256").update(String(plainToken || "").trim()).digest("hex");

const generateCheckoutQrBundle = (cancellationId, cancellationCode) => {
    const suffix = crypto.randomBytes(18).toString("hex").toUpperCase();
    const cleanCode = String(cancellationCode || `HC${cancellationId}`).replace(/[^A-Z0-9-]/gi, "");
    const plainToken = `HC1.${cleanCode}.${suffix}`;
    const passCode = `HCQ-${cleanCode}-${suffix.slice(0, 6)}`;
    return {
        plainToken,
        passCode,
        tokenHash: hashQrToken(plainToken),
        tokenEncrypted: encryptQrToken(plainToken)
    };
};

const extractCheckoutTokenFromInput = (rawInput) => {
    const text = String(rawInput || "").trim();
    if (!text) return "";

    if (text.startsWith("{") && text.endsWith("}")) {
        try {
            const parsed = JSON.parse(text);
            const candidate = parsed.qr_token || parsed.token || parsed.qr_value || parsed.code || "";
            if (candidate) return String(candidate).trim();
        } catch {
            // Fall through to plain token / URL handling
        }
    }

    if (/^https?:\/\//i.test(text)) {
        try {
            const url = new URL(text);
            const tokenParam =
                url.searchParams.get("token") ||
                url.searchParams.get("qr_token") ||
                url.searchParams.get("code");
            if (tokenParam) return String(tokenParam).trim();
        } catch {
            // ignore URL parse error
        }
    }

    return text;
};

const formatIstDate = (val, fallback = "—") => {
    if (!val) return fallback;
    const str = String(val).trim();
    const d = /^\d{4}-\d{2}-\d{2}$/.test(str) ? new Date(`${str}T00:00:00+05:30`) : new Date(str);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString("en-GB", {
        timeZone: INDIA_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

const formatIstDateTime = (val, fallback = "—") => {
    if (!val) return fallback;
    const raw = String(val).trim();
    const d = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
        ? new Date(`${raw.replace(" ", "T")}Z`)
        : new Date(raw);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleString("en-IN", {
        timeZone: INDIA_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
    });
};

const toMoney = (value) => {
    const num = Number(value || 0);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : 0;
};

/**
 * Computes authoritative backend financial clearance and refundable amounts
 * directly from MySQL fee_invoices, fee_invoice_items, fee_payments, and refund logs.
 */
const buildFinancialComputation = async (
    executor,
    studentId,
    {
        recommendedDamageCharges = 0,
        savedFinancial = null,
        existingRefundRows = []
    } = {}
) => {
    const [invoices] = await executor.query(
        `SELECT
            id,
            COALESCE(invoice_no, invoice_number, CONCAT('INV-', id)) AS invoice_no,
            academic_year,
            semester_number,
            total_amount,
            paid_amount,
            balance_amount,
            status
         FROM fee_invoices
         WHERE student_id = ?
           AND status != 'Cancelled'
         ORDER BY semester_number DESC, id DESC`,
        [studentId]
    );

    const invoiceIds = invoices.map((inv) => inv.id);
    let invoiceItems = [];
    if (invoiceIds.length > 0) {
        const placeholders = invoiceIds.map(() => "?").join(", ");
        const [itemRows] = await executor.query(
            `SELECT id, invoice_id, charge_name, amount
             FROM fee_invoice_items
             WHERE invoice_id IN (${placeholders})`,
            invoiceIds
        );
        invoiceItems = itemRows;
    }

    const [feePayments] = await executor.query(
        `SELECT
            fp.id,
            fp.invoice_id,
            fp.amount,
            fp.payment_method,
            ${HC_UTC_SQL("fp.payment_date", "payment_date")},
            fp.razorpay_order_id,
            fp.razorpay_payment_id,
            fp.receipt_no,
            fp.status,
            COALESCE(fi.invoice_no, fi.invoice_number, CONCAT('INV-', fp.invoice_id)) AS invoice_no
         FROM fee_payments fp
         LEFT JOIN fee_invoices fi ON fi.id = fp.invoice_id
         WHERE fp.student_id = ?
           AND fp.status = 'Success'
         ORDER BY fp.payment_date DESC, fp.id DESC`,
        [studentId]
    );

    // Count previously refunded / in-flight amounts by razorpay_payment_id from cancellation refunds
    const refundedByPaymentId = new Map();
    for (const ref of existingRefundRows || []) {
        if (["Successful", "Processing", "Pending"].includes(ref.refund_status)) {
            const key = String(ref.razorpay_payment_id || "");
            refundedByPaymentId.set(key, toMoney((refundedByPaymentId.get(key) || 0) + Number(ref.refund_amount || 0)));
        }
    }

    // Also include historical refunds from other rejected/old cancellation requests if any succeeded on same payment_id
    const [priorRefundSums] = await executor.query(
        `SELECT r.razorpay_payment_id, COALESCE(SUM(r.refund_amount), 0) AS total_refunded
         FROM hostel_cancellation_refunds r
         INNER JOIN hostel_cancellation_requests req ON req.id = r.cancellation_id
         WHERE req.student_id = ?
           AND r.refund_status = 'Successful'
         GROUP BY r.razorpay_payment_id`,
        [studentId]
    ).catch(() => [[]]);

    for (const row of priorRefundSums || []) {
        const key = String(row.razorpay_payment_id || "");
        const prev = refundedByPaymentId.get(key) || 0;
        refundedByPaymentId.set(key, toMoney(Math.max(prev, Number(row.total_refunded || 0))));
    }

    let detectedSecurityDeposit = 0;
    let detectedElectricityPending = 0;
    const invoiceMap = new Map(invoices.map((i) => [i.id, i]));

    for (const item of invoiceItems) {
        const label = String(item.charge_name || "").toLowerCase();
        const amt = toMoney(item.amount);
        const inv = invoiceMap.get(item.invoice_id);
        const invTotal = toMoney(inv?.total_amount || 0);
        const invPaid = toMoney(inv?.paid_amount || 0);
        const invBal = toMoney(inv?.balance_amount || 0);

        if (label.includes("deposit") || label.includes("caution")) {
            if (invPaid > 0 && invTotal > 0) {
                detectedSecurityDeposit += toMoney(Math.min(amt, invPaid));
            }
        }
        if ((label.includes("light") || label.includes("electric") || label.includes("power")) && invBal > 0) {
            detectedElectricityPending += toMoney(Math.min(amt, invBal));
        }
    }

    const totalHostelFees = toMoney(
        invoices.reduce((sum, inv) => sum + toMoney(inv.total_amount), 0)
    );
    const totalFeesPaid = toMoney(
        feePayments.reduce((sum, pay) => sum + toMoney(pay.amount), 0)
    );
    const rawPendingBalance = toMoney(
        invoices.reduce(
            (sum, inv) =>
                sum + (inv.status !== "Paid" && toMoney(inv.balance_amount) > 0 ? toMoney(inv.balance_amount) : 0),
            0
        )
    );

    const eligiblePaymentsBreakdown = [];
    let maxRazorpayRefundable = 0;
    let refundEligiblePayments = 0;

    for (const pay of feePayments) {
        const paidAmt = toMoney(pay.amount);
        const rzpId = String(pay.razorpay_payment_id || "").trim();
        const isRazorpayCaptured = /^pay_[A-Za-z0-9]+$/i.test(rzpId);
        const alreadyRefunded = isRazorpayCaptured ? toMoney(refundedByPaymentId.get(rzpId) || 0) : 0;
        const remainingRefundable = isRazorpayCaptured ? toMoney(Math.max(0, paidAmt - alreadyRefunded)) : 0;

        if (isRazorpayCaptured) {
            maxRazorpayRefundable = toMoney(maxRazorpayRefundable + remainingRefundable);
            refundEligiblePayments = toMoney(refundEligiblePayments + paidAmt);
        }

        eligiblePaymentsBreakdown.push({
            payment_id: pay.id,
            invoice_id: pay.invoice_id,
            invoice_no: pay.invoice_no,
            receipt_no: pay.receipt_no || null,
            payment_date: pay.payment_date,
            payment_method: pay.payment_method,
            razorpay_payment_id: rzpId || null,
            paid_amount: paidAmt,
            already_refunded: alreadyRefunded,
            remaining_refundable: remainingRefundable,
            is_razorpay_refundable: isRazorpayCaptured
        });
    }

    const securityDeposit = savedFinancial
        ? toMoney(savedFinancial.security_deposit)
        : toMoney(Math.min(detectedSecurityDeposit, maxRazorpayRefundable));

    const pendingElectricityCharges = savedFinancial
        ? toMoney(savedFinancial.pending_electricity_charges)
        : toMoney(Math.min(detectedElectricityPending, rawPendingBalance));

    const pendingHostelFees = savedFinancial
        ? toMoney(savedFinancial.pending_hostel_fees)
        : toMoney(Math.max(0, rawPendingBalance - pendingElectricityCharges));

    const damageCharges = savedFinancial
        ? toMoney(savedFinancial.damage_charges)
        : toMoney(recommendedDamageCharges);

    const otherDeductions = savedFinancial ? toMoney(savedFinancial.other_deductions) : 0;

    // Default hostel cancellation rule: refund-eligible pool defaults to Security Deposit + pro-rata/verified refund-eligible payments if paid, capped strictly by Razorpay remaining refundable balance
    const baseRefundablePool = savedFinancial
        ? toMoney(savedFinancial.refund_eligible_payments)
        : toMoney(refundEligiblePayments);

    const effectivePendingForDeduction = toMoney(pendingHostelFees + pendingElectricityCharges);

    const totalDeductions = toMoney(effectivePendingForDeduction + damageCharges + otherDeductions);

    // Refund formula: max 0, never exceeds maxRazorpayRefundable
    const uncappedCalc = toMoney(Math.max(0, baseRefundablePool - totalDeductions));
    const calculatedRefundableAmount = toMoney(Math.min(maxRazorpayRefundable, uncappedCalc));

    const finalRefundableAmount = savedFinancial
        ? toMoney(Math.max(0, Math.min(maxRazorpayRefundable, savedFinancial.final_refundable_amount)))
        : calculatedRefundableAmount;

    const outstandingUnwaivedDues = toMoney(
        Math.max(0, totalDeductions - baseRefundablePool)
    );

    return {
        total_hostel_fees: totalHostelFees,
        total_fees_paid: totalFeesPaid,
        refund_eligible_payments: baseRefundablePool,
        security_deposit: securityDeposit,
        pending_hostel_fees: pendingHostelFees,
        pending_electricity_charges: pendingElectricityCharges,
        damage_charges: damageCharges,
        other_deductions: otherDeductions,
        total_deductions: totalDeductions,
        max_razorpay_refundable: maxRazorpayRefundable,
        calculated_refundable_amount: calculatedRefundableAmount,
        final_refundable_amount: finalRefundableAmount,
        outstanding_dues_amount: outstandingUnwaivedDues,
        is_verified: Boolean(
            savedFinancial &&
                savedFinancial.verified_at &&
                savedFinancial.clearance_status === "Verified"
        ),
        invoices,
        eligible_payments: eligiblePaymentsBreakdown
    };
};

const isFiveItemInspectionComplete = (insp) => {
    if (!insp) return false;
    return (
        Boolean(insp.electrical_inspected) &&
        Boolean(insp.bed_mattress_inspected) &&
        Boolean(insp.hostel_property_inspected) &&
        Boolean(insp.furniture_inspected) &&
        Boolean(insp.room_key_submitted)
    );
};

const formatInspectionPayload = (insp) => {
    if (!insp) return null;
    const allFive = isFiveItemInspectionComplete(insp);
    return {
        id: insp.id || null,
        cancellation_id: insp.cancellation_id || null,
        rector_id: insp.rector_id || null,
        electrical_inspected: Boolean(insp.electrical_inspected),
        bed_mattress_inspected: Boolean(insp.bed_mattress_inspected),
        hostel_property_inspected: Boolean(insp.hostel_property_inspected),
        furniture_inspected: Boolean(insp.furniture_inspected),
        room_key_submitted: Boolean(insp.room_key_submitted),
        inspection_remarks: insp.inspection_remarks || "",
        inspection_status: insp.inspection_status || (allFive ? "Completed" : "Pending"),
        inspection_completed_at: insp.inspection_completed_at || null,
        inspected_by_name: insp.inspected_by_name || null,
        created_at: insp.created_at || null,
        updated_at: insp.updated_at || null
    };
};

const fetchCancellationInspection = async (executor, cancellationId, { forUpdate = false } = {}) => {
    const lockSql = forUpdate ? " FOR UPDATE" : "";
    const joinSelect = forUpdate ? "NULL AS inspected_by_name" : "rec.name AS inspected_by_name";
    const joinClause = forUpdate ? "" : " LEFT JOIN rectors rec ON rec.id = insp.rector_id";

    try {
        const [rows] = await executor.query(
            `SELECT insp.id,
                    insp.cancellation_id,
                    insp.rector_id,
                    insp.electrical_inspected,
                    insp.bed_mattress_inspected,
                    insp.hostel_property_inspected,
                    insp.furniture_inspected,
                    insp.room_key_submitted,
                    insp.inspection_remarks,
                    insp.inspection_status,
                    ${HC_UTC_SQL("insp.inspection_completed_at", "inspection_completed_at")},
                    ${HC_UTC_SQL("insp.created_at", "created_at")},
                    ${HC_UTC_SQL("insp.updated_at", "updated_at")},
                    ${joinSelect}
             FROM hostel_cancellation_inspections insp${joinClause}
             WHERE insp.cancellation_id = ?
             LIMIT 1${lockSql}`,
            [cancellationId]
        );
        return rows[0] || null;
    } catch (err) {
        if (err.code !== "ER_BAD_FIELD_ERROR") throw err;
        // Fallback when running against pre-migration schema before DROP COLUMN SQL is executed
        const [rows] = await executor.query(
            `SELECT insp.id,
                    insp.cancellation_id,
                    insp.rector_id,
                    insp.electrical_inspected,
                    insp.bed_mattress_inspected,
                    insp.hostel_property_inspected,
                    insp.furniture_inspected,
                    COALESCE(insp.key_returned, 0) AS room_key_submitted,
                    insp.inspection_remarks,
                    CASE
                        WHEN insp.electrical_inspected = 1
                         AND insp.bed_mattress_inspected = 1
                         AND insp.hostel_property_inspected = 1
                         AND insp.furniture_inspected = 1
                         AND COALESCE(insp.key_returned, 0) = 1
                        THEN 'Completed'
                        ELSE 'Pending'
                    END AS inspection_status,
                    ${HC_UTC_SQL("insp.inspection_completed_at", "inspection_completed_at")},
                    ${HC_UTC_SQL("insp.created_at", "created_at")},
                    ${HC_UTC_SQL("insp.updated_at", "updated_at")},
                    ${joinSelect}
             FROM hostel_cancellation_inspections insp${joinClause}
             WHERE insp.cancellation_id = ?
             LIMIT 1${lockSql}`,
            [cancellationId]
        );
        return rows[0] || null;
    }
};

const upsertCancellationInspection = async (
    executor,
    {
        cancellationId,
        rectorId,
        electricalInspected,
        bedMattressInspected,
        hostelPropertyInspected,
        furnitureInspected,
        roomKeySubmitted,
        inspectionRemarks,
        allChecked
    }
) => {
    const inspectionStatus = allChecked ? "Completed" : "Pending";
    const completedAtExpr = allChecked ? "UTC_TIMESTAMP()" : "NULL";
    const baseParams = [
        cancellationId,
        rectorId,
        electricalInspected ? 1 : 0,
        bedMattressInspected ? 1 : 0,
        hostelPropertyInspected ? 1 : 0,
        furnitureInspected ? 1 : 0,
        roomKeySubmitted ? 1 : 0,
        inspectionRemarks || null
    ];

    try {
        await executor.query(
            `INSERT INTO hostel_cancellation_inspections (
                cancellation_id,
                rector_id,
                electrical_inspected,
                bed_mattress_inspected,
                hostel_property_inspected,
                furniture_inspected,
                room_key_submitted,
                inspection_remarks,
                inspection_status,
                inspection_completed_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ${completedAtExpr})
             ON DUPLICATE KEY UPDATE
                rector_id = VALUES(rector_id),
                electrical_inspected = VALUES(electrical_inspected),
                bed_mattress_inspected = VALUES(bed_mattress_inspected),
                hostel_property_inspected = VALUES(hostel_property_inspected),
                furniture_inspected = VALUES(furniture_inspected),
                room_key_submitted = VALUES(room_key_submitted),
                inspection_remarks = VALUES(inspection_remarks),
                inspection_status = VALUES(inspection_status),
                inspection_completed_at = VALUES(inspection_completed_at)`,
            [...baseParams, inspectionStatus]
        );
    } catch (err) {
        if (err.code !== "ER_BAD_FIELD_ERROR") throw err;
        // Fallback when running against pre-migration schema before DROP COLUMN SQL is executed
        await executor.query(
            `INSERT INTO hostel_cancellation_inspections (
                cancellation_id,
                rector_id,
                electrical_inspected,
                bed_mattress_inspected,
                hostel_property_inspected,
                furniture_inspected,
                key_returned,
                inspection_remarks,
                inspection_completed_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ${completedAtExpr})
             ON DUPLICATE KEY UPDATE
                rector_id = VALUES(rector_id),
                electrical_inspected = VALUES(electrical_inspected),
                bed_mattress_inspected = VALUES(bed_mattress_inspected),
                hostel_property_inspected = VALUES(hostel_property_inspected),
                furniture_inspected = VALUES(furniture_inspected),
                key_returned = VALUES(key_returned),
                inspection_remarks = VALUES(inspection_remarks),
                inspection_completed_at = VALUES(inspection_completed_at)`,
            baseParams
        );
    }
};

const buildCancellationTimeline = (reqRow, inspectionRow, financialRow, checkoutRow, refundRows = []) => {
    const isRejected = reqRow.final_cancellation_status === "Rejected";
    const keySubmitted = Boolean(inspectionRow?.room_key_submitted) || reqRow.key_submission_status === "Submitted";
    const inspectionCompleted =
        reqRow.room_inspection_status === "Completed" ||
        inspectionRow?.inspection_status === "Completed" ||
        isFiveItemInspectionComplete(inspectionRow);

    const stages = [
        {
            key: "submitted",
            label: "Application & Parent OTP Verified",
            status: reqRow.parent_verified ? "completed" : "pending",
            timestamp: reqRow.parent_verified_at || reqRow.created_at,
            detail: reqRow.parent_verified
                ? `Submitted as ${reqRow.cancellation_code} · Parent email verified`
                : "Awaiting submission"
        },
        {
            key: "rector",
            label: "Rector Verification, Room Inspection & Key Submission",
            status:
                reqRow.rector_approval_status === "Approved"
                    ? "completed"
                    : reqRow.rector_approval_status === "Rejected"
                    ? "rejected"
                    : "active",
            timestamp: reqRow.rector_action_at || inspectionRow?.inspection_completed_at || null,
            detail:
                reqRow.rector_approval_status === "Approved"
                    ? "5-point room inspection & key submission cleared and forwarded to Admin"
                    : reqRow.rector_approval_status === "Rejected"
                    ? reqRow.rejection_reason || "Rejected by Rector"
                    : inspectionCompleted
                    ? "5-point room inspection & key submission completed — awaiting Rector approval"
                    : keySubmitted
                    ? "Room key recorded — complete remaining room inspection checklist items"
                    : "Pending Rector verification, 5-point room inspection, and key submission"
        },
        {
            key: "admin",
            label: "Admin Financial Verification & Final Approval",
            status:
                reqRow.admin_approval_status === "Approved"
                    ? "completed"
                    : reqRow.admin_approval_status === "Rejected"
                    ? "rejected"
                    : reqRow.rector_approval_status === "Approved"
                    ? "active"
                    : "upcoming",
            timestamp: reqRow.admin_approved_at || financialRow?.verified_at || null,
            detail:
                reqRow.admin_approval_status === "Approved"
                    ? `Final checkout pass generated · Approved refund ₹${Number(reqRow.approved_refund_amount || 0).toLocaleString("en-IN")}`
                    : reqRow.admin_approval_status === "Rejected"
                    ? reqRow.rejection_reason || "Rejected by Admin"
                    : reqRow.financial_clearance_status === "Verified"
                    ? "Financial clearance verified · Awaiting final checkout approval"
                    : "Awaiting Admin financial clearance & approval"
        },
        {
            key: "checkout",
            label: "Security Final Hostel Checkout",
            status:
                reqRow.security_checkout_status === "Completed"
                    ? "completed"
                    : isRejected
                    ? "cancelled"
                    : reqRow.admin_approval_status === "Approved"
                    ? "active"
                    : "upcoming",
            timestamp: checkoutRow?.actual_checkout_at || null,
            detail:
                reqRow.security_checkout_status === "Completed"
                    ? `Checked out by ${checkoutRow?.verified_by_security_name || "Security"}`
                    : reqRow.admin_approval_status === "Approved"
                    ? "Present Final Checkout QR Pass at Hostel Security Gate"
                    : "Final checkout pass issued after Admin approval"
        },
        {
            key: "refund",
            label: "Refund Settlement",
            status:
                reqRow.refund_status === "Successful" || reqRow.refund_status === "Not Required"
                    ? "completed"
                    : reqRow.refund_status === "Failed"
                    ? "failed"
                    : ["Processing", "Pending"].includes(reqRow.refund_status) ||
                      reqRow.security_checkout_status === "Completed"
                    ? "active"
                    : "upcoming",
            timestamp:
                refundRows.find((r) => r.refund_status === "Successful")?.completed_at ||
                refundRows[0]?.initiated_at ||
                null,
            detail:
                reqRow.refund_status === "Not Required"
                    ? "No Refund Required (₹0.00 settlement)"
                    : reqRow.refund_status === "Successful"
                    ? `Refund of ₹${Number(reqRow.approved_refund_amount || 0).toLocaleString("en-IN")} completed`
                    : reqRow.refund_status === "Failed"
                    ? refundRows.find((r) => r.refund_status === "Failed")?.failure_reason || "Refund failed — awaiting retry"
                    : reqRow.refund_status === "Processing"
                    ? "Refund initiated via Razorpay — awaiting confirmation"
                    : "Refund settlement processed after Security final checkout"
        },
        {
            key: "completed",
            label: "Room Deallocation & Cancellation Completion",
            status: reqRow.final_cancellation_status === "Completed" ? "completed" : isRejected ? "cancelled" : "upcoming",
            timestamp: reqRow.finalized_at || null,
            detail:
                reqRow.final_cancellation_status === "Completed"
                    ? "Bed released, hostel admission cancelled & completion email sent"
                    : "Final completion runs automatically after checkout and refund confirmation"
        }
    ];

    return stages;
};

module.exports = {
    INDIA_TIME_ZONE,
    HC_UTC_SQL,
    HC_DATE_SQL,
    normalizeHostelKey,
    doesHostelMatch,
    sanitizeText,
    maskEmail,
    normalizeLeavingDateYmd,
    getTodayIstYmd,
    buildApplicationContextHash,
    generateSecureOtp,
    hashCancellationOtp,
    hashVerificationToken,
    encryptQrToken,
    decryptQrToken,
    hashQrToken,
    generateCheckoutQrBundle,
    extractCheckoutTokenFromInput,
    formatIstDate,
    formatIstDateTime,
    toMoney,
    buildFinancialComputation,
    isFiveItemInspectionComplete,
    formatInspectionPayload,
    fetchCancellationInspection,
    upsertCancellationInspection,
    buildCancellationTimeline
};
