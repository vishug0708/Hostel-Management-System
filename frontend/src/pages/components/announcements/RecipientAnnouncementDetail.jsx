import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AnnouncementAttachmentList from "./AnnouncementAttachmentList";
import {
    API_URL,
    formatDateTimeIST,
    getPrioritySlug,
    notifyUnreadChanged,
    parseJsonSafe
} from "./announcementHelpers";
import "./RecipientAnnouncements.css";

function RecipientAnnouncementDetail({
    role,
    announcementId,
    apiBasePath,
    backRoute,
    loginRoute,
    getToken,
    clearAuth
}) {
    const navigate = useNavigate();

    const [announcement, setAnnouncement] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const token = getToken();

    const handleUnauthorized = useCallback(() => {
        if (clearAuth) clearAuth();
        navigate(loginRoute, { replace: true });
    }, [clearAuth, loginRoute, navigate]);

    const fetchAnnouncement = useCallback(async () => {
        const currentToken = getToken();
        if (!currentToken) {
            navigate(loginRoute, { replace: true });
            return;
        }

        setLoading(true);
        setError("");
        try {
            const res = await fetch(`${API_URL}${apiBasePath}/${announcementId}`, {
                headers: { Authorization: `Bearer ${currentToken}` }
            });

            if (res.status === 401) {
                handleUnauthorized();
                return;
            }

            const data = await parseJsonSafe(res);
            if (!res.ok || !data.success || !data.announcement) {
                throw new Error(data.message || "Announcement not found or unavailable.");
            }

            setAnnouncement(data.announcement);
            notifyUnreadChanged(role);
        } catch (err) {
            setError(err.message || "Unable to load announcement details.");
        } finally {
            setLoading(false);
        }
    }, [announcementId, apiBasePath, getToken, handleUnauthorized, loginRoute, navigate, role]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchAnnouncement();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchAnnouncement]);

    return (
        <div className="rec-ann-wrap">
            <div className="rec-ann-detail-topbar">
                <button
                    type="button"
                    className="rec-ann-back-btn"
                    onClick={() => navigate(backRoute)}
                >
                    ← Back to Announcements
                </button>
            </div>

            {error && (
                <div className="rec-ann-error" role="alert">
                    <div>
                        <strong>Unable to display announcement</strong>
                        <p>{error}</p>
                    </div>
                    <button type="button" onClick={fetchAnnouncement}>
                        Retry
                    </button>
                </div>
            )}

            {loading ? (
                <section className="rec-ann-state">
                    <div className="rec-ann-spinner">⏳</div>
                    <h2>Loading Announcement...</h2>
                    <p>Fetching official hostel notice details.</p>
                </section>
            ) : announcement ? (
                <article className="rec-ann-detail-card">
                    <div className="rec-ann-badges">
                        <span className="rec-ann-code">
                            {announcement.announcement_code || `ANN-${announcement.id}`}
                        </span>
                        <span className="rec-ann-category">{announcement.category}</span>
                        <span className={`rec-ann-priority ${getPrioritySlug(announcement.priority)}`}>
                            {announcement.priority} Priority
                        </span>
                    </div>

                    <h1>{announcement.title}</h1>

                    <div className="rec-ann-detail-meta">
                        <div>
                            <span>Published By</span>
                            <strong>Hostel Administration</strong>
                        </div>
                        <div>
                            <span>Published On</span>
                            <strong>{formatDateTimeIST(announcement.published_at || announcement.created_at)}</strong>
                        </div>
                        {announcement.expires_at && (
                            <div>
                                <span>Valid Until</span>
                                <strong>{formatDateTimeIST(announcement.expires_at)}</strong>
                            </div>
                        )}
                        {announcement.read_at && (
                            <div>
                                <span>Read On</span>
                                <strong>{formatDateTimeIST(announcement.read_at)}</strong>
                            </div>
                        )}
                    </div>

                    <div className="rec-ann-detail-body">
                        {announcement.description}
                    </div>

                    {Array.isArray(announcement.attachments) && announcement.attachments.length > 0 && (
                        <div className="rec-ann-detail-attachments">
                            <h3>Attachments</h3>
                            <AnnouncementAttachmentList
                                attachments={announcement.attachments}
                                endpointPrefix={apiBasePath}
                                announcementId={announcement.id}
                                token={token}
                            />
                        </div>
                    )}
                </article>
            ) : null}
        </div>
    );
}

export default RecipientAnnouncementDetail;
