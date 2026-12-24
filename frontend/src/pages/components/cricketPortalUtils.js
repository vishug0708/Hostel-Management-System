import { API_ORIGIN } from "../../services/environment.js"
const API_URL = API_ORIGIN;
const INDIA_TZ = "Asia/Kolkata";

const CRICKET_STAFF_ALIASES = new Set([
    "cricket_box_staff",
    "cricket box staff",
    "cricketbox_qr_handler",
    "cricketbox qr handler",
    "cricket_box_qr_handler"
]);

export const isCricketBoxStaffRole = (role) => {
    const key = String(role || "")
        .trim()
        .toLowerCase()
        .replace(/[-]+/g, " ")
        .replace(/\s+/g, " ");
    return (
        CRICKET_STAFF_ALIASES.has(key) ||
        CRICKET_STAFF_ALIASES.has(key.replace(/\s+/g, "_"))
    );
};

export const formatStaffRoleDisplay = (role) => {
    if (isCricketBoxStaffRole(role)) return "Cricket Box Staff";
    return String(role || "Staff").trim() || "Staff";
};

export const resolveStaffPhotoUrl = (photo) => {
    if (!photo) return "";
    const value = String(photo).trim();
    if (!value) return "";
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    if (normalized.startsWith("staff/")) {
        return `${API_URL}/uploads/${normalized}`;
    }
    return `${API_URL}/uploads/staff/${normalized}`;
};

export const normalizeCricketDateYmd = (value) => {
    if (!value) return "";
    const raw = String(value).trim();
    if (!raw) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;

    const parsed = new Date(raw);
    if (Number.isNaN(parsed.getTime())) {
        const prefix = raw.match(/^(\d{4}-\d{2}-\d{2})/);
        return prefix ? prefix[1] : "";
    }

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: INDIA_TZ,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(parsed);
    const get = (t) => parts.find((p) => p.type === t)?.value || "00";
    return `${get("year")}-${get("month")}-${get("day")}`;
};

export const formatCricketDateIST = (value, fallback = "Date unavailable") => {
    if (!value) return fallback;
    const ymd = normalizeCricketDateYmd(value);
    if (!ymd) return fallback;

    const parsed = new Date(`${ymd}T00:00:00+05:30`);
    if (Number.isNaN(parsed.getTime())) return fallback;

    return parsed.toLocaleDateString("en-GB", {
        timeZone: INDIA_TZ,
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

export const formatCricketTime12h = (timeValue, fallback = "—") => {
    if (!timeValue) return fallback;
    const raw = String(timeValue).trim();
    const match = raw.match(/^(\d{1,2}):(\d{2})/);
    if (!match) return fallback;

    const hh = Number(match[1]);
    const mm = String(Math.min(59, Math.max(0, Number(match[2])))).padStart(2, "0");
    if (!Number.isFinite(hh) || hh < 0 || hh > 23) return fallback;

    const period = hh >= 12 ? "PM" : "AM";
    const hour12 = hh % 12 === 0 ? 12 : hh % 12;
    return `${hour12}:${mm} ${period}`;
};

export const formatCricketSlotRange = (startTime, endTime) => {
    const start = formatCricketTime12h(startTime, "");
    const end = formatCricketTime12h(endTime, "");
    if (!start && !end) return "—";
    if (!start || !end) return start || end;
    return `${start} - ${end}`;
};

export const formatCricketDateTimeIST = (isoOrDate, fallback = "—") => {
    if (!isoOrDate) return fallback;
    const raw = String(isoOrDate).trim();
    const parsed = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)
        ? new Date(`${raw.replace(" ", "T")}Z`)
        : new Date(raw);
    if (Number.isNaN(parsed.getTime())) return fallback;

    const datePart = parsed.toLocaleDateString("en-GB", {
        timeZone: INDIA_TZ,
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
    const timePart = parsed.toLocaleTimeString("en-US", {
        timeZone: INDIA_TZ,
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
    return `${datePart}, ${timePart}`;
};

export const computeDurationLabelFrontend = (startTime, endTime) => {
    if (!startTime || !endTime) return "—";
    const s = String(startTime).match(/^(\d{1,2}):(\d{2})/);
    const e = String(endTime).match(/^(\d{1,2}):(\d{2})/);
    if (!s || !e) return "—";

    const startMin = Number(s[1]) * 60 + Number(s[2]);
    let endMin = Number(e[1]) * 60 + Number(e[2]);
    if (endMin <= startMin) endMin += 24 * 60;

    const diff = endMin - startMin;
    if (diff <= 0) return "—";
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    if (hrs > 0 && mins > 0) return `${hrs} hr${hrs > 1 ? "s" : ""} ${mins} min`;
    if (hrs > 0) return `${hrs} hour${hrs > 1 ? "s" : ""}`;
    return `${mins} minutes`;
};

export const formatCurrencyINR = (amount) =>
    `₹${Number(amount || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    })}`;

export const getStaffToken = () =>
    sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken") || "";

export const getStoredStaff = () => {
    try {
        const raw = sessionStorage.getItem("staff") || localStorage.getItem("staff");
        return raw ? JSON.parse(raw) : null;
    } catch {
        return null;
    }
};

export const saveStoredStaff = (staffObj) => {
    if (!staffObj) return;
    const json = JSON.stringify(staffObj);
    sessionStorage.setItem("staff", json);
    localStorage.setItem("staff", json);
    if (staffObj.photo) {
        sessionStorage.setItem("staffPhoto", staffObj.photo);
        localStorage.setItem("staffPhoto", staffObj.photo);
    }
};

export const clearStaffSession = () => {
    ["staffToken", "staff", "staffPhoto", "currentStaffId"].forEach((k) => {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
    });
};
