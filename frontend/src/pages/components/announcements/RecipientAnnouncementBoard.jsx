import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    API_URL,
    formatDateTimeIST,
    getPrioritySlug,
    notifyUnreadChanged,
    parseJsonSafe
} from "./announcementHelpers";
import "./RecipientAnnouncements.css";

function truncatePreview(text, maxLength = 175) {
    const clean = String(text || "").trim();
    if (clean.length <= maxLength) return clean;
    return `${clean.slice(0, maxLength).trimEnd()}...`;
}

function RecipientAnnouncementBoard({
    role,
    apiBasePath,
    viewRouteBase,
    loginRoute,
    getToken,
    clearAuth,
    eyebrow = "HOSTEL NOTICE BOARD",
    title = "Announcements",
    subtitle = "Stay updated with official hostel notices."
}) {
    const navigate = useNavigate();

    const [announcements, setAnnouncements] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [markingAll, setMarkingAll] = useState(false);

    const abortRef = useRef(null);

    const handleUnauthorized = useCallback(() => {
        if (clearAuth) clearAuth();
        navigate(loginRoute, { replace: true });
    }, [clearAuth, loginRoute, navigate]);

    const fetchFeed = useCallback(async () => {
        const token = getToken();
        if (!token) {
            navigate(loginRoute, { replace: true });
            return;
        }

        if (abortRef.current) {
            abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setError("");

        try {
            const res = await fetch(`${API_URL}${apiBasePath}`, {
                headers: { Authorization: `Bearer ${token}` },
                signal: controller.signal
            });

            if (res.status === 401) {
                handleUnauthorized();
                return;
            }

            const data = await parseJsonSafe(res);
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to load announcements.");
            }

            setAnnouncements(Array.isArray(data.announcements) ? data.announcements : []);
            notifyUnreadChanged(role);
        } catch (err) {
            if (err.name === "AbortError") return;
            setError(err.message || "Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    }, [apiBasePath, getToken, handleUnauthorized, loginRoute, navigate, role]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchFeed();
        }, 0);

        const handleFocus = () => {
            if (document.visibilityState === "visible") {
                fetchFeed();
            }
        };

        document.addEventListener("visibilitychange", handleFocus);
        window.addEventListener("focus", handleFocus);

        return () => {
            clearTimeout(timer);
            document.removeEventListener("visibilitychange", handleFocus);
            window.removeEventListener("focus", handleFocus);
            if (abortRef.current) abortRef.current.abort();
        };
    }, [fetchFeed]);

    const handleMarkAllRead = async () => {
        const token = getToken();
        if (!token || markingAll) return;

        setMarkingAll(true);
        try {
            const res = await fetch(`${API_URL}${apiBasePath}/read-all`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                handleUnauthorized();
                return;
            }
            const data = await parseJsonSafe(res);
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to mark all announcements as read.");
            }
            setAnnouncements((prev) =>
                prev.map((item) => ({
                    ...item,
                    is_read: true,
                    read_at: item.read_at || new Date().toISOString()
                }))
            );
            notifyUnreadChanged(role);
        } catch (err) {
            setError(err.message || "Unable to update read status.");
        } finally {
            setMarkingAll(false);
        }
    };

    const unreadCount = announcements.filter((item) => !item.is_read).length;

    return (
        <div className="rec-ann-wrap">
            <header className="rec-ann-header">
                <div>
                    <span className="rec-ann-eyebrow">{eyebrow}</span>
                    <h1>{title}</h1>
                    <p>{subtitle}</p>
                </div>

                {unreadCount > 0 && !loading && (
                    <button
                        type="button"
                        className="rec-ann-mark-all-btn"
                        disabled={markingAll}
                        onClick={handleMarkAllRead}
                    >
                        {markingAll ? "Updating..." : `Mark All as Read (${unreadCount})`}
                    </button>
                )}
            </header>

            {error && (
                <div className="rec-ann-error" role="alert">
                    <div>
                        <strong>Unable to load announcements</strong>
                        <p>{error}</p>
                    </div>
                    <button type="button" onClick={fetchFeed}>
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <section className="rec-ann-state">
                    <div className="rec-ann-spinner">⏳</div>
                    <h2>Loading Announcements...</h2>
                    <p>Fetching official hostel notices.</p>
                </section>
            ) : !error && announcements.length === 0 ? (
                <section className="rec-ann-state">
                    <div>📢</div>
                    <h2>No Announcements Available</h2>
                    <p>There are no active announcements addressed to you right now.</p>
                </section>
            ) : !error ? (
                <section className="rec-ann-list" aria-label="Announcements">
                    {announcements.map((item) => (
                        <article
                            key={item.id}
                            className={`rec-ann-card ${!item.is_read ? "unread" : ""}`}
                        >
                            <div className="rec-ann-card-top">
                                <div className="rec-ann-badges">
                                    <span className="rec-ann-category">{item.category}</span>
                                    <span className={`rec-ann-priority ${getPrioritySlug(item.priority)}`}>
                                        {item.priority}
                                    </span>
                                    {!item.is_read && (
                                        <span className="rec-ann-unread-pill">Unread</span>
                                    )}
                                </div>
                                <span className="rec-ann-date">
                                    {formatDateTimeIST(item.published_at || item.created_at)}
                                </span>
                            </div>

                            <h2>{item.title}</h2>

                            <p className="rec-ann-preview">
                                {truncatePreview(item.description)}
                            </p>

                            <div className="rec-ann-card-bottom">
                                <div className="rec-ann-meta-tags">
                                    {item.attachment_count > 0 && (
                                        <span className="rec-ann-att-tag">
                                            📎 {item.attachment_count} Attachment{item.attachment_count > 1 ? "s" : ""}
                                        </span>
                                    )}
                                </div>

                                <button
                                    type="button"
                                    className="rec-ann-view-btn"
                                    onClick={() => navigate(`${viewRouteBase}/${item.id}`)}
                                >
                                    View Details →
                                </button>
                            </div>
                        </article>
                    ))}
                </section>
            ) : null}
        </div>
    );
}

export default RecipientAnnouncementBoard;
