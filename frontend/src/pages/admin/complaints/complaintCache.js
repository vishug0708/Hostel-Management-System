import { API_ORIGIN } from "../../../services/environment.js"
const CACHE_TTL_MS = 30 * 1000;
const SESSION_KEY = "hms_admin_complaints_cache_v1";
const API_URL = API_ORIGIN;

export function resolveComplaintUploadUrl(value, defaultFolder) {
    if (!value) return "";
    const trimmed = String(value).trim();
    if (
        trimmed.startsWith("data:") ||
        trimmed.startsWith("blob:") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://")
    ) {
        return trimmed;
    }
    const normalized = trimmed.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/${defaultFolder}/${normalized}`;
}

export function getPersonInitials(name, fallback = "U") {
    if (!name) return fallback;
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

let listCache = {
    complaints: null,
    historyComplaints: null,
    summary: null,
    fetchedAt: 0
};

const detailCache = new Map();
let inFlightListPromise = null;
const inFlightDetailPromises = new Map();

function readSessionCache() {
    try {
        const raw = sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.complaints) && Array.isArray(parsed?.historyComplaints)) {
            return parsed;
        }
    } catch {
        // Ignore storage errors
    }
    return null;
}

function writeSessionCache(payload) {
    try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(payload));
    } catch {
        // Ignore storage quota errors
    }
}

export function getCachedComplaints() {
    if (Array.isArray(listCache.complaints)) {
        return {
            ...listCache,
            isStale: Date.now() - listCache.fetchedAt > CACHE_TTL_MS
        };
    }
    const fromSession = readSessionCache();
    if (fromSession) {
        listCache = fromSession;
        return {
            ...fromSession,
            isStale: Date.now() - (fromSession.fetchedAt || 0) > CACHE_TTL_MS
        };
    }
    return {
        complaints: null,
        historyComplaints: null,
        summary: null,
        fetchedAt: 0,
        isStale: true
    };
}

export function getCachedComplaintDetail(id) {
    const entry = detailCache.get(String(id));
    if (!entry) return null;
    return entry.data;
}

async function parseJsonSafe(response) {
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
        throw new Error(`Unexpected server response (HTTP ${response.status}).`);
    }
    return response.json();
}

export async function fetchComplaintsCached({ apiUrl, token, signal }) {
    if (inFlightListPromise) {
        return inFlightListPromise;
    }

    const requestPromise = (async () => {
        const [allRes, histRes] = await Promise.all([
            fetch(`${apiUrl}/api/admin/complaints`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                signal
            }),
            fetch(`${apiUrl}/api/admin/complaints/history`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                signal
            })
        ]);

        if (allRes.status === 401 || histRes.status === 401) {
            const err = new Error("Unauthorized");
            err.status = 401;
            throw err;
        }

        const [allData, histData] = await Promise.all([
            parseJsonSafe(allRes),
            parseJsonSafe(histRes)
        ]);

        if (!allRes.ok || !allData.success) {
            throw new Error(allData.message || "Failed to fetch complaints.");
        }
        if (!histRes.ok || !histData.success) {
            throw new Error(histData.message || "Failed to fetch complaint history.");
        }

        const payload = {
            complaints: Array.isArray(allData.complaints) ? allData.complaints : [],
            historyComplaints: Array.isArray(histData.complaints) ? histData.complaints : [],
            summary: allData.summary || null,
            fetchedAt: Date.now()
        };

        listCache = payload;
        writeSessionCache(payload);
        return payload;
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

export async function fetchComplaintDetailCached({ apiUrl, token, id, signal }) {
    const key = String(id);
    if (inFlightDetailPromises.has(key)) {
        return inFlightDetailPromises.get(key);
    }

    const requestPromise = (async () => {
        const response = await fetch(`${apiUrl}/api/admin/complaints/${id}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
            signal
        });

        if (response.status === 401) {
            const err = new Error("Unauthorized");
            err.status = 401;
            throw err;
        }

        const data = await parseJsonSafe(response);
        if (!response.ok || !data.success || !data.complaint) {
            throw new Error(data.message || "Unable to fetch complaint details.");
        }

        detailCache.set(key, { data: data.complaint, fetchedAt: Date.now() });
        return data.complaint;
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
