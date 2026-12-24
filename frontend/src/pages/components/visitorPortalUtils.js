import { API_ORIGIN } from "../../services/environment.js"
const API_URL = API_ORIGIN;

export function resolveVisitorMediaUrl(value) {
  if (!value) return "";
  const raw = String(value).trim();
  if (
    raw.startsWith("data:") ||
    raw.startsWith("blob:") ||
    raw.startsWith("http://") ||
    raw.startsWith("https://")
  ) {
    return raw;
  }
  return `${API_URL}${raw.startsWith("/") ? "" : "/"}${raw}`;
}

export function getIndiaTodayYmd() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

export function getVisitorBadgeClass(status) {
  const key = String(status || "")
    .trim()
    .toLowerCase();

  if (["approved", "completed", "exited", "checked out", "sent"].includes(key)) {
    return "vp-badge vp-badge-green";
  }
  if (["pending", "awaiting approval", "pending approval", "awaiting entry"].includes(key)) {
    return "vp-badge vp-badge-amber";
  }
  if (["inside hostel", "in progress", "partially entered", "partially completed"].includes(key)) {
    return "vp-badge vp-badge-blue";
  }
  if (["overdue", "late exit", "rejected", "failed"].includes(key)) {
    return "vp-badge vp-badge-red";
  }
  return "vp-badge vp-badge-gray";
}

export function getVisitorInitials(name, fallback = "V") {
  if (!name) return fallback;
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}
