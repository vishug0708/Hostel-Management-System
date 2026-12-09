import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    ANNOUNCEMENT_CATEGORIES,
    ANNOUNCEMENT_STATUSES,
    API_URL,
    formatDateTimeIST,
    getPrioritySlug,
    getStatusSlug,
    parseJsonSafe,
    resolveProfilePhotoUrl
} from "../../components/announcements/announcementHelpers";
import "./Announcements.css";

function Announcements() {
    const navigate = useNavigate();

    const [admin, setAdmin] = useState(() => {
        try {
            const saved = localStorage.getItem("admin");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const [announcements, setAnnouncements] = useState([]);
    const [stats, setStats] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [actionMessage, setActionMessage] = useState("");
    const [actionError, setActionError] = useState("");

    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");

    const [deleteTarget, setDeleteTarget] = useState(null);
    const [actionBusyId, setActionBusyId] = useState(null);

    const abortRef = useRef(null);

    const handleLogout = useCallback(() => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const fetchDashboardData = useCallback(async () => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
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
            const [listRes, statsRes, profRes] = await Promise.all([
                fetch(`${API_URL}/api/admin/announcements`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/admin/announcements/stats`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/admin/profile`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }).catch(() => null)
            ]);

            if (listRes.status === 401 || statsRes.status === 401) {
                handleLogout();
                return;
            }

            const [listData, statsData] = await Promise.all([
                parseJsonSafe(listRes),
                parseJsonSafe(statsRes)
            ]);

            if (!listRes.ok || !listData.success) {
                throw new Error(listData.message || "Failed to load announcements.");
            }
            if (!statsRes.ok || !statsData.success) {
                throw new Error(statsData.message || "Failed to load announcement statistics.");
            }

            if (profRes && profRes.ok) {
                const profData = await parseJsonSafe(profRes);
                if (profData?.admin) {
                    setAdmin(profData.admin);
                    localStorage.setItem("admin", JSON.stringify(profData.admin));
                }
            }

            setAnnouncements(Array.isArray(listData.announcements) ? listData.announcements : []);
            setStats(statsData.stats || null);
        } catch (err) {
            if (err.name === "AbortError") return;
            setError(err.message || "Unable to connect to the server.");
        } finally {
            setLoading(false);
        }
    }, [handleLogout, navigate]);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchDashboardData();
        }, 0);

        return () => {
            clearTimeout(timer);
            if (abortRef.current) abortRef.current.abort();
        };
    }, [fetchDashboardData]);

    const filteredAnnouncements = useMemo(() => {
        const q = search.trim().toLowerCase();
        return announcements.filter((item) => {
            if (q) {
                const code = String(item.announcement_code || "").toLowerCase();
                const title = String(item.title || "").toLowerCase();
                if (!code.includes(q) && !title.includes(q)) return false;
            }
            if (categoryFilter !== "All" && item.category !== categoryFilter) {
                return false;
            }
            if (statusFilter !== "All" && item.status !== statusFilter) {
                return false;
            }
            return true;
        });
    }, [announcements, categoryFilter, search, statusFilter]);

    const runAnnouncementAction = async (id, pathSuffix, method = "POST") => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        setActionBusyId(id);
        setActionMessage("");
        setActionError("");

        try {
            const response = await fetch(
                `${API_URL}/api/admin/announcements/${id}${pathSuffix}`,
                {
                    method,
                    headers: { Authorization: `Bearer ${token}` }
                }
            );
            const data = await parseJsonSafe(response);
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Action failed.");
            }
            setActionMessage(data.message || "Announcement updated.");
            setDeleteTarget(null);
            await fetchDashboardData();
        } catch (err) {
            setActionError(err.message || "Unable to perform action.");
        } finally {
            setActionBusyId(null);
        }
    };

    const adminPhoto = resolveProfilePhotoUrl(admin?.photo, "admins");

    const summaryCards = [
        {
            key: "total",
            label: "TOTAL ANNOUNCEMENTS",
            icon: "📢",
            tone: "total",
            value: loading || error || !stats ? "—" : stats.totalAnnouncements
        },
        {
            key: "published",
            label: "PUBLISHED",
            icon: "✅",
            tone: "published",
            value: loading || error || !stats ? "—" : stats.publishedCount
        },
        {
            key: "scheduled",
            label: "SCHEDULED",
            icon: "🗓️",
            tone: "scheduled",
            value: loading || error || !stats ? "—" : stats.scheduledCount
        },
        {
            key: "drafts",
            label: "DRAFTS",
            icon: "📝",
            tone: "draft",
            value: loading || error || !stats ? "—" : stats.draftCount
        }
    ];

    const hasActiveFilters =
        Boolean(search.trim()) ||
        categoryFilter !== "All" ||
        statusFilter !== "All";

    return (
        <div className="admin-ann-page">
            <AdminSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={handleLogout}
            />

            <main className="admin-ann-main">
                {/* MOBILE NAVBAR */}
                <div className="admin-ann-mobile-header">
                    <div className="admin-ann-mobile-left">
                        <button
                            type="button"
                            className="admin-ann-hamburger"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="admin-ann-mobile-brand">
                            <div className="admin-ann-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Admin Panel</span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="admin-ann-mobile-profile"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open admin profile"
                    >
                        {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : "👤"}
                    </button>
                </div>

                {/* PAGE HEADER */}
                <header className="admin-ann-header">
                    <div>
                        <span className="admin-ann-eyebrow">ANNOUNCEMENT MANAGEMENT</span>
                        <h1>Announcements</h1>
                        <p>Create and manage official hostel announcements.</p>
                    </div>

                    <div className="admin-ann-header-actions">
                        <button
                            type="button"
                            className="admin-ann-create-btn"
                            onClick={() => navigate("/admin/announcements/add")}
                        >
                            + Create Announcement
                        </button>

                        <button
                            type="button"
                            className="admin-ann-profile-btn"
                            onClick={() => navigate("/admin/profile")}
                            aria-label="Open admin profile"
                        >
                            {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : <span>👤</span>}
                        </button>
                    </div>
                </header>

                {/* FEEDBACK BANNERS */}
                {actionMessage && (
                    <div className="admin-ann-banner success" role="status">
                        <span>{actionMessage}</span>
                        <button type="button" onClick={() => setActionMessage("")}>×</button>
                    </div>
                )}
                {actionError && (
                    <div className="admin-ann-banner error" role="alert">
                        <span>{actionError}</span>
                        <button type="button" onClick={() => setActionError("")}>×</button>
                    </div>
                )}
                {error && (
                    <div className="admin-ann-error-box" role="alert">
                        <div>
                            <strong>Unable to load announcements</strong>
                            <p>{error}</p>
                        </div>
                        <button type="button" onClick={fetchDashboardData}>
                            Retry
                        </button>
                    </div>
                )}

                {/* FOUR SUMMARY CARDS */}
                <section className="admin-ann-summary" aria-label="Announcement counts">
                    {summaryCards.map((card) => (
                        <div key={card.key} className="admin-ann-stat-card">
                            <div className={`admin-ann-stat-icon ${card.tone}`}>
                                {card.icon}
                            </div>
                            <div>
                                <span>{card.label}</span>
                                <strong>{card.value}</strong>
                            </div>
                        </div>
                    ))}
                </section>

                {/* SEARCH & FILTERS */}
                <section className="admin-ann-toolbar">
                    <div className="admin-ann-search">
                        <span>🔍</span>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by announcement code or title..."
                            aria-label="Search announcements"
                        />
                    </div>

                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        aria-label="Filter by category"
                    >
                        <option value="All">All Categories</option>
                        {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>{cat}</option>
                        ))}
                    </select>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        aria-label="Filter by status"
                    >
                        <option value="All">All Statuses</option>
                        {ANNOUNCEMENT_STATUSES.map((st) => (
                            <option key={st} value={st}>{st}</option>
                        ))}
                    </select>

                    {hasActiveFilters && (
                        <button
                            type="button"
                            className="admin-ann-reset-btn"
                            onClick={() => {
                                setSearch("");
                                setCategoryFilter("All");
                                setStatusFilter("All");
                            }}
                        >
                            Reset
                        </button>
                    )}
                </section>

                {/* TABLE CARD */}
                <section className="admin-ann-card">
                    <div className="admin-ann-card-header">
                        <div>
                            <span>OFFICIAL NOTICES</span>
                            <h2>Announcement Records</h2>
                        </div>
                        <span className="admin-ann-count">
                            {loading ? "Loading..." : `${filteredAnnouncements.length} Record(s)`}
                        </span>
                    </div>

                    {loading ? (
                        <div className="admin-ann-state">
                            <div className="admin-ann-spinner">⏳</div>
                            <h3>Loading Announcements...</h3>
                            <p>Fetching official hostel notices from the server.</p>
                        </div>
                    ) : error ? (
                        <div className="admin-ann-state">
                            <div>⚠️</div>
                            <h3>Could Not Display Announcements</h3>
                            <p>Please retry loading announcement records above.</p>
                        </div>
                    ) : filteredAnnouncements.length === 0 ? (
                        <div className="admin-ann-state">
                            <div>📢</div>
                            <h3>
                                {hasActiveFilters
                                    ? "No Matching Announcements"
                                    : "No Announcements Created Yet"}
                            </h3>
                            <p>
                                {hasActiveFilters
                                    ? "No announcements match your search or selected filters."
                                    : "Create your first announcement to notify students, rectors, or staff."}
                            </p>
                            {!hasActiveFilters && (
                                <button
                                    type="button"
                                    className="admin-ann-create-btn"
                                    onClick={() => navigate("/admin/announcements/add")}
                                >
                                    + Create Announcement
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="admin-ann-table-wrapper">
                            <table className="admin-ann-table">
                                <thead>
                                    <tr>
                                        <th>Announcement No.</th>
                                        <th>Title</th>
                                        <th>Category</th>
                                        <th>Audience</th>
                                        <th>Priority</th>
                                        <th>Publish Date</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredAnnouncements.map((item) => {
                                        const busy = actionBusyId === item.id;
                                        const publishDisplay = item.published_at
                                            ? formatDateTimeIST(item.published_at)
                                            : item.publish_at
                                                ? formatDateTimeIST(item.publish_at)
                                                : "Not Scheduled";

                                        return (
                                            <tr key={item.id}>
                                                <td>
                                                    <strong className="admin-ann-code">
                                                        {item.announcement_code || `ANN-${item.id}`}
                                                    </strong>
                                                </td>
                                                <td>
                                                    <div className="admin-ann-title-cell">
                                                        <strong>{item.title}</strong>
                                                        {item.attachment_count > 0 && (
                                                            <span>📎 {item.attachment_count} attachment(s)</span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td>
                                                    <span className="admin-ann-category-pill">
                                                        {item.category}
                                                    </span>
                                                </td>
                                                <td>{item.audience_type}</td>
                                                <td>
                                                    <span className={`admin-ann-priority ${getPrioritySlug(item.priority)}`}>
                                                        {item.priority}
                                                    </span>
                                                </td>
                                                <td className="admin-ann-date-cell">{publishDisplay}</td>
                                                <td>
                                                    <span className={`admin-ann-status ${getStatusSlug(item.status)}`}>
                                                        {item.status}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="admin-ann-row-actions">
                                                        <button
                                                            type="button"
                                                            className="admin-ann-btn view"
                                                            onClick={() => navigate(`/admin/announcements/view/${item.id}`)}
                                                        >
                                                            View Details
                                                        </button>

                                                        {(item.status === "Draft" || item.status === "Scheduled" || item.status === "Published") && (
                                                            <button
                                                                type="button"
                                                                className="admin-ann-btn edit"
                                                                onClick={() => navigate(`/admin/announcements/edit/${item.id}`)}
                                                            >
                                                                Edit
                                                            </button>
                                                        )}

                                                        {(item.status === "Draft" || item.status === "Scheduled") && (
                                                            <button
                                                                type="button"
                                                                className="admin-ann-btn publish"
                                                                disabled={busy}
                                                                onClick={() => runAnnouncementAction(item.id, "/publish")}
                                                            >
                                                                Publish
                                                            </button>
                                                        )}

                                                        {item.status === "Scheduled" && (
                                                            <button
                                                                type="button"
                                                                className="admin-ann-btn warn"
                                                                disabled={busy}
                                                                onClick={() => runAnnouncementAction(item.id, "/cancel-schedule")}
                                                            >
                                                                Cancel Schedule
                                                            </button>
                                                        )}

                                                        {(item.status === "Published" || item.status === "Expired") && (
                                                            <button
                                                                type="button"
                                                                className="admin-ann-btn archive"
                                                                disabled={busy}
                                                                onClick={() => runAnnouncementAction(item.id, "/archive")}
                                                            >
                                                                Archive
                                                            </button>
                                                        )}

                                                        <button
                                                            type="button"
                                                            className="admin-ann-btn delete"
                                                            disabled={busy}
                                                            onClick={() => setDeleteTarget(item)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <footer className="admin-ann-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>

            {/* DELETE CONFIRMATION DIALOG */}
            {deleteTarget && (
                <div className="admin-ann-modal-overlay" role="dialog" aria-modal="true">
                    <div className="admin-ann-modal">
                        <h3>Delete Announcement?</h3>
                        <p>
                            Are you sure you want to delete{" "}
                            <strong>{deleteTarget.announcement_code} — {deleteTarget.title}</strong>?
                            {deleteTarget.status === "Published"
                                ? " This removes it from active recipient feeds while preserving read history and delivery audit logs."
                                : ""}
                        </p>
                        <div className="admin-ann-modal-actions">
                            <button
                                type="button"
                                className="admin-ann-modal-cancel"
                                disabled={actionBusyId === deleteTarget.id}
                                onClick={() => setDeleteTarget(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="admin-ann-modal-confirm"
                                disabled={actionBusyId === deleteTarget.id}
                                onClick={() => runAnnouncementAction(deleteTarget.id, "", "DELETE")}
                            >
                                {actionBusyId === deleteTarget.id ? "Deleting..." : "Confirm Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Announcements;
