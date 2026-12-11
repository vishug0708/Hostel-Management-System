const crypto = require("crypto");

const INDIA_TIME_ZONE = "Asia/Kolkata";
const QR_ACTIVATION_MINUTES_BEFORE = 15;
const QR_EXPIRY_MINUTES_AFTER = 15;
const CRICKET_BOX_STAFF_ROLE = "cricket_box_staff";

const CRICKET_STAFF_ROLE_ALIASES = new Set([
    "cricket_box_staff",
    "cricket box staff",
    "cricketbox_qr_handler",
    "cricketbox qr handler",
    "cricket_box_qr_handler"
]);

const normalizeStaffRoleKey = (role) =>
    String(role || "")
        .trim()
        .toLowerCase()
        .replace(/[-]+/g, " ")
        .replace(/\s+/g, " ");

const isCricketBoxStaffRole = (role) => {
    const key = normalizeStaffRoleKey(role);
    return (
        CRICKET_STAFF_ROLE_ALIASES.has(key) ||
        CRICKET_STAFF_ROLE_ALIASES.has(key.replace(/\s+/g, "_"))
    );
};

const canonicalizeStaffRole = (role) => {
    if (isCricketBoxStaffRole(role)) {
        return CRICKET_BOX_STAFF_ROLE;
    }
    return String(role || "").trim();
};

const formatStaffRoleLabel = (role) => {
    if (isCricketBoxStaffRole(role)) {
        return "Cricket Box Staff";
    }
    return String(role || "Staff").trim() || "Staff";
};

const getCricketQrSecret = () => {
    const secret =
        process.env.CRICKET_QR_SECRET ||
        process.env.GATEPASS_TOKEN_SECRET ||
        process.env.JWT_SECRET ||
        process.env.JWT_SECRET_KEY ||
        "";

    if (!secret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("CRICKET_QR_SECRET or JWT_SECRET must be configured in production.");
        }
        return "dev-only-cricket-qr-secret-change-in-prod";
    }
    return secret;
};

const hashQrToken = (token) =>
    crypto.createHash("sha256").update(String(token || "")).digest("hex");

const signQrPayload = (payloadPart) =>
    crypto
        .createHmac("sha256", getCricketQrSecret())
        .update(String(payloadPart))
        .digest("hex")
        .slice(0, 32);

const generateCricketQrToken = (bookingId) => {
    const cleanId = Number(bookingId);
    const nonce = crypto.randomBytes(16).toString("hex");
    const base = `CB1.${cleanId}.${nonce}`;
    const sig = signQrPayload(base);
    return `${base}.${sig}`;
};

const verifySignedQrFormat = (token) => {
    const raw = String(token || "").trim();
    if (!raw) return { isFormatRecognized: false, isValidSignature: false, bookingId: null };

    if (raw.startsWith("CB1.")) {
        const parts = raw.split(".");
        if (parts.length !== 4) {
            return { isFormatRecognized: true, isValidSignature: false, bookingId: null };
        }
        const [prefix, bookingIdStr, nonce, providedSig] = parts;
        const bookingId = Number(bookingIdStr);
        if (!Number.isInteger(bookingId) || bookingId <= 0 || !/^[a-f0-9]{16,64}$/i.test(nonce)) {
            return { isFormatRecognized: true, isValidSignature: false, bookingId: null };
        }
        const expectedSig = signQrPayload(`${prefix}.${bookingIdStr}.${nonce}`);
        const bufProvided = Buffer.from(providedSig, "utf8");
        const bufExpected = Buffer.from(expectedSig, "utf8");
        const isMatch =
            bufProvided.length === bufExpected.length &&
            crypto.timingSafeEqual(bufProvided, bufExpected);
        return {
            isFormatRecognized: true,
            isValidSignature: isMatch,
            bookingId: isMatch ? bookingId : null
        };
    }

    // Legacy 64-char hex token compatibility (existing paid bookings in DB)
    if (/^[a-f0-9]{64}$/i.test(raw)) {
        return { isFormatRecognized: true, isValidSignature: true, bookingId: null, isLegacyHex: true };
    }

    return { isFormatRecognized: false, isValidSignature: false, bookingId: null };
};

const getIndiaDateTimeParts = (date = new Date()) => {
    const parsed = date instanceof Date ? date : new Date(date);
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: INDIA_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23"
    }).formatToParts(parsed);

    const getPart = (type) => parts.find((part) => part.type === type)?.value || "00";

    return {
        date: `${getPart("year")}-${getPart("month")}-${getPart("day")}`,
        time: `${getPart("hour")}:${getPart("minute")}:${getPart("second")}`,
        now: parsed
    };
};

const normalizeDateOnly = (value) => {
    if (!value) return "";
    if (value instanceof Date) {
        if (Number.isNaN(value.getTime())) return "";
        return getIndiaDateTimeParts(value).date;
    }

    const raw = String(value).trim();
    if (!raw) return "";

    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
        return raw;
    }

    // Extract calendar date in IST when serialized from MySQL DATE via mysql2
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) {
        return getIndiaDateTimeParts(parsed).date;
    }

    const prefixMatch = raw.match(/^(\d{4}-\d{2}-\d{2})/);
    return prefixMatch ? prefixMatch[1] : "";
};

const normalizeTimeHms = (value, fallback = "00:00:00") => {
    if (!value) return fallback;
    const raw = String(value).trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return fallback;
    const hh = String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, "0");
    const ss = String(Math.min(59, Math.max(0, Number(match[3] || 0)))).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
};

const addDaysToDateString = (dateStr, days) => {
    const clean = normalizeDateOnly(dateStr);
    if (!clean) return "";
    const [year, month, day] = clean.split("-").map(Number);
    const utc = new Date(Date.UTC(year, month - 1, day + Number(days || 0)));
    return utc.toISOString().slice(0, 10);
};

const makeIndiaDate = (dateStr, timeHms) => {
    const cleanDate = normalizeDateOnly(dateStr);
    const cleanTime = normalizeTimeHms(timeHms);
    if (!cleanDate) return null;
    const parsed = new Date(`${cleanDate}T${cleanTime}+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toMysqlUtcDatetime = (date) => {
    if (!date) return null;
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return null;
    return d.toISOString().slice(0, 19).replace("T", " ");
};

const formatIstTimeLabel = (timeHms) => {
    const hms = normalizeTimeHms(timeHms, "");
    if (!hms) return "—";
    const [hhStr, mmStr] = hms.split(":");
    const hh = Number(hhStr);
    const period = hh >= 12 ? "PM" : "AM";
    const hour12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${hour12}:${mmStr} ${period}`;
};

const formatIstDateTimeDisplay = (instant) => {
    if (!instant) return "—";
    const d = instant instanceof Date ? instant : new Date(instant);
    if (Number.isNaN(d.getTime())) return "—";
    const datePart = d.toLocaleDateString("en-GB", {
        timeZone: INDIA_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
    const timePart = d.toLocaleTimeString("en-US", {
        timeZone: INDIA_TIME_ZONE,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
    return `${datePart}, ${timePart}`;
};

const formatDurationLabel = (minutes) => {
    const total = Number(minutes || 0);
    if (!Number.isFinite(total) || total <= 0) return "—";
    const hrs = Math.floor(total / 60);
    const mins = total % 60;
    if (hrs > 0 && mins > 0) return `${hrs} hr${hrs > 1 ? "s" : ""} ${mins} min`;
    if (hrs > 0) return `${hrs} hour${hrs > 1 ? "s" : ""}`;
    return `${mins} minutes`;
};

const computeSlotWindow = ({ bookingDate, startTime, endTime }) => {
    const startDate = normalizeDateOnly(bookingDate);
    const startHms = normalizeTimeHms(startTime, "00:00:00");
    const endHms = normalizeTimeHms(endTime, "00:00:00");

    if (!startDate) return null;

    const isOvernight = endHms <= startHms;
    const endDate = isOvernight ? addDaysToDateString(startDate, 1) : startDate;

    const startInstant = makeIndiaDate(startDate, startHms);
    const endInstant = makeIndiaDate(endDate, endHms);

    if (!startInstant || !endInstant) return null;

    const activatesAtInstant = new Date(
        startInstant.getTime() - QR_ACTIVATION_MINUTES_BEFORE * 60 * 1000
    );
    const expiresAtInstant = new Date(
        endInstant.getTime() + QR_EXPIRY_MINUTES_AFTER * 60 * 1000
    );
    const durationMinutes = Math.round(
        (endInstant.getTime() - startInstant.getTime()) / 60000
    );

    return {
        bookingDate: startDate,
        endDate,
        startHms,
        endHms,
        isOvernight,
        durationMinutes,
        durationLabel: formatDurationLabel(durationMinutes),
        startInstant,
        endInstant,
        activatesAtInstant,
        expiresAtInstant,
        activatesAtIso: activatesAtInstant.toISOString(),
        expiresAtIso: expiresAtInstant.toISOString(),
        activatesAtMysqlUtc: toMysqlUtcDatetime(activatesAtInstant),
        expiresAtMysqlUtc: toMysqlUtcDatetime(expiresAtInstant),
        timeSlotLabel: `${formatIstTimeLabel(startHms)} - ${formatIstTimeLabel(endHms)}`
    };
};

/**
 * Evaluates deterministic Cricket Booking & QR lifecycle state.
 * Distinguishes: Pending Approval, Payment Pending, Confirmed (Awaiting Slot),
 * Confirmed (QR Active), Verified (Used by Staff), Expired (Unused), Cancelled/Rejected.
 */
const evaluateBookingLifecycle = (row, nowInput = new Date()) => {
    const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
    const bookingStatus = String(row.booking_status || "Pending Approval").trim();
    const paymentStatus = String(row.payment_status || "Pending").trim();
    const qrStatus = String(row.qr_status || "").trim();
    const usedAt = row.qr_verified_at || row.used_at || null;
    const window = computeSlotWindow({
        bookingDate: row.booking_date,
        startTime: row.start_time,
        endTime: row.end_time
    });

    const base = {
        booking_date: window ? window.bookingDate : normalizeDateOnly(row.booking_date),
        start_time: window ? window.startHms : normalizeTimeHms(row.start_time, ""),
        end_time: window ? window.endHms : normalizeTimeHms(row.end_time, ""),
        duration_minutes: window ? window.durationMinutes : null,
        duration_label: window ? window.durationLabel : "—",
        time_slot_label: window ? window.timeSlotLabel : "—",
        activates_at: window ? window.activatesAtIso : null,
        expires_at: window ? window.expiresAtIso : null,
        activates_at_label: window ? formatIstDateTimeDisplay(window.activatesAtInstant) : "—",
        expires_at_label: window ? formatIstDateTimeDisplay(window.expiresAtInstant) : "—",
        is_verified: false,
        is_expired: false,
        can_pay: false,
        can_show_qr: false,
        can_view_details: true
    };

    if (bookingStatus === "Rejected" || qrStatus === "Revoked") {
        return {
            ...base,
            qr_state: "CANCELLED",
            display_status: bookingStatus === "Rejected" ? "Rejected" : "Revoked",
            verification_status: bookingStatus === "Rejected" ? "Rejected" : "Revoked",
            qr_status_label: bookingStatus === "Rejected" ? "Cancelled" : "Revoked"
        };
    }

    if (bookingStatus === "Pending Approval") {
        return {
            ...base,
            qr_state: "PENDING_APPROVAL",
            display_status: "Pending Approval",
            verification_status: "Pending Approval",
            qr_status_label: "Pending Rector Approval"
        };
    }

    if (paymentStatus !== "Paid") {
        return {
            ...base,
            qr_state: "PAYMENT_PENDING",
            display_status: paymentStatus === "Failed" ? "Payment Failed" : "Payment Pending",
            verification_status: "Payment Pending",
            qr_status_label: "Awaiting Payment",
            can_pay: bookingStatus === "Confirmed"
        };
    }

    // Verified by staff (QR scanned & confirmed)
    if (qrStatus === "Used" || Boolean(usedAt)) {
        return {
            ...base,
            qr_state: "USED",
            display_status: "Verified",
            verification_status: "Verified",
            qr_status_label: "Verified",
            is_verified: true,
            can_view_details: false // Disabled on Student My Bookings once verified
        };
    }

    if (bookingStatus === "Completed") {
        return {
            ...base,
            qr_state: "USED",
            display_status: "Verified",
            verification_status: "Verified",
            qr_status_label: "Verified",
            is_verified: true,
            can_view_details: false
        };
    }

    // Paid & Confirmed & Unused: evaluate slot window [start - 15m, end + 15m]
    if (window) {
        const nowMs = now.getTime();
        if (nowMs < window.activatesAtInstant.getTime()) {
            return {
                ...base,
                qr_state: "NOT_YET_ACTIVE",
                display_status: "Confirmed",
                verification_status: "Awaiting Slot",
                qr_status_label: "Not Yet Active"
            };
        }

        if (nowMs >= window.expiresAtInstant.getTime()) {
            return {
                ...base,
                qr_state: "EXPIRED",
                display_status: "Expired",
                verification_status: "Expired",
                qr_status_label: "Expired",
                is_expired: true,
                can_view_details: true // Expired unused bookings stay viewable so student sees expiry
            };
        }
    }

    return {
        ...base,
        qr_state: "ACTIVE",
        display_status: "Confirmed",
        verification_status: "QR Active",
        qr_status_label: "Active",
        can_show_qr: true
    };
};

module.exports = {
    INDIA_TIME_ZONE,
    QR_ACTIVATION_MINUTES_BEFORE,
    QR_EXPIRY_MINUTES_AFTER,
    CRICKET_BOX_STAFF_ROLE,
    normalizeStaffRoleKey,
    isCricketBoxStaffRole,
    canonicalizeStaffRole,
    formatStaffRoleLabel,
    hashQrToken,
    generateCricketQrToken,
    verifySignedQrFormat,
    getIndiaDateTimeParts,
    normalizeDateOnly,
    normalizeTimeHms,
    addDaysToDateString,
    makeIndiaDate,
    toMysqlUtcDatetime,
    formatIstTimeLabel,
    formatIstDateTimeDisplay,
    formatDurationLabel,
    computeSlotWindow,
    evaluateBookingLifecycle
};
