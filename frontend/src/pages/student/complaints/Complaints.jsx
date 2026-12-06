import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import "./Complaints.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const POLL_INTERVAL_MS = 15000;
const PAGE_SIZE = 10;

const DB_STATUS_OPTIONS = [
    "Submitted",
    "Assigned",
    "In Progress",
    "Resolution Pending",
    "OTP Verification",
    "Closed"
];

function resolveUploadUrl(value, defaultFolder) {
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
    if (normalized.startsWith(`${defaultFolder}/`)) {
        return `${API_URL}/uploads/${normalized}`;
    }
    return `${API_URL}/uploads/${defaultFolder}/${normalized}`;
}

function getInitials(name, fallback = "S") {
    if (!name) return fallback;
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDate(value) {
    if (!value) return "—";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function formatDateTime(value, emptyLabel = "Not Set") {
    if (!value) return emptyLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatTimeOnly(isoTimestamp) {
    if (!isoTimestamp) return "";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function getStatusClass(status) {
    return String(status || "Submitted")
        .toLowerCase()
        .replace(/\s+/g, "-");
}

function PersonAvatar({ photo, folder, name, fallback = "S" }) {
    const [imgFailed, setImgFailed] = useState(false);
    const src = !imgFailed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className="complaints-avatar">
            {src ? (
                <img
                    src={src}
                    alt={name || "Avatar"}
                    onError={() => setImgFailed(true)}
                />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function Complaints() {
    const navigate = useNavigate();

    const [student, setStudent] = useState(() => {
        try {
            const saved = localStorage.getItem("student");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [studentPhotoError, setStudentPhotoError] = useState(false);

    const [complaints, setComplaints] = useState([]);
    const [historyComplaints, setHistoryComplaints] = useState([]);
    const [summary, setSummary] = useState(null);
    const [viewMode, setViewMode] = useState("all");

    const [initialLoading, setInitialLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState("");

    const [search, setSearch] = useState("");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [currentPage, setCurrentPage] = useState(1);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);

    const getToken = () => localStorage.getItem("studentToken") || localStorage.getItem("token");

    const logout = useCallback(() => {
        setMobileMenuOpen(false);
        localStorage.removeItem("studentToken");
        localStorage.removeItem("token");
        localStorage.removeItem("student");
        navigate("/student/login", { replace: true });
    }, [navigate]);

    const parseJsonSafe = useCallback(async (response) => {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
            throw new Error(`Unexpected server response (HTTP ${response.status}).`);
        }
        return response.json();
    }, []);

    const fetchComplaintData = useCallback(async ({ background = false } = {}) => {
        const token = getToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        if (inFlightRef.current) return;
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        inFlightRef.current = true;

        try {
            if (hasLoadedOnceRef.current || background) {
                setIsRefreshing(true);
            }

            const [allRes, histRes, profRes] = await Promise.all([
                fetch(`${API_URL}/api/student/complaints`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/student/complaints/history`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/student/complaints/profile`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                })
            ]);

            if (allRes.status === 401 || histRes.status === 401 || profRes.status === 401) {
                logout();
                return;
            }

            const allData = await parseJsonSafe(allRes);
            const histData = await parseJsonSafe(histRes);

            if (!allRes.ok || !allData.success) {
                throw new Error(allData.message || "Failed to load complaints.");
            }
            if (!histRes.ok || !histData.success) {
                throw new Error(histData.message || "Failed to load complaint history.");
            }

            if (profRes.ok) {
                try {
                    const profData = await parseJsonSafe(profRes);
                    if (profData.success && profData.student) {
                        setStudent(profData.student);
                        localStorage.setItem("student", JSON.stringify(profData.student));
                    }
                } catch {
                    // Keep existing student state
                }
            }

            setComplaints(Array.isArray(allData.complaints) ? allData.complaints : []);
            setSummary(allData.summary || null);
            setHistoryComplaints(Array.isArray(histData.complaints) ? histData.complaints : []);
            setLastUpdated(new Date().toISOString());
            setError("");
            hasLoadedOnceRef.current = true;
        } catch (err) {
            if (err.name === "AbortError") return;
            console.error("Fetch Student Complaints Error:", err);
            setError(err.message || "Unable to load complaints.");
        } finally {
            inFlightRef.current = false;
            setInitialLoading(false);
            setIsRefreshing(false);
        }
    }, [logout, navigate, parseJsonSafe]);

    useEffect(() => {
        const initialTimer = setTimeout(() => {
            fetchComplaintData({ background: false });
        }, 0);

        let intervalId = null;

        const startPolling = () => {
            if (intervalId) return;
            intervalId = setInterval(() => {
                if (document.visibilityState === "visible") {
                    fetchComplaintData({ background: true });
                }
            }, POLL_INTERVAL_MS);
        };

        const stopPolling = () => {
            if (intervalId) {
                clearInterval(intervalId);
                intervalId = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintData({ background: true });
                startPolling();
            } else {
                stopPolling();
            }
        };

        const handleWindowFocus = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintData({ background: true });
            }
        };

        if (document.visibilityState === "visible") {
            startPolling();
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("focus", handleWindowFocus);

        return () => {
            clearTimeout(initialTimer);
            stopPolling();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("focus", handleWindowFocus);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchComplaintData]);

    const activeDataset = viewMode === "history" ? historyComplaints : complaints;

    const categoryOptions = useMemo(() => {
        return Array.from(new Set(complaints.map((c) => c.category).filter(Boolean))).sort();
    }, [complaints]);

    const statusOptions = useMemo(() => {
        const present = new Set(complaints.map((c) => c.status).filter(Boolean));
        const ordered = DB_STATUS_OPTIONS.filter((s) => present.has(s));
        for (const s of present) {
            if (!ordered.includes(s)) ordered.push(s);
        }
        return ordered.length > 0 ? ordered : DB_STATUS_OPTIONS;
    }, [complaints]);

    const filteredComplaints = useMemo(() => {
        const q = search.trim().toLowerCase();
        const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
        const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;

        return activeDataset.filter((c) => {
            if (q) {
                const match =
                    String(c.complaint_code || "").toLowerCase().includes(q) ||
                    String(c.subject || "").toLowerCase().includes(q);
                if (!match) return false;
            }

            if (viewMode === "all" && statusFilter !== "All" && c.status !== statusFilter) {
                return false;
            }

            if (categoryFilter !== "All" && c.category !== categoryFilter) {
                return false;
            }

            if (fromMs !== null || toMs !== null) {
                const createdMs = c.created_at ? new Date(c.created_at).getTime() : NaN;
                if (Number.isNaN(createdMs)) return false;
                if (fromMs !== null && createdMs < fromMs) return false;
                if (toMs !== null && createdMs > toMs) return false;
            }

            return true;
        });
    }, [activeDataset, categoryFilter, dateFrom, dateTo, search, statusFilter, viewMode]);

    const totalPages = Math.max(1, Math.ceil(filteredComplaints.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedComplaints = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredComplaints.slice(start, start + PAGE_SIZE);
    }, [filteredComplaints, safePage]);

    const handleResetFilters = () => {
        setSearch("");
        setCategoryFilter("All");
        setStatusFilter("All");
        setDateFrom("");
        setDateTo("");
        setCurrentPage(1);
    };

    const hasActiveFilters =
        Boolean(search.trim()) ||
        categoryFilter !== "All" ||
        statusFilter !== "All" ||
        Boolean(dateFrom) ||
        Boolean(dateTo);

    const summaryCards = [
        { key: "total", label: "TOTAL COMPLAINTS", icon: "📩", tone: "total", value: summary ? summary.total : "—" },
        { key: "submitted", label: "SUBMITTED / AWAITING ASSIGNMENT", icon: "📥", tone: "submitted", value: summary ? summary.submitted : "—" },
        { key: "assigned", label: "ASSIGNED COMPLAINTS", icon: "👷", tone: "assigned", value: summary ? summary.assigned : "—" },
        { key: "in_progress", label: "IN PROGRESS", icon: "🔧", tone: "progress", value: summary ? summary.in_progress : "—" },
        { key: "awaiting_otp", label: "AWAITING OTP VERIFICATION", icon: "🔐", tone: "otp", value: summary ? summary.awaiting_otp : "—" },
        { key: "closed", label: "CLOSED COMPLAINTS", icon: "✅", tone: "closed", value: summary ? summary.closed : "—" }
    ];

    const studentPhoto = !studentPhotoError && student?.photo ? resolveUploadUrl(student.photo, "students") : "";
    const initials = getInitials(student?.name, "ST");

    return (
        <div className="complaints-page">
            <StudentSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={logout}
            />

            <main className="complaints-main">
                {/* MOBILE HEADER */}
                <header className="complaints-mobile-header">
                    <div className="complaints-mobile-left">
                        <button
                            type="button"
                            className="complaints-mobile-menu"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open student menu"
                        >
                            ☰
                        </button>
                        <div className="complaints-mobile-brand">
                            <div className="complaints-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Student Portal</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="complaints-mobile-photo"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {studentPhoto ? (
                            <img src={studentPhoto} alt="Student profile" onError={() => setStudentPhotoError(true)} />
                        ) : (
                            <span>{initials}</span>
                        )}
                    </button>
                </header>

                {/* DESKTOP HEADER */}
                <header className="complaints-topbar">
                    <div className="complaints-heading">
                        <span className="complaints-eyebrow">HOSTEL SERVICES</span>
                        <h1>My Complaints</h1>
                        <p>Raise complaints, track resolution progress and view assigned staff details.</p>
                    </div>

                    <div className="complaints-topbar-actions">
                        {lastUpdated && (
                            <span className="complaints-last-updated">
                                {isRefreshing ? "Updating..." : `Updated ${formatTimeOnly(lastUpdated)}`}
                            </span>
                        )}
                        <button
                            type="button"
                            className="complaints-refresh-btn"
                            onClick={() => fetchComplaintData({ background: hasLoadedOnceRef.current })}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? "↻ Refreshing..." : "↻ Refresh"}
                        </button>
                        <button
                            type="button"
                            className="complaints-new-btn"
                            onClick={() => navigate("/student/complaints/new")}
                        >
                            + Raise New Complaint
                        </button>
                        <button
                            type="button"
                            className="complaints-desktop-photo-btn"
                            onClick={() => navigate("/student/profile")}
                            aria-label="Open student profile"
                        >
                            {studentPhoto ? (
                                <img src={studentPhoto} alt="Student profile" onError={() => setStudentPhotoError(true)} />
                            ) : (
                                <span>{initials}</span>
                            )}
                        </button>
                    </div>
                </header>

                {/* RECOVERABLE ERROR BANNER */}
                {error && (
                    <div className="complaints-error-banner" role="alert">
                        <div>
                            <strong>Unable to load latest complaints</strong>
                            <p>{error}</p>
                        </div>
                        <button type="button" onClick={() => fetchComplaintData({ background: hasLoadedOnceRef.current })}>
                            Try Again
                        </button>
                    </div>
                )}

                {initialLoading ? (
                    <section className="complaints-loading-card">
                        <div className="complaints-loader" />
                        <h2>Loading My Complaints...</h2>
                        <p>Fetching your complaints and resolution updates.</p>
                    </section>
                ) : (
                    <>
                        {/* 6 SUMMARY CARDS */}
                        <section className="complaints-summary-grid" aria-label="Complaint summary">
                            {summaryCards.map((card) => (
                                <div key={card.key} className="complaints-summary-card">
                                    <div className={`complaints-summary-icon ${card.tone}`}>{card.icon}</div>
                                    <div>
                                        <span>{card.label}</span>
                                        <strong>{card.value}</strong>
                                    </div>
                                </div>
                            ))}
                        </section>

                        {/* TABS & FILTERS */}
                        <section className="complaints-toolbar">
                            <div className="complaints-tabs" role="tablist">
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={viewMode === "all"}
                                    className={`complaints-tab ${viewMode === "all" ? "active" : ""}`}
                                    onClick={() => {
                                        setViewMode("all");
                                        setCurrentPage(1);
                                    }}
                                >
                                    All Complaints ({complaints.length})
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={viewMode === "history"}
                                    className={`complaints-tab ${viewMode === "history" ? "active" : ""}`}
                                    onClick={() => {
                                        setViewMode("history");
                                        setCurrentPage(1);
                                    }}
                                >
                                    Complaint History ({historyComplaints.length})
                                </button>
                            </div>

                            <div className="complaints-filters">
                                <div className="complaints-search">
                                    <span>🔍</span>
                                    <input
                                        type="text"
                                        value={search}
                                        onChange={(e) => {
                                            setSearch(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        placeholder="Search by complaint code or subject..."
                                        aria-label="Search by complaint code or subject"
                                    />
                                </div>

                                <select
                                    value={categoryFilter}
                                    onChange={(e) => {
                                        setCategoryFilter(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    aria-label="Filter by category"
                                >
                                    <option value="All">All Categories</option>
                                    {categoryOptions.map((cat) => (
                                        <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                </select>

                                {viewMode === "all" && (
                                    <select
                                        value={statusFilter}
                                        onChange={(e) => {
                                            setStatusFilter(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="Filter by status"
                                    >
                                        <option value="All">All Statuses</option>
                                        {statusOptions.map((st) => (
                                            <option key={st} value={st}>{st}</option>
                                        ))}
                                    </select>
                                )}

                                <div className="complaints-date-group">
                                    <input
                                        type="date"
                                        value={dateFrom}
                                        onChange={(e) => {
                                            setDateFrom(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="From date"
                                    />
                                    <span>to</span>
                                    <input
                                        type="date"
                                        value={dateTo}
                                        onChange={(e) => {
                                            setDateTo(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="To date"
                                    />
                                </div>

                                {hasActiveFilters && (
                                    <button type="button" className="complaints-reset-btn" onClick={handleResetFilters}>
                                        Reset Filters
                                    </button>
                                )}
                            </div>
                        </section>

                        {/* LISTING SECTION */}
                        <section className="complaints-list-card">
                            <div className="complaints-card-head">
                                <div>
                                    <span>{viewMode === "history" ? "OTP-VERIFIED & CLOSED" : "COMPLAINT TRACKING"}</span>
                                    <h2>{viewMode === "history" ? "Complaint History" : "My Complaints"}</h2>
                                </div>
                                <div className="complaints-count-badge">
                                    {filteredComplaints.length} {filteredComplaints.length === 1 ? "Complaint" : "Complaints"}
                                </div>
                            </div>

                            {filteredComplaints.length === 0 ? (
                                <div className="complaints-empty">
                                    <div className="complaints-empty-icon">
                                        {activeDataset.length === 0 ? "📋" : "🔍"}
                                    </div>
                                    <h3>
                                        {activeDataset.length === 0
                                            ? viewMode === "history"
                                                ? "No Closed Complaints Yet"
                                                : "No Complaints Submitted Yet"
                                            : "No Matching Complaints"}
                                    </h3>
                                    <p>
                                        {activeDataset.length === 0
                                            ? viewMode === "history"
                                                ? "Completed complaints confirmed via OTP verification will appear here."
                                                : "Raise your first complaint to assign a hostel staff member automatically."
                                            : "Adjust or reset your search and filter selections."}
                                    </p>
                                    {activeDataset.length === 0 && viewMode === "all" && (
                                        <button
                                            type="button"
                                            className="complaints-new-btn"
                                            onClick={() => navigate("/student/complaints/new")}
                                        >
                                            + Raise New Complaint
                                        </button>
                                    )}
                                    {hasActiveFilters && (
                                        <button type="button" className="complaints-reset-btn" onClick={handleResetFilters}>
                                            Reset Filters
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <>
                                    {/* DESKTOP TABLE */}
                                    <div className="complaints-table-wrap">
                                        <table className="complaints-table">
                                            <thead>
                                                <tr>
                                                    <th>Complaint</th>
                                                    <th>Category</th>
                                                    <th>Room</th>
                                                    <th>Assigned Staff</th>
                                                    <th>Submitted</th>
                                                    <th>{viewMode === "history" ? "Closed & OTP" : "Expected Resolution"}</th>
                                                    <th>Status</th>
                                                    <th>Rating</th>
                                                    <th>Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {paginatedComplaints.map((c) => (
                                                    <tr key={c.id}>
                                                        <td>
                                                            <strong className="complaints-code">{c.complaint_code}</strong>
                                                            <div className="complaints-subject-title">{c.subject}</div>
                                                            <p className="complaints-short-desc">
                                                                {c.description && c.description.length > 65
                                                                    ? `${c.description.slice(0, 65)}...`
                                                                    : c.description || "—"}
                                                            </p>
                                                        </td>

                                                        <td>
                                                            <span className="complaints-category-pill">{c.category}</span>
                                                        </td>

                                                        <td>
                                                            {c.room_no ? `Room ${c.room_no}` : "—"}
                                                        </td>

                                                        <td>
                                                            {c.assigned_staff_name ? (
                                                                <div className="complaints-staff-cell">
                                                                    <PersonAvatar
                                                                        photo={c.assigned_staff_photo}
                                                                        folder="staff"
                                                                        name={c.assigned_staff_name}
                                                                        fallback="ST"
                                                                    />
                                                                    <div>
                                                                        <strong>{c.assigned_staff_name}</strong>
                                                                        <span>{c.assigned_staff_mobile || "—"}</span>
                                                                    </div>
                                                                </div>
                                                            ) : (
                                                                <span className="complaints-muted">Awaiting Assignment</span>
                                                            )}
                                                        </td>

                                                        <td>{formatDate(c.created_at)}</td>

                                                        <td>
                                                            {viewMode === "history" ? (
                                                                <div>
                                                                    <div>{formatDate(c.closed_at)}</div>
                                                                    <span className="complaints-muted">
                                                                        OTP {c.otp_verified === "Yes" ? "Verified" : "Pending"}
                                                                    </span>
                                                                </div>
                                                            ) : (
                                                                <div>
                                                                    <div>{formatDateTime(c.expected_resolution_at, "Pending")}</div>
                                                                    {c.is_overdue && <span className="complaints-overdue-badge">Overdue</span>}
                                                                </div>
                                                            )}
                                                        </td>

                                                        <td>
                                                            <span className={`complaints-status status-${getStatusClass(c.status)}`}>
                                                                {c.status}
                                                            </span>
                                                        </td>

                                                        <td>
                                                            {c.rating !== null && c.rating !== undefined ? (
                                                                <span className="complaints-rating-pill">★ {c.rating}/5</span>
                                                            ) : c.can_rate ? (
                                                                <button
                                                                    type="button"
                                                                    className="complaints-rate-btn"
                                                                    onClick={() => navigate(`/student/complaints/view/${c.id}?rate=1`)}
                                                                >
                                                                    ★ Rate Complaint
                                                                </button>
                                                            ) : (
                                                                <span className="complaints-muted">Pending closure</span>
                                                            )}
                                                        </td>

                                                        <td>
                                                            <button
                                                                type="button"
                                                                className="complaints-view-btn"
                                                                onClick={() => navigate(`/student/complaints/view/${c.id}`)}
                                                            >
                                                                View Details
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    {/* MOBILE CARDS (<= 768px) */}
                                    <div className="complaints-mobile-list">
                                        {paginatedComplaints.map((c) => (
                                            <article key={c.id} className="complaints-mobile-card">
                                                <div className="complaints-mobile-card-top">
                                                    <div>
                                                        <span className="complaints-code">{c.complaint_code}</span>
                                                        <span className="complaints-category-pill">{c.category}</span>
                                                    </div>
                                                    <div className="complaints-status-stack">
                                                        <span className={`complaints-status status-${getStatusClass(c.status)}`}>
                                                            {c.status}
                                                        </span>
                                                        {c.is_overdue && <span className="complaints-overdue-badge">Overdue</span>}
                                                    </div>
                                                </div>

                                                <h3 className="complaints-mobile-subject">{c.subject}</h3>
                                                <p className="complaints-short-desc">
                                                    {c.description && c.description.length > 90
                                                        ? `${c.description.slice(0, 90)}...`
                                                        : c.description || "—"}
                                                </p>

                                                <div className="complaints-mobile-meta-grid">
                                                    <div>
                                                        <small>Current Room</small>
                                                        <strong>{c.room_no ? `Room ${c.room_no}` : "Unassigned"}</strong>
                                                    </div>
                                                    <div>
                                                        <small>Submitted</small>
                                                        <strong>{formatDate(c.created_at)}</strong>
                                                    </div>
                                                    <div>
                                                        <small>Assigned Staff</small>
                                                        <strong>{c.assigned_staff_name || "Awaiting Assignment"}</strong>
                                                    </div>
                                                    <div>
                                                        <small>Expected Resolution</small>
                                                        <strong>{formatDateTime(c.expected_resolution_at, "Pending")}</strong>
                                                    </div>
                                                </div>

                                                <div className="complaints-mobile-card-actions">
                                                    {c.can_rate && (
                                                        <button
                                                            type="button"
                                                            className="complaints-rate-btn"
                                                            onClick={() => navigate(`/student/complaints/view/${c.id}?rate=1`)}
                                                        >
                                                            ★ Rate Complaint
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        className="complaints-view-btn"
                                                        onClick={() => navigate(`/student/complaints/view/${c.id}`)}
                                                    >
                                                        View Details
                                                    </button>
                                                </div>
                                            </article>
                                        ))}
                                    </div>

                                    {totalPages > 1 && (
                                        <div className="complaints-pagination">
                                            <button
                                                type="button"
                                                disabled={safePage <= 1}
                                                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                            >
                                                ← Previous
                                            </button>
                                            <span>Page {safePage} of {totalPages}</span>
                                            <button
                                                type="button"
                                                disabled={safePage >= totalPages}
                                                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                            >
                                                Next →
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </section>
                    </>
                )}

                <footer className="complaints-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Student Portal</span>
                </footer>
            </main>
        </div>
    );
}

export default Complaints;
