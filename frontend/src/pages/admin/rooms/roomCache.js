const CACHE_TTL_MS = 60 * 1000;
const SESSION_KEY = "hms_admin_rooms_cache_v1";

let roomsCache = {
    data: null,
    fetchedAt: 0
};

const roomDetailCache = new Map();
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
        // Ignore storage quota errors
    }
}

export function getCachedRooms() {
    if (Array.isArray(roomsCache.data)) {
        return {
            data: roomsCache.data,
            isStale: Date.now() - roomsCache.fetchedAt > CACHE_TTL_MS
        };
    }
    const fromSession = readSessionCache();
    if (fromSession) {
        roomsCache = fromSession;
        return {
            data: fromSession.data,
            isStale: Date.now() - (fromSession.fetchedAt || 0) > CACHE_TTL_MS
        };
    }
    return { data: null, isStale: true };
}

export function getCachedRoomById(id) {
    const key = String(id);
    const entry = roomDetailCache.get(key);
    if (entry?.data) {
        return {
            data: entry.data,
            isStale: Date.now() - entry.fetchedAt > CACHE_TTL_MS
        };
    }
    const listCached = getCachedRooms();
    if (Array.isArray(listCached.data)) {
        const match = listCached.data.find((r) => String(r.id) === key);
        if (match) {
            return {
                data: { room: match, allocations: [] },
                isStale: true
            };
        }
    }
    return { data: null, isStale: true };
}

export function invalidateRoomCache(id) {
    roomsCache = { data: null, fetchedAt: 0 };
    inFlightListPromise = null;
    try {
        sessionStorage.removeItem(SESSION_KEY);
    } catch {
        // Ignore storage errors
    }
    if (id !== undefined && id !== null) {
        const key = String(id);
        roomDetailCache.delete(key);
        inFlightDetailPromises.delete(key);
    } else {
        roomDetailCache.clear();
        inFlightDetailPromises.clear();
    }
}

export async function fetchRoomsCached({ apiUrl, token, forceRefresh = false }) {
    if (!forceRefresh && inFlightListPromise) {
        return inFlightListPromise;
    }

    const requestPromise = (async () => {
        const response = await fetch(`${apiUrl}/api/admin/rooms`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            const err = new Error(data.message || "Failed to load rooms.");
            err.status = response.status;
            throw err;
        }
        const list = Array.isArray(data.rooms) ? data.rooms : [];
        const now = Date.now();
        roomsCache = { data: list, fetchedAt: now };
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

export async function fetchRoomByIdCached({ apiUrl, token, id }) {
    const key = String(id);
    if (inFlightDetailPromises.has(key)) {
        return inFlightDetailPromises.get(key);
    }

    const requestPromise = (async () => {
        const response = await fetch(`${apiUrl}/api/admin/rooms/${id}`, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` }
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok || !data.success) {
            const err = new Error(data.message || "Failed to load room details.");
            err.status = response.status;
            throw err;
        }
        const allocations = Array.isArray(data.allocations)
            ? data.allocations
            : Array.isArray(data.room?.allocations)
                ? data.room.allocations
                : [];
        const payload = { room: data.room, allocations };
        roomDetailCache.set(key, { data: payload, fetchedAt: Date.now() });
        return payload;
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

export function formatReadableDate(value) {
    if (!value) return "—";
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata"
    });
}
