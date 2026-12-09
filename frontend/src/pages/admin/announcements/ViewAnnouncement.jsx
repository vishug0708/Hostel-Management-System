import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import AnnouncementAttachmentList from "../../components/announcements/AnnouncementAttachmentList";
import {
    API_URL,
    formatDateTimeIST,
    getPrioritySlug,
    getStatusSlug,
    parseJsonSafe,
    resolveProfilePhotoUrl
} from "../../components/announcements/announcementHelpers";
import "./ViewAnnouncement.css";

function ViewAnnouncement() {
    const { id } = useParams();
    const navigate = useNavigate();

    const [admin] = useState(() => {
        try {
            const saved = localStorage.getItem("admin");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const [announcement, setAnnouncement] = useState(null);
    const [readSummary, setReadSummary] = useState({
        totalRecipients: 0,
        readCount: 0,
        unreadCount: 0,
        readPercentage: 0
    });
    const [emailSummary, setEmailSummary] = useState({
        totalJobs: 0,
        sentCount: 0,
        pendingCount: 0,
        failedCount: 0,
        skippedCount: 0
    });
    const [recipients, setRecipients] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionMessage, setActionMessage] = useState("");
    const [actionBusy, setActionBusy] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    const [recipientSearch, setRecipientSearch] = useState("");
    const [readFilter, setReadFilter] = useState("All");

    const token = localStorage.getItem("adminToken");

    const handleLogout = useCallback(() => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const fetchDetails = useCallback(async () => {
        const currentToken = localStorage.getItem("adminToken");
        if (!currentToken) {
            navigate("/admin/login", { replace: true });
            return;
        }

        setLoading(true);
        setError("");
        try {
            const [detailRes, recRes] = await Promise.all([
                fetch(`${API_URL}/api/admin/announcements/${id}`, {
                    headers: { Authorization: `Bearer ${currentToken}` }
                }),
                fetch(`${API_URL}/api/admin/announcements/${id}/recipients`, {
                    headers: { Authorization: `Bearer ${currentToken}` }
                })
            ]);

            if (detailRes.status === 401 || recRes.status === 401) {
                handleLogout();
                return;
            }

            const [detailData, recData] = await Promise.all([
                parseJsonSafe(detailRes),
                parseJsonSafe(recRes)
            ]);

            if (!detailRes.ok || !detailData.success || !detailData.announcement) {
                throw new Error(detailData.message || "Unable to load announcement details.");
            }

            setAnnouncement(detailData.announcement);
            setReadSummary(detailData.readSummary || {
                totalRecipients: 0,
                readCount: 0,
                unreadCount: 0,
                readPercentage: 0
            });
            setEmailSummary(detailData.emailSummary || {
                totalJobs: 0,
                sentCount: 0,
                pendingCount: 0,
                failedCount: 0,
                skippedCount: 0
            });
            setRecipients(Array.isArray(recData.recipients) ? recData.recipients : []);
        } catch (err) {
            setError(err.message || "Failed to load announcement.");
        } finally {
            setLoading(false);
        }
    }, [handleLogout, id, navigate]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchDetails();
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchDetails]);

    const runAction = async (pathSuffix, method = "POST") => {
        const currentToken = localStorage.getItem("adminToken");
        if (!currentToken) {
            navigate("/admin/login", { replace: true });
            return;
        }
        setActionBusy(true);
        setActionMessage("");
        setError("");
        try {
            const res = await fetch(`${API_URL}/api/admin/announcements/${id}${pathSuffix}`, {
                method,
                headers: { Authorization: `Bearer ${currentToken}` }
            });
            const data = await parseJsonSafe(res);
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Action failed.");
            }
            if (method === "DELETE") {
                navigate("/admin/announcements");
                return;
            }
            setActionMessage(data.message || "Announcement updated.");
            await fetchDetails();
        } catch (err) {
            setError(err.message || "Unable to complete request.");
        } finally {
            setActionBusy(false);
            setShowDeleteModal(false);
        }
    };

    const filteredRecipients = useMemo(() => {
        const q = recipientSearch.trim().toLowerCase();
        return recipients.filter((rec) => {
            if (readFilter === "Read" && !rec.is_read) return false;
            if (readFilter === "Unread" && rec.is_read) return false;
            if (q) {
                const hay = [
                    rec.recipient_name,
                    rec.recipient_email,
                    rec.recipient_role,
                    rec.hostel_room_label
                ]
                    .map((v) => String(v || "").toLowerCase())
                    .join(" ");
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [readFilter, recipientSearch, recipients]);

    const adminPhoto = resolveProfilePhotoUrl(admin?.photo, "admins");

    const renderTargetSummary = () => {
        if (!announcement) return "—";
        const d = announcement.targetDetails || {};
        if (announcement.audience_type === "Specific Hostel") {
            return (d.hostels || []).join(", ") || "—";
        }
        if (announcement.audience_type === "Specific Block") {
            return (d.blocks || [])
                .map((b) => `Block ${b.block_name}${b.hostel_name ? ` (${b.hostel_name})` : ""}`)
                .join(", ") || "—";
        }
        if (announcement.audience_type === "Specific Room") {
            return (d.rooms || [])
                .map((r) => `${r.block ? `Block ${r.block} ` : ""}Room ${r.room_no}${r.hostel ? ` (${r.hostel})` : ""}`)
                .join(", ") || "—";
        }
        if (announcement.audience_type === "Specific Students") {
            return (d.students || [])
                .map((s) => `${s.name} (#${s.id})`)
                .join(", ") || "—";
        }
        return announcement.audience_type;
    };

    return (
        <div className="admin-ann-view-page">
            <AdminSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={handleLogout}
            />

            <main className="admin-ann-view-main">
                {/* MOBILE HEADER */}
                <div className="admin-ann-view-mobile-header">
                    <div className="admin-ann-view-mobile-left">
                        <button
                            type="button"
                            className="admin-ann-view-hamburger"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="admin-ann-view-mobile-brand">
                            <div className="admin-ann-view-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Admin Panel</span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="admin-ann-view-mobile-profile"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open profile"
                    >
                        {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : "👤"}
                    </button>
                </div>

                {/* PAGE HEADER */}
                <header className="admin-ann-view-header">
                    <div>
                        <span className="admin-ann-view-eyebrow">ANNOUNCEMENT DETAILS</span>
                        <h1>{announcement ? announcement.title : "Announcement Overview"}</h1>
                        <p>
                            {announcement
                                ? `${announcement.announcement_code} • Created by ${announcement.created_by_name || "Admin"}`
                                : "Inspect announcement content, audience read tracking and email delivery."}
                        </p>
                    </div>

                    <div className="admin-ann-view-header-actions">
                        <button
                            type="button"
                            className="admin-ann-view-btn back"
                            onClick={() => navigate("/admin/announcements")}
                        >
                            ← Back to Announcements
                        </button>

                        {announcement && ["Draft", "Scheduled", "Published"].includes(announcement.status) && (
                            <button
                                type="button"
                                className="admin-ann-view-btn edit"
                                onClick={() => navigate(`/admin/announcements/edit/${announcement.id}`)}
                            >
                                ✏️ Edit
                            </button>
                        )}

                        {announcement && ["Draft", "Scheduled"].includes(announcement.status) && (
                            <button
                                type="button"
                                className="admin-ann-view-btn publish"
                                disabled={actionBusy}
                                onClick={() => runAction("/publish")}
                            >
                                Publish Now
                            </button>
                        )}

                        {announcement && announcement.status === "Scheduled" && (
                            <button
                                type="button"
                                className="admin-ann-view-btn warn"
                                disabled={actionBusy}
                                onClick={() => runAction("/cancel-schedule")}
                            >
                                Cancel Schedule
                            </button>
                        )}

                        {announcement && ["Published", "Expired"].includes(announcement.status) && (
                            <button
                                type="button"
                                className="admin-ann-view-btn archive"
                                disabled={actionBusy}
                                onClick={() => runAction("/archive")}
                            >
                                Archive
                            </button>
                        )}

                        {announcement && (
                            <button
                                type="button"
                                className="admin-ann-view-btn delete"
                                disabled={actionBusy}
                                onClick={() => setShowDeleteModal(true)}
                            >
                                Delete
                            </button>
                        )}

                        <button
                            type="button"
                            className="admin-ann-view-profile-btn"
                            onClick={() => navigate("/admin/profile")}
                            aria-label="Open admin profile"
                        >
                            {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : <span>👤</span>}
                        </button>
                    </div>
                </header>

                {actionMessage && (
                    <div className="admin-ann-view-alert success" role="status">
                        {actionMessage}
                    </div>
                )}
                {error && (
                    <div className="admin-ann-view-alert error" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={fetchDetails}>Retry</button>
                    </div>
                )}

                {loading ? (
                    <section className="admin-ann-view-state">
                        <div>⏳</div>
                        <h2>Loading Announcement Details...</h2>
                        <p>Fetching recipients, read tracking, and email delivery records.</p>
                    </section>
                ) : announcement ? (
                    <>
                        {/* ANNOUNCEMENT INFORMATION & AUDIENCE */}
                        <section className="admin-ann-view-card">
                            <div className="admin-ann-view-badges">
                                <span className="admin-ann-view-code">{announcement.announcement_code}</span>
                                <span className="admin-ann-view-cat">{announcement.category}</span>
                                <span className={`admin-ann-view-priority ${getPrioritySlug(announcement.priority)}`}>
                                    {announcement.priority} Priority
                                </span>
                                <span className={`admin-ann-view-status ${getStatusSlug(announcement.status)}`}>
                                    {announcement.status}
                                </span>
                            </div>

                            <div className="admin-ann-view-desc">
                                {announcement.description}
                            </div>

                            <div className="admin-ann-view-meta-grid">
                                <div>
                                    <span>CREATED BY</span>
                                    <strong>{announcement.created_by_name || "Admin"}</strong>
                                </div>
                                <div>
                                    <span>CREATED DATE</span>
                                    <strong>{formatDateTimeIST(announcement.created_at)}</strong>
                                </div>
                                <div>
                                    <span>PUBLISHED DATE</span>
                                    <strong>{formatDateTimeIST(announcement.published_at, "Not Published Yet")}</strong>
                                </div>
                                {announcement.publish_at && (
                                    <div>
                                        <span>SCHEDULED PUBLISH TIME</span>
                                        <strong>{formatDateTimeIST(announcement.publish_at)}</strong>
                                    </div>
                                )}
                                <div>
                                    <span>EXPIRY DATE</span>
                                    <strong>{formatDateTimeIST(announcement.expires_at, "No Expiry")}</strong>
                                </div>
                                <div>
                                    <span>TARGET AUDIENCE</span>
                                    <strong>{announcement.audience_type}</strong>
                                </div>
                                <div className="full">
                                    <span>SELECTED TARGET DETAILS</span>
                                    <strong>{renderTargetSummary()}</strong>
                                </div>
                            </div>

                            <div className="admin-ann-view-subblock">
                                <h3>Attachments</h3>
                                <AnnouncementAttachmentList
                                    attachments={announcement.attachments || []}
                                    endpointPrefix="/api/admin/announcements"
                                    announcementId={announcement.id}
                                    token={token}
                                />
                            </div>
                        </section>

                        {/* READ TRACKING & EMAIL DELIVERY SUMMARY */}
                        <section className="admin-ann-view-analytics-grid">
                            <div className="admin-ann-view-card">
                                <h2>Read Tracking</h2>
                                <div className="admin-ann-view-kpis">
                                    <div>
                                        <span>Total Recipients</span>
                                        <strong>{readSummary.totalRecipients}</strong>
                                    </div>
                                    <div>
                                        <span>Read</span>
                                        <strong className="green">{readSummary.readCount}</strong>
                                    </div>
                                    <div>
                                        <span>Unread</span>
                                        <strong className="amber">{readSummary.unreadCount}</strong>
                                    </div>
                                    <div>
                                        <span>Read Percentage</span>
                                        <strong className="teal">{readSummary.readPercentage}%</strong>
                                    </div>
                                </div>

                                <div className="admin-ann-view-progress-track">
                                    <div
                                        className="admin-ann-view-progress-fill"
                                        style={{ width: `${Math.min(100, readSummary.readPercentage)}%` }}
                                    />
                                </div>
                            </div>

                            <div className="admin-ann-view-card">
                                <h2>Email Delivery Summary</h2>
                                <div className="admin-ann-view-kpis five">
                                    <div>
                                        <span>Total Jobs</span>
                                        <strong>{emailSummary.totalJobs}</strong>
                                    </div>
                                    <div>
                                        <span>Accepted / Sent</span>
                                        <strong className="green">{emailSummary.sentCount}</strong>
                                    </div>
                                    <div>
                                        <span>Pending</span>
                                        <strong className="blue">{emailSummary.pendingCount}</strong>
                                    </div>
                                    <div>
                                        <span>Failed</span>
                                        <strong className="red">{emailSummary.failedCount}</strong>
                                    </div>
                                    <div>
                                        <span>Skipped</span>
                                        <strong className="muted">{emailSummary.skippedCount}</strong>
                                    </div>
                                </div>
                                <p className="admin-ann-view-email-note">
                                    Note: &ldquo;Accepted / Sent&rdquo; indicates the message was accepted by the SMTP relay provider (Brevo) rather than guaranteed final inbox delivery. Email delivery never counts as announcement read status.
                                </p>
                            </div>
                        </section>

                        {/* RECIPIENT RECORDS TABLE */}
                        <section className="admin-ann-view-card no-pad">
                            <div className="admin-ann-view-rec-header">
                                <div>
                                    <h2>Recipient Records</h2>
                                    <span>{filteredRecipients.length} recipient(s) displayed</span>
                                </div>

                                <div className="admin-ann-view-rec-filters">
                                    <input
                                        type="text"
                                        value={recipientSearch}
                                        onChange={(e) => setRecipientSearch(e.target.value)}
                                        placeholder="Search recipient, email or room..."
                                        aria-label="Search recipients"
                                    />
                                    <select
                                        value={readFilter}
                                        onChange={(e) => setReadFilter(e.target.value)}
                                        aria-label="Filter recipients by read status"
                                    >
                                        <option value="All">All Read States</option>
                                        <option value="Read">Read</option>
                                        <option value="Unread">Unread</option>
                                    </select>
                                </div>
                            </div>

                            {filteredRecipients.length === 0 ? (
                                <div className="admin-ann-view-empty">
                                    {announcement.status === "Draft" || announcement.status === "Scheduled"
                                        ? "Recipients will be resolved and recorded once this announcement is published."
                                        : "No matching recipient records found."}
                                </div>
                            ) : (
                                <div className="admin-ann-view-table-wrapper">
                                    <table className="admin-ann-view-table">
                                        <thead>
                                            <tr>
                                                <th>Recipient</th>
                                                <th>Role</th>
                                                <th>Hostel / Room</th>
                                                <th>Read Status</th>
                                                <th>Read At</th>
                                                <th>Email Status</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredRecipients.map((rec) => (
                                                <tr key={rec.id}>
                                                    <td>
                                                        <strong>{rec.recipient_name || "Recipient"}</strong>
                                                        <small>{rec.recipient_email || "No email on record"}</small>
                                                    </td>
                                                    <td className="cap">{rec.recipient_role}</td>
                                                    <td>{rec.hostel_room_label || "—"}</td>
                                                    <td>
                                                        <span className={`admin-ann-view-read-pill ${rec.is_read ? "read" : "unread"}`}>
                                                            {rec.is_read ? "Read" : "Unread"}
                                                        </span>
                                                    </td>
                                                    <td>{formatDateTimeIST(rec.read_at, "Not Read Yet")}</td>
                                                    <td>
                                                        <span className={`admin-ann-view-email-pill ${rec.email_status || "not_requested"}`}>
                                                            {rec.email_status === "sent"
                                                                ? "Accepted by SMTP"
                                                                : rec.email_status === "not_requested"
                                                                    ? "Email Disabled"
                                                                    : rec.email_status}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </>
                ) : null}

                <footer className="admin-ann-view-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>

            {showDeleteModal && announcement && (
                <div className="admin-ann-view-modal-overlay" role="dialog" aria-modal="true">
                    <div className="admin-ann-view-modal">
                        <h3>Delete Announcement?</h3>
                        <p>
                            Delete <strong>{announcement.announcement_code} — {announcement.title}</strong>?
                            {announcement.status === "Published"
                                ? " Active recipient feeds will no longer show it, while read tracking and email delivery records remain preserved."
                                : ""}
                        </p>
                        <div className="admin-ann-view-modal-actions">
                            <button type="button" onClick={() => setShowDeleteModal(false)} disabled={actionBusy}>
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="danger"
                                onClick={() => runAction("", "DELETE")}
                                disabled={actionBusy}
                            >
                                {actionBusy ? "Deleting..." : "Confirm Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ViewAnnouncement;
