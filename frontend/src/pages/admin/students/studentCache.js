import { API_ORIGIN } from "../../../services/environment.js"
const CACHE_TTL_MS = 60 * 1000;
const SESSION_KEY = "hms_admin_students_cache_v1";
const API_URL = API_ORIGIN;

export function getStudentPhotoUrl(photo) {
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
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/students/${normalized}`;
}

export function getStudentInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "ST";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

export function isStudentActive(student) {
    return student?.status !== "Cancelled" && student?.admission_status !== "Cancelled";
}

let studentsCache = {
    data: null,
    fetchedAt: 0
};

const studentDetailCache = new Map();
let inFlightListPromise = null;
const inFlightDetailPromises = new Map();

function readSessionCache() {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.data)) {
            return parsed;
        }
    } catch {
        // Ignore storage errors
    }
    return null;
}

function writeSessionCache(data, fetchedAt) {
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ data, fetchedAt }));
    } catch {
        // Ignore quota errors
    }
}

export function getCachedStudents() {
    if (Array.isArray(studentsCache.data)) {
        return {
            data: studentsCache.data,
            isStale: Date.now() - studentsCache.fetchedAt > CACHE_TTL_MS
        };
    }
    const fromSession = readSessionCache();
    if (fromSession) {
        studentsCache = fromSession;
        return {
            data: fromSession.data,
            isStale: Date.now() - (fromSession.fetchedAt || 0) > CACHE_TTL_MS
        };
    }
    return { data: null, isStale: true };
}

export function getCachedStudentById(id) {
    const key = String(id);
    const entry = studentDetailCache.get(key);
    if (entry?.data) {
        return {
            data: entry.data,
            isStale: Date.now() - entry.fetchedAt > CACHE_TTL_MS
        };
    }
    const listCached = getCachedStudents();
    if (Array.isArray(listCached.data)) {
        const match = listCached.data.find((s) => String(s.id) === key);
        if (match) {
            return { data: match, isStale: true };
        }
    }
    return { data: null, isStale: true };
}

export function invalidateStudentCache(id) {
    studentsCache = { data: null, fetchedAt: 0 };
    inFlightListPromise = null;
    try {
        sessionStorage.removeItem(SESSION_KEY);
    } catch {
        // Ignore storage errors
    }
    if (id !== undefined && id !== null) {
        const key = String(id);
        studentDetailCache.delete(key);
        inFlightDetailPromises.delete(key);
    } else {
        studentDetailCache.clear();
        inFlightDetailPromises.clear();
    }
}

export async function fetchStudentsCached({ apiUrl, token, forceRefresh = false }) {
    if (!forceRefresh && inFlightListPromise) {
        return inFlightListPromise;
    }

    const requestPromise = (async () => {
        const response = await fetch(`${apiUrl}/api/admin/students`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            const err = new Error(data.message || "Unable to load students.");
            err.status = response.status;
            throw err;
        }

        const list = Array.isArray(data.students) ? data.students : [];
        const now = Date.now();
        studentsCache = { data: list, fetchedAt: now };
        writeSessionCache(list, now);
        return list;
    })();

    inFlightListPromise = requestPromise;
    try {
        return await requestPromise;
    } finally {
        if (inFlightListPromise === requestPromise) {
            inFlightListPromise = null;
        }
    }
}

export async function fetchStudentByIdCached({ apiUrl, token, id }) {
    const key = String(id);
    if (inFlightDetailPromises.has(key)) {
        return inFlightDetailPromises.get(key);
    }

    const requestPromise = (async () => {
        const response = await fetch(`${apiUrl}/api/admin/students/${id}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });

        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            const err = new Error(data.message || "Unable to load student.");
            err.status = response.status;
            throw err;
        }

        const student = data.student;
        studentDetailCache.set(key, { data: student, fetchedAt: Date.now() });
        return student;
    })();

    inFlightDetailPromises.set(key, requestPromise);
    try {
        return await requestPromise;
    } finally {
        if (inFlightDetailPromises.get(key) === requestPromise) {
            inFlightDetailPromises.delete(key);
        }
    }
}
