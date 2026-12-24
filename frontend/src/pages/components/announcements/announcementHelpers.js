import { API_ORIGIN } from "../../../services/environment.js"
export const API_URL = API_ORIGIN;

export const ANNOUNCEMENT_CATEGORIES = [
    "General",
    "Fees",
    "Maintenance",
    "Hostel Rules",
    "Events",
    "Emergency",
    "Mess",
    "Hostel Updates",
    "Holidays"
];

export const ANNOUNCEMENT_PRIORITIES = ["Normal", "Important", "Urgent"];

export const AUDIENCE_TYPES = [
    "Everyone",
    "All Students",
    "All Rectors",
    "All Staff",
    "Specific Hostel",
    "Specific Block",
    "Specific Room",
    "Specific Students"
];

export const ANNOUNCEMENT_STATUSES = [
    "Draft",
    "Scheduled",
    "Published",
    "Expired",
    "Archived"
];

export const formatDateTimeIST = (value, fallback = "—") => {
    if (!value) return fallback;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

export const formatDateOnlyIST = (value, fallback = "—") => {
    if (!value) return fallback;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleDateString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

export const getISTDateInput = (value) => {
    if (!value) return "";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(parsed);
    const y = parts.find((p) => p.type === "year")?.value || "";
    const m = parts.find((p) => p.type === "month")?.value || "";
    const d = parts.find((p) => p.type === "day")?.value || "";
    return y && m && d ? `${y}-${m}-${d}` : "";
};

export const getISTTimeInput = (value) => {
    if (!value) return "";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
    }).formatToParts(parsed);
    const h = parts.find((p) => p.type === "hour")?.value || "";
    const min = parts.find((p) => p.type === "minute")?.value || "";
    return h && min ? `${h}:${min}` : "";
};

export const formatFileSize = (bytes) => {
    const num = Number(bytes || 0);
    if (num < 1024) return `${num} B`;
    if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} KB`;
    return `${(num / (1024 * 1024)).toFixed(2)} MB`;
};

export const getStatusSlug = (status) => {
    return String(status || "Draft").toLowerCase().replace(/\s+/g, "-");
};

export const getPrioritySlug = (priority) => {
    return String(priority || "Normal").toLowerCase().replace(/\s+/g, "-");
};

export const resolveProfilePhotoUrl = (photo, folder = "admins") => {
    if (!photo) return "";
    const value = String(photo).trim();
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
    if (normalized.startsWith(`${folder}/`)) return `${API_URL}/uploads/${normalized}`;
    return `${API_URL}/uploads/${folder}/${normalized}`;
};

export const parseJsonSafe = async (response) => {
    const raw = await response.text();
    if (!raw) return {};
    try {
        return JSON.parse(raw);
    } catch {
        return { message: `Unexpected server response (HTTP ${response.status}).` };
    }
};

export const notifyUnreadChanged = (role) => {
    window.dispatchEvent(new CustomEvent("announcements-unread-updated", { detail: { role } }));
};
