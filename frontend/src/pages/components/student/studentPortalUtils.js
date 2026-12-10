const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export const getStudentToken = () =>
  localStorage.getItem("studentToken") || localStorage.getItem("token") || "";

export const getStoredStudent = () => {
  try {
    const raw =
      localStorage.getItem("student") || sessionStorage.getItem("student");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const clearStudentSession = () => {
  localStorage.removeItem("studentToken");
  localStorage.removeItem("token");
  localStorage.removeItem("student");
  localStorage.removeItem("studentPhoto");
  sessionStorage.removeItem("student");
};

export const getStudentInitials = (name) => {
  if (!name) return "ST";
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "ST";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
};

export const resolveStudentPhotoUrl = (photoValue) => {
  if (!photoValue) return "";
  const photo = String(photoValue).trim();
  if (!photo) return "";

  if (
    photo.startsWith("data:") ||
    photo.startsWith("blob:") ||
    photo.startsWith("http://") ||
    photo.startsWith("https://")
  ) {
    return photo;
  }

  const normalized = photo.replace(/^\/+/, "");
  if (normalized.startsWith("uploads/")) {
    return `${API_URL}/${normalized}`;
  }

  return `${API_URL}/uploads/students/${normalized}`;
};

export const formatPortalDate = (value, options = {}) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);

  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...options
  });
};

export const formatPortalDateTime = (value) => {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value);

  const datePart = parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });

  const timePart = parsed.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  });

  return `${datePart} · ${timePart}`;
};
