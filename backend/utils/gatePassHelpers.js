const db = require("../config/database");

const INDIA_TIME_ZONE = "Asia/Kolkata";
const SCHEMA_CACHE_TTL_MS = 30000;

let schemaCache = {
    checkedAt: 0,
    capabilities: {
        hasLateColumns: false,
        hasVerifiedByColumns: false,
        hasSecurityLogsTable: false
    }
};

const GATE_PASS_DATE_SQL = (col, alias) =>
    `DATE_FORMAT(${col}, '%Y-%m-%d') AS ${alias}`;

const GATE_PASS_TIME_SQL = (col, alias) =>
    `TIME_FORMAT(${col}, '%H:%i:%s') AS ${alias}`;

const GATE_PASS_EXIT_DATETIME_SQL = (alias = "exit_datetime") => `CASE
    WHEN gp.exit_datetime IS NOT NULL THEN DATE_FORMAT(gp.exit_datetime, '%Y-%m-%dT%H:%i:%sZ')
    WHEN gp.security_exit_time IS NOT NULL THEN DATE_FORMAT(CONVERT_TZ(gp.security_exit_time, '+05:30', '+00:00'), '%Y-%m-%dT%H:%i:%sZ')
    ELSE NULL
END AS ${alias}`;

const GATE_PASS_ENTRY_DATETIME_SQL = (alias = "entry_datetime") => `CASE
    WHEN gp.security_entry_time IS NOT NULL THEN DATE_FORMAT(gp.security_entry_time, '%Y-%m-%dT%H:%i:%sZ')
    WHEN gp.entry_datetime IS NOT NULL THEN DATE_FORMAT(CONVERT_TZ(gp.entry_datetime, '+05:30', '+00:00'), '%Y-%m-%dT%H:%i:%sZ')
    ELSE NULL
END AS ${alias}`;

const GATE_PASS_UTC_DATETIME_SQL = (col, alias) =>
    `CASE WHEN ${col} IS NOT NULL THEN DATE_FORMAT(${col}, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS ${alias}`;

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

    const values = {};
    for (const part of parts) {
        if (part.type !== "literal") {
            values[part.type] = part.value;
        }
    }

    const hour = values.hour === "24" ? "00" : values.hour;
    return {
        date: `${values.year}-${values.month}-${values.day}`,
        time: `${hour}:${values.minute}:${values.second}`
    };
};

const normalizeDateYmd = (value) => {
    if (!value) return null;

    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        const y = value.getFullYear();
        const m = String(value.getMonth() + 1).padStart(2, "0");
        const d = String(value.getDate()).padStart(2, "0");
        return `${y}-${m}-${d}`;
    }

    const trimmed = String(value).trim();
    const ymdOnly = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
    if (ymdOnly) return ymdOnly[1];

    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
        const india = getIndiaNowParts(parsed);
        return india.date;
    }

    const prefixMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
    return prefixMatch ? prefixMatch[1] : null;
};

const normalizeTimeHms = (value, fallback = "00:00:00") => {
    if (!value) return fallback;
    const trimmed = String(value).trim();
    const match = trimmed.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (!match) return fallback;

    const hh = String(Math.min(23, Math.max(0, Number(match[1])))).padStart(2, "0");
    const mm = String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, "0");
    const ss = String(Math.min(59, Math.max(0, Number(match[3] || 0)))).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
};

const buildIstDate = (dateValue, timeValue, fallbackTime = "00:00:00") => {
    const ymd = normalizeDateYmd(dateValue);
    if (!ymd) return null;
    const hms = normalizeTimeHms(timeValue, fallbackTime);
    const parsed = new Date(`${ymd}T${hms}+05:30`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const parseUtcDate = (value) => {
    if (!value) return null;
    if (value instanceof Date) {
        return Number.isNaN(value.getTime()) ? null : value;
    }
    const parsed = new Date(String(value).trim());
    return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const formatDurationText = (totalMinutes) => {
    const safeMinutes = Math.max(0, Math.floor(Number(totalMinutes || 0)));
    if (safeMinutes <= 0) return "";

    const days = Math.floor(safeMinutes / 1440);
    const hours = Math.floor((safeMinutes % 1440) / 60);
    const mins = safeMinutes % 60;

    const parts = [];
    if (days > 0) parts.push(`${days} ${days === 1 ? "Day" : "Days"}`);
    if (hours > 0) parts.push(`${hours} ${hours === 1 ? "Hour" : "Hours"}`);
    if (mins > 0) parts.push(`${mins} ${mins === 1 ? "Minute" : "Minutes"}`);

    return parts.join(" ");
};

const computeMinuteDiff = (laterDate, earlierDate) => {
    if (!laterDate || !earlierDate) return 0;
    const laterMin = Math.floor(laterDate.getTime() / 60000);
    const earlierMin = Math.floor(earlierDate.getTime() / 60000);
    return Math.max(0, laterMin - earlierMin);
};

const enrichGatePassRecord = (row, referenceNow = new Date()) => {
    if (!row) return null;

    const outDateYmd = normalizeDateYmd(row.out_date);
    const returnDateYmd = normalizeDateYmd(row.return_date);
    const outTimeHms = normalizeTimeHms(row.out_time, "00:00:00");
    const returnTimeHms = normalizeTimeHms(row.return_time, "23:59:59");

    const scheduledExitDate = buildIstDate(outDateYmd, outTimeHms, "00:00:00");
    const scheduledReturnDate = buildIstDate(returnDateYmd, returnTimeHms, "23:59:59");

    const actualExitRaw = row.exit_datetime || row.security_exit_time || null;
    const actualEntryRaw = row.entry_datetime || row.security_entry_time || null;
    const actualExitDate = parseUtcDate(actualExitRaw);
    const actualEntryDate = parseUtcDate(actualEntryRaw);

    const parentDecision = String(row.parent_decision || "Pending").trim();
    const rectorDecision = String(row.rector || "Pending").trim();
    const otpVerified = String(row.otp_verified || "No").trim() === "Yes";

    const parentApproved = parentDecision.toLowerCase() === "approved";
    const parentRejected = parentDecision.toLowerCase() === "rejected";
    const rectorApproved = rectorDecision.toLowerCase() === "approved";
    const rectorRejected = rectorDecision.toLowerCase() === "rejected";

    const legacyStatusLower = String(row.status || "").trim().toLowerCase();
    const isCancelled =
        legacyStatusLower.includes("cancel") ||
        legacyStatusLower.includes("withdraw") ||
        parentDecision.toLowerCase().includes("cancel") ||
        rectorDecision.toLowerCase().includes("cancel");

    const hasExited = String(row.security_exit || "").trim().toLowerCase() === "yes";
    const hasEntered = String(row.security_entry || "").trim().toLowerCase() === "yes";

    const indiaNow = getIndiaNowParts(referenceNow);
    const nowMinute = Math.floor(referenceNow.getTime() / 60000);
    const scheduledReturnMinute = scheduledReturnDate
        ? Math.floor(scheduledReturnDate.getTime() / 60000)
        : null;

    const isPastReturnDeadline = Boolean(
        scheduledReturnMinute !== null && nowMinute > scheduledReturnMinute
    );
    const isPastExitDate = Boolean(outDateYmd && indiaNow.date > outDateYmd);
    const isBeforeExitDate = Boolean(outDateYmd && indiaNow.date < outDateYmd);

    let isLateReturn = false;
    let lateDurationMinutes = 0;

    if (hasEntered && actualEntryDate && scheduledReturnDate) {
        const diff = computeMinuteDiff(actualEntryDate, scheduledReturnDate);
        if (diff > 0) {
            isLateReturn = true;
            lateDurationMinutes = diff;
        }
    } else if (!hasEntered && row.is_late_return) {
        isLateReturn = Boolean(row.is_late_return);
        lateDurationMinutes = Number(row.late_duration_minutes || 0);
    }

    const lateDurationText =
        lateDurationMinutes > 0
            ? row.late_duration_text || formatDurationText(lateDurationMinutes)
            : "";

    const overdueMinutes =
        hasExited && !hasEntered && scheduledReturnDate && isPastReturnDeadline
            ? computeMinuteDiff(referenceNow, scheduledReturnDate)
            : 0;
    const isOverdue = overdueMinutes > 0;

    const isApprovedByAll = parentApproved && otpVerified && rectorApproved;

    let gatePassStatus = "Pending Approval";
    let gatePassStatusKey = "pending_approval";

    if (isCancelled) {
        gatePassStatus = "Cancelled";
        gatePassStatusKey = "cancelled";
    } else if (parentRejected || rectorRejected) {
        gatePassStatus = "Rejected";
        gatePassStatusKey = "rejected";
    } else if (!isApprovedByAll) {
        gatePassStatus = "Pending Approval";
        gatePassStatusKey = "pending_approval";
    } else if (hasExited && hasEntered) {
        if (isLateReturn) {
            gatePassStatus = "Completed — Late Return";
            gatePassStatusKey = "completed_late";
        } else {
            gatePassStatus = "Completed";
            gatePassStatusKey = "completed";
        }
    } else if (hasExited && !hasEntered) {
        if (isPastReturnDeadline) {
            gatePassStatus = "Overdue — Entry Allowed";
            gatePassStatusKey = "overdue_entry_allowed";
        } else {
            gatePassStatus = "Exited";
            gatePassStatusKey = "exited";
        }
    } else if (isPastReturnDeadline || isPastExitDate) {
        gatePassStatus = "Expired — Exit Not Allowed";
        gatePassStatusKey = "expired_exit_not_allowed";
    } else {
        gatePassStatus = "Valid Gate Pass";
        gatePassStatusKey = "valid";
    }

    const exitStatus = hasExited ? "Exited" : "Pending";
    const entryStatus = hasEntered
        ? isLateReturn
            ? "Late Return"
            : "Entered"
        : "Pending";

    const exitAllowed = Boolean(
        isApprovedByAll &&
            !isCancelled &&
            !hasExited &&
            !hasEntered &&
            !isBeforeExitDate &&
            !isPastExitDate &&
            !isPastReturnDeadline
    );

    const entryAllowed = Boolean(
        isApprovedByAll && !isCancelled && hasExited && !hasEntered
    );

    const actualExitIso = actualExitDate ? actualExitDate.toISOString() : null;
    const actualEntryIso = actualEntryDate ? actualEntryDate.toISOString() : null;

    return {
        ...row,
        out_date: outDateYmd || row.out_date,
        return_date: returnDateYmd || row.return_date,
        out_time: row.out_time ? normalizeTimeHms(row.out_time) : row.out_time,
        return_time: row.return_time ? normalizeTimeHms(row.return_time) : row.return_time,
        scheduled_exit_at: scheduledExitDate ? scheduledExitDate.toISOString() : null,
        valid_until: scheduledReturnDate ? scheduledReturnDate.toISOString() : null,
        exit_datetime: actualExitIso,
        security_exit_time: actualExitIso,
        entry_datetime: actualEntryIso,
        security_entry_time: actualEntryIso,
        exit_status: exitStatus,
        entry_status: entryStatus,
        is_late_return: isLateReturn,
        late_duration_minutes: lateDurationMinutes,
        late_duration_text: lateDurationText || null,
        is_overdue: isOverdue,
        overdue_minutes: overdueMinutes,
        overdue_duration_text: overdueMinutes > 0 ? formatDurationText(overdueMinutes) : null,
        exit_allowed: exitAllowed,
        entry_allowed: entryAllowed,
        gate_pass_status: gatePassStatus,
        gate_pass_status_key: gatePassStatusKey
    };
};

const getGatePassSchemaCapabilities = async (executor = db, forceRefresh = false) => {
    const nowMs = Date.now();
    if (!forceRefresh && schemaCache.checkedAt > 0 && nowMs - schemaCache.checkedAt < SCHEMA_CACHE_TTL_MS) {
        return schemaCache.capabilities;
    }

    try {
        const [colRows] = await executor.query(
            `SELECT COLUMN_NAME
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'gate_pass'
               AND COLUMN_NAME IN (
                   'is_late_return',
                   'late_duration_minutes',
                   'late_duration_text',
                   'exit_verified_by',
                   'entry_verified_by'
               )`
        );

        const [tableRows] = await executor.query(
            `SELECT COUNT(*) AS cnt
             FROM INFORMATION_SCHEMA.TABLES
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME = 'gate_pass_security_logs'`
        );

        const colSet = new Set(colRows.map((r) => r.COLUMN_NAME));
        const capabilities = {
            hasLateColumns:
                colSet.has("is_late_return") &&
                colSet.has("late_duration_minutes") &&
                colSet.has("late_duration_text"),
            hasVerifiedByColumns:
                colSet.has("exit_verified_by") &&
                colSet.has("entry_verified_by"),
            hasSecurityLogsTable: Number(tableRows[0]?.cnt || 0) > 0
        };

        schemaCache = {
            checkedAt: nowMs,
            capabilities
        };
        return capabilities;
    } catch {
        return schemaCache.capabilities;
    }
};

const recordSecurityAuditLog = async (
    executor,
    {
        gatePassId,
        studentId,
        securityId = null,
        scanAction,
        verificationStatus,
        isLateReturn = false,
        lateDurationMinutes = null,
        remarks = null
    }
) => {
    try {
        const caps = await getGatePassSchemaCapabilities(executor);
        if (!caps.hasSecurityLogsTable) return false;

        await executor.query(
            `INSERT INTO gate_pass_security_logs
                (gate_pass_id, student_id, security_id, scan_action, verification_status, is_late_return, late_duration_minutes, remarks, scanned_at)
             VALUES
                (?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
            [
                Number(gatePassId),
                Number(studentId),
                securityId ? Number(securityId) : null,
                scanAction,
                String(verificationStatus || scanAction).slice(0, 60),
                isLateReturn ? 1 : 0,
                lateDurationMinutes !== null && lateDurationMinutes !== undefined
                    ? Number(lateDurationMinutes)
                    : null,
                remarks ? String(remarks).slice(0, 255) : null
            ]
        );
        return true;
    } catch (err) {
        console.warn("Gate pass security audit log skipped:", err.message);
        return false;
    }
};

module.exports = {
    INDIA_TIME_ZONE,
    GATE_PASS_DATE_SQL,
    GATE_PASS_TIME_SQL,
    GATE_PASS_EXIT_DATETIME_SQL,
    GATE_PASS_ENTRY_DATETIME_SQL,
    GATE_PASS_UTC_DATETIME_SQL,
    getIndiaNowParts,
    normalizeDateYmd,
    normalizeTimeHms,
    buildIstDate,
    parseUtcDate,
    formatDurationText,
    computeMinuteDiff,
    enrichGatePassRecord,
    getGatePassSchemaCapabilities,
    recordSecurityAuditLog
};
