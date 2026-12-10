const crypto = require("crypto");

const INDIA_TIME_ZONE = "Asia/Kolkata";
const MAX_VISITOR_EXIT_TIME = "23:30";
const MAX_VISITOR_EXIT_TIME_HMS = "23:30:00";
const MAX_VISITOR_EXIT_LABEL = "11:30 PM";

const ACTIVE_REQUEST_STATUSES = [
    "Awaiting Approval",
    "Awaiting Entry",
    "Partially Entered",
    "In Progress",
    "Partially Completed",
    "Overdue"
];

const ACTIVE_REQUEST_STATUS_SET = new Set(ACTIVE_REQUEST_STATUSES);

const VISITOR_UTC_SQL = (col, alias) =>
    `CASE WHEN ${col} IS NOT NULL THEN DATE_FORMAT(${col}, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS ${alias}`;

const VISITOR_DATE_SQL = (col, alias) =>
    `DATE_FORMAT(${col}, '%Y-%m-%d') AS ${alias}`;

const VISITOR_TIME_SQL = (col, alias) =>
    `TIME_FORMAT(${col}, '%H:%i:%s') AS ${alias}`;

const getVisitorSecret = () => {
    const secret =
        process.env.VISITOR_QR_SECRET ||
        process.env.GATEPASS_TOKEN_SECRET ||
        process.env.JWT_SECRET ||
        process.env.JWT_SECRET_KEY ||
        "";

    if (!secret) {
        if (process.env.NODE_ENV === "production") {
            throw new Error("VISITOR_QR_SECRET or JWT_SECRET must be configured in production.");
        }
        return "dev-only-visitor-pass-secret-change-in-prod";
    }
    return secret;
};

const getEncryptionKey = () =>
    crypto.createHash("sha256").update(`visitor-qr-enc:${getVisitorSecret()}`).digest();

const getMediaSecret = () =>
    crypto.createHash("sha256").update(`visitor-media-hmac:${getVisitorSecret()}`).digest();

const getVisitingHoursConfig = () => {
    const startRaw = String(process.env.VISITOR_HOURS_START || "00:00").trim();
    const envEndRaw = String(process.env.VISITOR_HOURS_END || MAX_VISITOR_EXIT_TIME).trim();
    const startHms = normalizeTimeHms(startRaw, "00:00:00");
    const parsedEndHms = normalizeTimeHms(envEndRaw, MAX_VISITOR_EXIT_TIME_HMS);
    const endHms = parsedEndHms > MAX_VISITOR_EXIT_TIME_HMS ? MAX_VISITOR_EXIT_TIME_HMS : parsedEndHms;
    return {
        start: startHms.slice(0, 5),
        end: endHms.slice(0, 5),
        maxExit: MAX_VISITOR_EXIT_TIME,
        maxExitHms: MAX_VISITOR_EXIT_TIME_HMS,
        maxExitDisplay: MAX_VISITOR_EXIT_LABEL,
        startHms,
        endHms
    };
};

const validateVisitorScheduleWindow = ({
    entryDate,
    exitDate = null,
    entryTime,
    exitTime,
    now = new Date(),
    checkNotPastToday = true
}) => {
    const cleanEntryDate = String(entryDate || "").trim();
    const cleanExitDate = exitDate !== undefined && exitDate !== null && String(exitDate).trim() !== ""
        ? String(exitDate).trim()
        : cleanEntryDate;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanEntryDate)) {
        return { valid: false, message: "Please select a valid visit entry date (YYYY-MM-DD)." };
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanExitDate)) {
        return { valid: false, message: "Please select a valid visit exit date (YYYY-MM-DD)." };
    }

    if (cleanExitDate !== cleanEntryDate) {
        return {
            valid: false,
            message: "Entry date and exit date must be identical. Overnight visitor stays are not allowed."
        };
    }

    const entryHms = normalizeTimeHms(entryTime);
    const exitHms = normalizeTimeHms(exitTime);
    if (!entryHms || !exitHms) {
        return { valid: false, message: "Please select valid scheduled entry and exit times." };
    }

    const hours = getVisitingHoursConfig();
    if (exitHms > MAX_VISITOR_EXIT_TIME_HMS || exitHms > hours.endHms) {
        return {
            valid: false,
            message: `Visitor exit time cannot be later than ${MAX_VISITOR_EXIT_LABEL}.`
        };
    }

    if (exitHms <= entryHms) {
        return {
            valid: false,
            message: "Scheduled exit time must be strictly after scheduled entry time."
        };
    }

    if (hours.startHms > "00:00:00" && entryHms < hours.startHms) {
        return {
            valid: false,
            message: `Scheduled entry time cannot be earlier than ${formatIstTimeDisplay(hours.startHms)}.`
        };
    }

    const indiaNow = getIndiaNowParts(now);
    if (cleanEntryDate < indiaNow.date) {
        return { valid: false, message: "Past dates are not allowed for visitor requests." };
    }

    const entryUtc = istDateTimeToUtcDate(cleanEntryDate, entryHms);
    const exitUtc = istDateTimeToUtcDate(cleanEntryDate, exitHms);
    if (!entryUtc || !exitUtc) {
        return { valid: false, message: "Invalid visit date or time." };
    }

    if (checkNotPastToday && cleanEntryDate === indiaNow.date && entryUtc.getTime() < now.getTime()) {
        return {
            valid: false,
            message: "Scheduled entry time cannot be in the past for today's visit."
        };
    }

    return {
        valid: true,
        visitDate: cleanEntryDate,
        entryHms,
        exitHms,
        entryUtc,
        exitUtc
    };
};

const normalizeHostelKey = (value) => {
    if (!value) return "";
    return String(value)
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/\s+hostel$/i, "")
        .trim();
};

const normalizeDateYmd = (value) => {
    if (!value) return null;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return getIndiaNowParts(value).date;
    }
    const trimmed = String(value).trim();
    const exact = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (exact) return exact[1];

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        return getIndiaNowParts(parsed).date;
    }
    const prefix = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    return prefix ? prefix[1] : null;
};

const normalizeTimeHms = (value, fallback = null) => {
    if (!value) return fallback;
    const trimmed = String(value).trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return fallback;

    const hhNum = Number(match[1]);
    const mmNum = Number(match[2]);
    const ssNum = Number(match[3] || 0);
    if (
        !Number.isInteger(hhNum) || hhNum < 0 || hhNum > 23 ||
        !Number.isInteger(mmNum) || mmNum < 0 || mmNum > 59 ||
        !Number.isInteger(ssNum) || ssNum < 0 || ssNum > 59
    ) {
        return fallback;
    }

    return `${String(hhNum).padStart(2, "0")}:${String(mmNum).padStart(2, "0")}:${String(ssNum).padStart(2, "0")}`;
};

const getIndiaNowParts = (dateObj = new Date()) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: INDIA_TIME_ZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
    }).formatToParts(dateObj);

    const map = {};
    for (const part of parts) {
        if (part.type !== "literal") map[part.type] = part.value;
    }
    const hour = map.hour === "24" ? "00" : map.hour;
    return {
        date: `${map.year}-${map.month}-${map.day}`,
        time: `${hour}:${map.minute}:${map.second}`
    };
};

const istDateTimeToUtcDate = (ymdValue, hmsValue) => {
    const ymd = normalizeDateYmd(ymdValue);
    const hms = normalizeTimeHms(hmsValue);
    if (!ymd || !hms) return null;
    const d = new Date(`${ymd}T${hms}+05:30`);
    return Number.isNaN(d.getTime()) ? null : d;
};

const toMysqlUtcDatetime = (dateObj) => {
    if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) return null;
    const iso = dateObj.toISOString();
    return `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
};

const toIsoUtcString = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value.toISOString();
    }
    const str = String(value).trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(str)) {
        return str;
    }
    if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(str)) {
        return `${str.replace(" ", "T")}Z`;
    }
    const parsed = new Date(str);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
};

const formatIstDateDisplay = (ymd) => {
    const clean = normalizeDateYmd(ymd);
    if (!clean) return "—";
    const d = new Date(`${clean}T00:00:00+05:30`);
    if (Number.isNaN(d.getTime())) return clean;
    return d.toLocaleDateString("en-GB", {
        timeZone: INDIA_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

const formatIstTimeDisplay = (hms) => {
    const clean = normalizeTimeHms(hms);
    if (!clean) return "—";
    const [hh, mm] = clean.split(":").map(Number);
    const suffix = hh >= 12 ? "PM" : "AM";
    const h12 = hh % 12 || 12;
    return `${String(h12).padStart(2, "0")}:${String(mm).padStart(2, "0")} ${suffix}`;
};

const formatIstDateTimeDisplay = (utcIsoOrDate) => {
    if (!utcIsoOrDate) return "—";
    const d = utcIsoOrDate instanceof Date ? utcIsoOrDate : new Date(utcIsoOrDate);
    if (Number.isNaN(d.getTime())) return "—";
    const formatted = d.toLocaleString("en-GB", {
        timeZone: INDIA_TIME_ZONE,
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
    return formatted.replace(/\b(am|pm)\b/gi, (m) => m.toUpperCase());
};

const computeMinuteDiff = (laterDate, earlierDate) => {
    if (!(laterDate instanceof Date) || !(earlierDate instanceof Date)) return 0;
    const diffMs = laterDate.getTime() - earlierDate.getTime();
    if (diffMs <= 0) return 0;
    return Math.max(1, Math.ceil(diffMs / 60000));
};

const formatLateDurationText = (minutes) => {
    const mins = Number(minutes || 0);
    if (!Number.isFinite(mins) || mins <= 0) return null;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h > 0 && m > 0) return `${h}h ${m}m`;
    if (h > 0) return `${h}h`;
    return `${m}m`;
};

const sanitizeText = (value, maxLen = 250) => {
    if (value === undefined || value === null) return "";
    return String(value)
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .replace(/[<>]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, maxLen);
};

const isValidEmail = (email) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || "").trim()) &&
    String(email).trim().length <= 160;

const normalizePhone = (phone) => {
    const raw = String(phone || "").trim();
    const digits = raw.replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) {
        return digits.slice(2);
    }
    if (digits.length === 11 && digits.startsWith("0")) {
        return digits.slice(1);
    }
    return digits;
};

const isValidPhone = (phone) => /^[6-9]\d{9}$/.test(normalizePhone(phone)) || /^\d{10,13}$/.test(normalizePhone(phone));

const generateQrTokenBundle = (passCode) => {
    const rawToken = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");

    const key = getEncryptionKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([cipher.update(rawToken, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();
    const tokenEncrypted = [
        iv.toString("base64url"),
        authTag.toString("base64url"),
        encrypted.toString("base64url")
    ].join(".");

    const qrPayload = `VP1.${passCode}.${rawToken}`;
    return {
        rawToken,
        tokenHash,
        tokenEncrypted,
        qrPayload
    };
};

const decryptQrToken = (tokenEncrypted) => {
    if (!tokenEncrypted || typeof tokenEncrypted !== "string") return null;
    const parts = tokenEncrypted.split(".");
    if (parts.length !== 3) return null;
    try {
        const iv = Buffer.from(parts[0], "base64url");
        const authTag = Buffer.from(parts[1], "base64url");
        const ciphertext = Buffer.from(parts[2], "base64url");
        const key = getEncryptionKey();
        const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
        decipher.setAuthTag(authTag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    } catch {
        return null;
    }
};

const buildQrPayloadForMember = (member) => {
    if (!member?.pass_code || !member?.qr_token_encrypted) return null;
    const rawToken = decryptQrToken(member.qr_token_encrypted);
    if (!rawToken) return null;
    return `VP1.${member.pass_code}.${rawToken}`;
};

const extractTokenFromScanInput = (input) => {
    const clean = String(input || "").trim();
    if (!clean) return { valid: false, passCodeHint: null, rawToken: "", tokenHash: "" };

    // Expect VP1.<passCode>.<rawToken> or raw 43-char base64url token
    if (clean.startsWith("VP1.")) {
        const parts = clean.split(".");
        if (parts.length !== 3 || !parts[1] || !parts[2]) {
            return { valid: false, passCodeHint: null, rawToken: "", tokenHash: "" };
        }
        const passCodeHint = parts[1].trim();
        const rawToken = parts[2].trim();
        if (!/^[A-Za-z0-9_-]{20,128}$/.test(rawToken)) {
            return { valid: false, passCodeHint, rawToken: "", tokenHash: "" };
        }
        const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
        return { valid: true, passCodeHint, rawToken, tokenHash };
    }

    if (/^[A-Za-z0-9_-]{32,128}$/.test(clean)) {
        const tokenHash = crypto.createHash("sha256").update(clean).digest("hex");
        return { valid: true, passCodeHint: null, rawToken: clean, tokenHash };
    }

    return { valid: false, passCodeHint: null, rawToken: "", tokenHash: "" };
};

const createSignedPhotoToken = (memberId, ttlSeconds = 7200) => {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    const payload = `${Number(memberId)}:${exp}`;
    const sig = crypto
        .createHmac("sha256", getMediaSecret())
        .update(payload)
        .digest("base64url");
    return { exp, sig };
};

const verifySignedPhotoToken = (memberId, expStr, sigStr) => {
    const id = Number(memberId);
    const exp = Number(expStr);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(exp)) {
        return false;
    }
    if (Math.floor(Date.now() / 1000) > exp) {
        return false;
    }
    const expectedSig = crypto
        .createHmac("sha256", getMediaSecret())
        .update(`${id}:${exp}`)
        .digest("base64url");

    const providedBuf = Buffer.from(String(sigStr || ""));
    const expectedBuf = Buffer.from(expectedSig);
    if (providedBuf.length !== expectedBuf.length) {
        return false;
    }
    return crypto.timingSafeEqual(providedBuf, expectedBuf);
};

const buildSignedPhotoUrl = (memberId) => {
    const { exp, sig } = createSignedPhotoToken(memberId);
    return `/api/visitor-media/photo/${memberId}?exp=${exp}&sig=${encodeURIComponent(sig)}`;
};

const getScheduledEntryUtcDate = (request) => {
    if (!request) return null;
    return istDateTimeToUtcDate(request.visit_date, request.scheduled_entry_time);
};

const getMaxCeilingUtcDate = (ymdValue) => {
    const clean = normalizeDateYmd(ymdValue);
    if (!clean) return null;
    return istDateTimeToUtcDate(clean, MAX_VISITOR_EXIT_TIME_HMS);
};

const getScheduledExitUtcDate = (request) => {
    if (!request) return null;
    let scheduled = null;
    if (request.qr_valid_until) {
        const d = new Date(toIsoUtcString(request.qr_valid_until) || request.qr_valid_until);
        if (!Number.isNaN(d.getTime())) scheduled = d;
    }
    if (!scheduled) {
        scheduled = istDateTimeToUtcDate(request.visit_date, request.scheduled_exit_time);
    }
    const maxCeiling = getMaxCeilingUtcDate(request.visit_date);
    if (scheduled && maxCeiling && scheduled.getTime() > maxCeiling.getTime()) {
        return maxCeiling;
    }
    return scheduled;
};

const computeEffectiveMemberStatus = (member, rectorStatus, scheduledExitUtcDate, now = new Date()) => {
    if (rectorStatus === "Rejected" || member.visit_status === "Rejected") {
        return "Rejected";
    }
    if (rectorStatus === "Pending" || member.visit_status === "Pending Approval") {
        return "Pending Approval";
    }
    if (member.actual_exit_time) {
        return member.visit_status === "Late Exit" || Number(member.late_exit_minutes || 0) > 0
            ? "Late Exit"
            : "Exited";
    }
    if (member.actual_entry_time) {
        if (scheduledExitUtcDate && now.getTime() > scheduledExitUtcDate.getTime()) {
            return "Overdue";
        }
        return "Inside Hostel";
    }
    if (member.visit_status === "Expired") {
        return "Expired";
    }
    if (scheduledExitUtcDate && now.getTime() > scheduledExitUtcDate.getTime()) {
        return "Expired";
    }
    return "Awaiting Entry";
};

const computeEffectiveRequestStatus = (request, members, now = new Date()) => {
    if (request.rector_status === "Rejected") return "Rejected";
    if (request.rector_status === "Pending") return "Awaiting Approval";

    const exitUtc = getScheduledExitUtcDate(request);
    const statuses = (members || []).map((m) =>
        computeEffectiveMemberStatus(m, request.rector_status, exitUtc, now)
    );

    if (statuses.length === 0) {
        return request.visit_status || "Awaiting Entry";
    }

    const insideCount = statuses.filter((s) => s === "Inside Hostel" || s === "Overdue").length;
    const awaitingCount = statuses.filter((s) => s === "Awaiting Entry").length;
    const doneCount = statuses.filter((s) => s === "Exited" || s === "Late Exit").length;
    const expiredCount = statuses.filter((s) => s === "Expired").length;

    const isPastExit = exitUtc ? now.getTime() > exitUtc.getTime() : false;

    if (insideCount > 0 && (isPastExit || statuses.includes("Overdue"))) {
        return "Overdue";
    }
    if (insideCount > 0 && awaitingCount === 0 && doneCount === 0) {
        return "In Progress";
    }
    if (insideCount > 0 && awaitingCount > 0 && doneCount === 0) {
        return "Partially Entered";
    }
    if (doneCount > 0 && (insideCount > 0 || awaitingCount > 0)) {
        return "Partially Completed";
    }
    if (doneCount === 0 && awaitingCount === 0 && insideCount === 0 && expiredCount > 0) {
        return "Expired";
    }
    if (awaitingCount > 0 && insideCount === 0 && doneCount === 0) {
        return "Awaiting Entry";
    }
    if (doneCount > 0 && insideCount === 0 && awaitingCount === 0) {
        return "Completed";
    }

    return request.visit_status || "Awaiting Entry";
};

const syncVisitorRequestStateInExecutor = async (executor, requestId, now = new Date()) => {
    const [reqRows] = await executor.query(
        `SELECT id, rector_status, visit_status,
                DATE_FORMAT(visit_date, '%Y-%m-%d') AS visit_date,
                TIME_FORMAT(scheduled_exit_time, '%H:%i:%s') AS scheduled_exit_time,
                ${VISITOR_UTC_SQL("qr_valid_until", "qr_valid_until")}
         FROM visitor_requests
         WHERE id = ?
         LIMIT 1`,
        [requestId]
    );
    if (reqRows.length === 0) return null;

    const reqRow = reqRows[0];
    const [memberRows] = await executor.query(
        `SELECT id, visit_status,
                ${VISITOR_UTC_SQL("actual_entry_time", "actual_entry_time")},
                ${VISITOR_UTC_SQL("actual_exit_time", "actual_exit_time")},
                late_exit_minutes
         FROM visitor_members
         WHERE visitor_request_id = ?
         ORDER BY visitor_number ASC`,
        [requestId]
    );

    const exitUtc = getScheduledExitUtcDate(reqRow);
    for (const m of memberRows) {
        const eff = computeEffectiveMemberStatus(m, reqRow.rector_status, exitUtc, now);
        if (eff === "Expired" && m.visit_status !== "Expired") {
            await executor.query(
                `UPDATE visitor_members SET visit_status = 'Expired' WHERE id = ?`,
                [m.id]
            );
            m.visit_status = "Expired";
        } else if (eff === "Overdue" && m.visit_status !== "Overdue") {
            try {
                await executor.query(
                    `UPDATE visitor_members SET visit_status = 'Overdue' WHERE id = ?`,
                    [m.id]
                );
                m.visit_status = "Overdue";
            } catch {
                // Keep existing ENUM compatibility if pre-migration schema lacks 'Overdue' on visitor_members
            }
        }
    }

    const effReq = computeEffectiveRequestStatus(reqRow, memberRows, now);
    if (effReq !== reqRow.visit_status) {
        await executor.query(
            `UPDATE visitor_requests SET visit_status = ? WHERE id = ?`,
            [effReq, requestId]
        );
    }

    return {
        requestStatus: effReq,
        memberStatuses: memberRows.map((m) => ({
            id: m.id,
            visit_status: computeEffectiveMemberStatus(m, reqRow.rector_status, exitUtc, now)
        }))
    };
};

const formatMemberForResponse = (
    member,
    request,
    { includeQrPayload = false, now = new Date() } = {}
) => {
    const exitUtc = getScheduledExitUtcDate(request);
    const effectiveStatus = computeEffectiveMemberStatus(
        member,
        request.rector_status,
        exitUtc,
        now
    );
    const isPastExit = exitUtc ? now.getTime() > exitUtc.getTime() : false;
    const isOverdueInside =
        effectiveStatus === "Overdue" ||
        (Boolean(member.actual_entry_time) && !member.actual_exit_time && isPastExit);
    const overdueMinutes = isOverdueInside ? computeMinuteDiff(now, exitUtc) : 0;

    let photoUrl = null;
    if (member.photo_storage === "external" && member.photo_external_url) {
        photoUrl = member.photo_external_url;
    } else if (member.photo_size) {
        photoUrl = buildSignedPhotoUrl(member.id);
    }

    const canExposeQr =
        includeQrPayload &&
        request.rector_status === "Approved" &&
        effectiveStatus !== "Rejected" &&
        Boolean(member.qr_token_encrypted);

    return {
        id: Number(member.id),
        visitor_number: Number(member.visitor_number),
        pass_code: member.pass_code || null,
        full_name: member.full_name,
        relationship: member.relationship,
        phone: member.phone,
        email: member.email,
        photo_url: photoUrl,
        photo_mime: member.photo_mime || null,
        visit_status: effectiveStatus,
        is_overdue: isOverdueInside,
        overdue_minutes: overdueMinutes,
        overdue_text: overdueMinutes > 0 ? formatLateDurationText(overdueMinutes) : null,
        actual_entry_time: toIsoUtcString(member.actual_entry_time),
        actual_entry_time_ist: formatIstDateTimeDisplay(member.actual_entry_time),
        actual_exit_time: toIsoUtcString(member.actual_exit_time),
        actual_exit_time_ist: formatIstDateTimeDisplay(member.actual_exit_time),
        entry_verified_by: member.entry_verified_by ? Number(member.entry_verified_by) : null,
        entry_security_name: member.entry_security_name || null,
        exit_verified_by: member.exit_verified_by ? Number(member.exit_verified_by) : null,
        exit_security_name: member.exit_security_name || null,
        late_exit_minutes: member.late_exit_minutes ? Number(member.late_exit_minutes) : null,
        late_exit_text: member.late_exit_minutes ? formatLateDurationText(member.late_exit_minutes) : null,
        email_status: member.email_status || "Not Required",
        email_attempts: Number(member.email_attempts || 0),
        email_sent_at: toIsoUtcString(member.email_sent_at),
        email_error: member.email_error || null,
        qr_payload: canExposeQr ? buildQrPayloadForMember(member) : null
    };
};

const formatRequestSummary = (request, members = [], now = new Date()) => {
    const exitUtc = getScheduledExitUtcDate(request);
    const effectiveStatus = computeEffectiveRequestStatus(request, members, now);
    const formattedMembers = members.map((m) =>
        formatMemberForResponse(m, request, { includeQrPayload: false, now })
    );
    const visitorNames = formattedMembers.map((m) => m.full_name).filter(Boolean);

    return {
        id: Number(request.id),
        request_code: request.request_code,
        student_id: Number(request.student_id),
        student_name: request.student_name || null,
        student_email: request.student_email || null,
        student_mobile: request.student_mobile || null,
        student_photo: request.student_photo || null,
        hostel_name: request.hostel_name,
        room_no: request.room_no || null,
        block: request.block || null,
        total_visitors: Number(request.total_visitors),
        visitor_names: visitorNames,
        visitor_names_display: visitorNames.join(", ") || "—",
        visit_date: normalizeDateYmd(request.visit_date),
        visit_date_display: formatIstDateDisplay(request.visit_date),
        scheduled_entry_time: normalizeTimeHms(request.scheduled_entry_time),
        scheduled_entry_display: formatIstTimeDisplay(request.scheduled_entry_time),
        scheduled_exit_time: normalizeTimeHms(request.scheduled_exit_time),
        scheduled_exit_display: formatIstTimeDisplay(request.scheduled_exit_time),
        purpose: request.purpose,
        rector_status: request.rector_status || "Pending",
        visit_status: effectiveStatus,
        approved_by_rector_id: request.approved_by_rector_id ? Number(request.approved_by_rector_id) : null,
        approved_by_rector_name: request.approved_by_rector_name || null,
        approved_by_rector_phone: request.approved_by_rector_phone || null,
        approved_at: toIsoUtcString(request.approved_at),
        approved_at_ist: formatIstDateTimeDisplay(request.approved_at),
        rejected_by_rector_id: request.rejected_by_rector_id ? Number(request.rejected_by_rector_id) : null,
        rejected_by_rector_name: request.rejected_by_rector_name || null,
        rejected_at: toIsoUtcString(request.rejected_at),
        rejected_at_ist: formatIstDateTimeDisplay(request.rejected_at),
        rejection_reason: request.rejection_reason || null,
        qr_valid_until: exitUtc ? exitUtc.toISOString() : null,
        qr_valid_until_ist: exitUtc ? formatIstDateTimeDisplay(exitUtc) : null,
        created_at: toIsoUtcString(request.created_at),
        created_at_ist: formatIstDateTimeDisplay(request.created_at),
        visitors: formattedMembers
    };
};

const insertStudentNotificationSafe = async (executor, { studentId, title, message }) => {
    try {
        await executor.query(
            `INSERT INTO notifications (student_id, title, message, type, status, notification_date)
             VALUES (?, ?, ?, 'General', 'Unread', UTC_TIMESTAMP())`,
            [studentId, String(title).slice(0, 200), String(message)]
        );
    } catch (err) {
        console.warn("Visitor notification insert skipped:", err.message);
    }
};

module.exports = {
    INDIA_TIME_ZONE,
    MAX_VISITOR_EXIT_TIME,
    MAX_VISITOR_EXIT_TIME_HMS,
    MAX_VISITOR_EXIT_LABEL,
    ACTIVE_REQUEST_STATUSES,
    ACTIVE_REQUEST_STATUS_SET,
    VISITOR_UTC_SQL,
    VISITOR_DATE_SQL,
    VISITOR_TIME_SQL,
    getVisitingHoursConfig,
    validateVisitorScheduleWindow,
    normalizeHostelKey,
    normalizeDateYmd,
    normalizeTimeHms,
    getIndiaNowParts,
    istDateTimeToUtcDate,
    getScheduledEntryUtcDate,
    getMaxCeilingUtcDate,
    toMysqlUtcDatetime,
    toIsoUtcString,
    formatIstDateDisplay,
    formatIstTimeDisplay,
    formatIstDateTimeDisplay,
    computeMinuteDiff,
    formatLateDurationText,
    sanitizeText,
    isValidEmail,
    normalizePhone,
    isValidPhone,
    generateQrTokenBundle,
    decryptQrToken,
    buildQrPayloadForMember,
    extractTokenFromScanInput,
    createSignedPhotoToken,
    verifySignedPhotoToken,
    buildSignedPhotoUrl,
    getScheduledExitUtcDate,
    computeEffectiveMemberStatus,
    computeEffectiveRequestStatus,
    syncVisitorRequestStateInExecutor,
    formatMemberForResponse,
    formatRequestSummary,
    insertStudentNotificationSafe
};
