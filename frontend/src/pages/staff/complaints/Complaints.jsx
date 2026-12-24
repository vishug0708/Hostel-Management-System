import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Complaints.css";

const API_URL = API_ORIGIN;
const POLL_INTERVAL_MS = 15000;
const PAGE_SIZE = 10;

const STATUS_OPTIONS = [
    "Assigned",
    "In Progress",
    "Resolution Pending",
    "OTP Verification",
    "Closed"
];

const CATEGORY_OPTIONS = [
    "Electrical",
    "Plumbing",
    "Carpenter",
    "Cleaning",
    "IT",
    "Maintenance"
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

function formatDateTimeIST(value, emptyLabel = "Not Set") {
    if (!value) return emptyLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatDateInputKeyIST(value) {
    if (!value) return "";
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return "";
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(parsed);
    const year = parts.find((p) => p.type === "year")?.value || "";
    const month = parts.find((p) => p.type === "month")?.value || "";
    const day = parts.find((p) => p.type === "day")?.value || "";
    return year && month && day ? `${year}-${month}-${day}` : "";
}

function formatTimeOnly(isoTimestamp) {
    if (!isoTimestamp) return "";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("en-IN", {
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function getStatusClass(status) {
    return String(status || "Assigned")
        .toLowerCase()
        .replace(/\s+/g, "-");
}

function AvatarThumb({ photo, folder, name, fallback = "S", className = "staffcomplaints-avatar" }) {
    const [failed, setFailed] = useState(false);
    const src = !failed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className={className}>
            {src ? (
                <img
                    src={src}
                    alt={name || "Avatar"}
                    onError={() => setFailed(true)}
                />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function Complaints() {
    const navigate = useNavigate();

    const [staff, setStaff] = useState(() => {
        try {
            const saved = sessionStorage.getItem("staff") || localStorage.getItem("staff");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    const [complaints, setComplaints] = useState([]);
    const [historyComplaints, setHistoryComplaints] = useState([]);
    const [summary, setSummary] = useState({
        total: 0,
        awaiting_action: 0,
        in_progress: 0,
        resolution_pending: 0,
        awaiting_otp: 0,
        closed: 0,
        overdue: 0
    });
    const [ratingOverview, setRatingOverview] = useState({
        average_rating: null,
        total_rated: 0,
        five_star: 0,
        four_star: 0,
        three_star: 0,
        two_star: 0,
        one_star: 0
    });

    const [activeTab, setActiveTab] = useState("all");
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [errorStatus, setErrorStatus] = useState(0);
    const [lastUpdated, setLastUpdated] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [staffPhotoFailed, setStaffPhotoFailed] = useState(false);

    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [assignedDateFilter, setAssignedDateFilter] = useState("");
    const [overdueFilter, setOverdueFilter] = useState("All");
    const [otpFilter, setOtpFilter] = useState("All");
    const [currentPage, setCurrentPage] = useState(1);

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);

    const getToken = () => {
        const staffId = sessionStorage.getItem("currentStaffId");
        return (
            (staffId && sessionStorage.getItem(`staffToken_${staffId}`)) ||
            sessionStorage.getItem("staffToken") ||
            localStorage.getItem("staffToken") ||
            ""
        );
    };

    const logout = useCallback(() => {
        const staffId = sessionStorage.getItem("currentStaffId");
        if (staffId) {
            sessionStorage.removeItem(`staffToken_${staffId}`);
            sessionStorage.removeItem(`staff_${staffId}`);
            sessionStorage.removeItem(`staffPhoto_${staffId}`);
        }
        ["currentStaffId", "staffToken", "token", "staff", "staffPhoto"].forEach((k) => {
            sessionStorage.removeItem(k);
            localStorage.removeItem(k);
        });
        setMobileMenuOpen(false);
        navigate("/staff/login", { replace: true });
    }, [navigate]);

    const parseJsonSafe = useCallback(async (response) => {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
            throw new Error(`Unexpected server response (HTTP ${response.status}).`);
        }
        return response.json();
    }, []);

    const fetchStaffComplaintsData = useCallback(async ({ background = false } = {}) => {
        const token = getToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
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

            const [allRes, histRes] = await Promise.all([
                fetch(`${API_URL}/api/staff/complaints`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/staff/complaints/history`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                })
            ]);

            if (allRes.status === 401 || histRes.status === 401) {
                logout();
                return;
            }

            const allData = await parseJsonSafe(allRes);
            if (!allRes.ok || !allData.success) {
                setErrorStatus(allRes.status);
                throw new Error(allData.message || `Failed to load complaints (HTTP ${allRes.status}).`);
            }

            const histData = histRes.ok ? await parseJsonSafe(histRes) : { complaints: [] };

            if (allData.staff) {
                setStaff(allData.staff);
                setStaffPhotoFailed(false);
            }

            setComplaints(Array.isArray(allData.complaints) ? allData.complaints : []);
            setHistoryComplaints(Array.isArray(histData.complaints) ? histData.complaints : []);
            if (allData.summary) setSummary(allData.summary);
            if (allData.rating_overview) setRatingOverview(allData.rating_overview);

            setError("");
            setErrorStatus(0);
            setLastUpdated(new Date().toISOString());
            hasLoadedOnceRef.current = true;
        } catch (err) {
            if (err.name === "AbortError") return;
            setError(err.message || "Unable to load assigned complaints.");
        } finally {
            inFlightRef.current = false;
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [logout, navigate, parseJsonSafe]);

    useEffect(() => {
        const initTimer = setTimeout(() => {
            fetchStaffComplaintsData({ background: false });
        }, 0);

        const intervalId = setInterval(() => {
            if (document.visibilityState === "visible") {
                fetchStaffComplaintsData({ background: true });
            }
        }, POLL_INTERVAL_MS);

        const handleFocusOrVisibility = () => {
            if (document.visibilityState === "visible") {
                fetchStaffComplaintsData({ background: true });
            }
        };

        document.addEventListener("visibilitychange", handleFocusOrVisibility);
        window.addEventListener("focus", handleFocusOrVisibility);

        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
            document.removeEventListener("visibilitychange", handleFocusOrVisibility);
            window.removeEventListener("focus", handleFocusOrVisibility);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchStaffComplaintsData]);

    const sourceList = activeTab === "history" ? historyComplaints : complaints;

    const categoryChoices = useMemo(() => {
        const set = new Set(CATEGORY_OPTIONS);
        complaints.forEach((c) => {
            if (c.category) set.add(c.category);
        });
        return Array.from(set);
    }, [complaints]);

    const filteredComplaints = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();

        return sourceList.filter((item) => {
            if (activeTab === "all" && statusFilter !== "All" && item.status !== statusFilter) {
                return false;
            }
            if (categoryFilter !== "All" && item.category !== categoryFilter) {
                return false;
            }
            if (assignedDateFilter) {
                const dateKey = formatDateInputKeyIST(item.assigned_at || item.created_at);
                if (dateKey !== assignedDateFilter) return false;
            }
            if (overdueFilter === "overdue" && !item.is_overdue) {
                return false;
            }
            if (overdueFilter === "on_time" && item.is_overdue) {
                return false;
            }
            if (otpFilter !== "All") {
                const verifiedVal = String(item.otp_verified || "No");
                if (otpFilter === "verified" && verifiedVal !== "Yes") return false;
                if (otpFilter === "pending" && verifiedVal !== "No") return false;
            }
            if (query) {
                const haystack = [
                    item.complaint_code,
                    item.student_name,
                    item.student_id,
                    item.student_room,
                    item.student_block,
                    item.subject
                ]
                    .map((v) => String(v || "").toLowerCase())
                    .join(" ");
                if (!haystack.includes(query)) return false;
            }
            return true;
        });
    }, [
        activeTab,
        assignedDateFilter,
        categoryFilter,
        otpFilter,
        overdueFilter,
        searchTerm,
        sourceList,
        statusFilter
    ]);

    const totalPages = Math.max(1, Math.ceil(filteredComplaints.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);

    const paginatedComplaints = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredComplaints.slice(start, start + PAGE_SIZE);
    }, [filteredComplaints, safePage]);

    const resetFilters = () => {
        setSearchTerm("");
        setStatusFilter("All");
        setCategoryFilter("All");
        setAssignedDateFilter("");
        setOverdueFilter("All");
        setOtpFilter("All");
        setCurrentPage(1);
    };

    const staffPhotoUrl = !staffPhotoFailed && staff?.photo ? resolveUploadUrl(staff.photo, "staff") : "";

    const starDistribution = [
        { label: "5 Stars", count: ratingOverview.five_star },
        { label: "4 Stars", count: ratingOverview.four_star },
        { label: "3 Stars", count: ratingOverview.three_star },
        { label: "2 Stars", count: ratingOverview.two_star },
        { label: "1 Star", count: ratingOverview.one_star }
    ];

    return (
        <div className="staffcomplaints-page">
            <aside className={`staffcomplaints-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="staffcomplaints-brand">
                    <div className="staffcomplaints-brand-icon">🏠</div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Staff Panel</span>
                    </div>
                </div>

                <nav className="staffcomplaints-nav">
                    <button
                        type="button"
                        className="staffcomplaints-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/dashboard");
                        }}
                    >
                        <span>📊</span>Dashboard
                    </button>
                    <button
                        type="button"
                        className="staffcomplaints-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/profile");
                        }}
                    >
                        <span>👤</span>My Profile
                    </button>
                    <button
                        type="button"
                        className="staffcomplaints-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/attendance");
                        }}
                    >
                        <span>📅</span>Attendance
                    </button>
                    <button
                        type="button"
                        className="staffcomplaints-nav-item active"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/complaints");
                        }}
                    >
                        <span>📝</span>Complaints
                    </button>
                    <button
                        type="button"
                        className="staffcomplaints-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/announcements");
                        }}
                    >
                        <span>📢</span>Announcements
                    </button>
                    <button
                        type="button"
                        className="staffcomplaints-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/change-password");
                        }}
                    >
                        <span>🔐</span>Change Password
                    </button>
                </nav>

                <button type="button" className="staffcomplaints-logout" onClick={logout}>
                    <span>🚪</span>Logout
                </button>
            </aside>

            {mobileMenuOpen && (
                <div
                    className="staffcomplaints-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                />
            )}

            <main className="staffcomplaints-main">
                <header className="staffcomplaints-mobile-header">
                    <button
                        type="button"
                        className="staffcomplaints-hamburger"
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open menu"
                    >
                        ☰
                    </button>
                    <div className="staffcomplaints-mobile-brand">
                        <strong>Hostel</strong>
                        <span>Staff Panel</span>
                    </div>
                    <button
                        type="button"
                        className="staffcomplaints-header-avatar-btn"
                        onClick={() => navigate("/staff/profile")}
                        aria-label="Staff Profile"
                    >
                        {staffPhotoUrl ? (
                            <img
                                src={staffPhotoUrl}
                                alt={staff?.name || "Staff"}
                                onError={() => setStaffPhotoFailed(true)}
                            />
                        ) : (
                            <span>{getInitials(staff?.name, "ST")}</span>
                        )}
                    </button>
                </header>

                <header className="staffcomplaints-header">
                    <div className="staffcomplaints-header-title">
                        <span className="staffcomplaints-eyebrow">HOSTEL STAFF PORTAL</span>
                        <h1>My Assigned Complaints</h1>
                        <p>
                            Manage assigned complaints, update resolution progress and verify completed
                            work.
                        </p>
                    </div>

                    <div className="staffcomplaints-header-actions">
                        <div className="staffcomplaints-staff-chip">
                            <div className="staffcomplaints-header-avatar-btn">
                                {staffPhotoUrl ? (
                                    <img
                                        src={staffPhotoUrl}
                                        alt={staff?.name || "Staff"}
                                        onError={() => setStaffPhotoFailed(true)}
                                    />
                                ) : (
                                    <span>{getInitials(staff?.name, "ST")}</span>
                                )}
                            </div>
                            <div className="staffcomplaints-staff-meta">
                                <strong>{staff?.name || "Staff Member"}</strong>
                                <span>{staff?.role || "Maintenance Staff"}</span>
                            </div>
                        </div>

                        {lastUpdated && (
                            <span className="staffcomplaints-last-updated">
                                Updated {formatTimeOnly(lastUpdated)}
                            </span>
                        )}

                        <button
                            type="button"
                            className="staffcomplaints-refresh-btn"
                            onClick={() => fetchStaffComplaintsData({ background: true })}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? "Refreshing..." : "Refresh"}
                        </button>
                    </div>
                </header>

                <div className="staffcomplaints-body">
                    {error && (
                        <div className="staffcomplaints-error-banner" role="alert">
                            <div>
                                <strong>
                                    {errorStatus === 403
                                        ? "Access Restricted"
                                        : "Unable to Load Complaints"}
                                </strong>
                                <p>{error}</p>
                            </div>
                            {errorStatus !== 403 && (
                                <button
                                    type="button"
                                    className="staffcomplaints-retry-btn"
                                    onClick={() => fetchStaffComplaintsData({ background: false })}
                                >
                                    Try Again
                                </button>
                            )}
                        </div>
                    )}

                    <section className="staffcomplaints-summary-grid">
                        <article className="staffcomplaints-stat-card tone-total">
                            <span>Total Assigned Complaints</span>
                            <strong>{summary.total}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-assigned">
                            <span>Awaiting Action</span>
                            <strong>{summary.awaiting_action}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-progress">
                            <span>In Progress</span>
                            <strong>{summary.in_progress}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-pending">
                            <span>Resolution Pending</span>
                            <strong>{summary.resolution_pending}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-otp">
                            <span>Awaiting OTP Verification</span>
                            <strong>{summary.awaiting_otp}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-closed">
                            <span>Closed Complaints</span>
                            <strong>{summary.closed}</strong>
                        </article>
                        <article className="staffcomplaints-stat-card tone-overdue">
                            <span>Overdue Complaints</span>
                            <strong>{summary.overdue}</strong>
                        </article>
                    </section>

                    <section className="staffcomplaints-rating-overview">
                        <div className="staffcomplaints-rating-avg-box">
                            <span className="staffcomplaints-rating-eyebrow">
                                STAFF SERVICE RATING OVERVIEW
                            </span>
                            {ratingOverview.total_rated > 0 ? (
                                <div className="staffcomplaints-rating-score-row">
                                    <strong>{ratingOverview.average_rating}</strong>
                                    <span>/ 5.0</span>
                                </div>
                            ) : (
                                <div className="staffcomplaints-rating-empty-title">
                                    No Ratings Yet
                                </div>
                            )}
                            <p>
                                Based on {ratingOverview.total_rated} rated OTP-verified complaint
                                {ratingOverview.total_rated === 1 ? "" : "s"} (unrated excluded)
                            </p>
                        </div>

                        <div className="staffcomplaints-rating-bars">
                            {starDistribution.map((row) => {
                                const pct =
                                    ratingOverview.total_rated > 0
                                        ? Math.round((row.count / ratingOverview.total_rated) * 100)
                                        : 0;
                                return (
                                    <div className="staffcomplaints-rating-bar-row" key={row.label}>
                                        <span className="staffcomplaints-star-label">{row.label}</span>
                                        <div className="staffcomplaints-bar-track">
                                            <div
                                                className="staffcomplaints-bar-fill"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                        <strong className="staffcomplaints-star-count">{row.count}</strong>
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <div className="staffcomplaints-tabs-row">
                        <div className="staffcomplaints-tabs">
                            <button
                                type="button"
                                className={`staffcomplaints-tab-btn ${activeTab === "all" ? "active" : ""}`}
                                onClick={() => {
                                    setActiveTab("all");
                                    setCurrentPage(1);
                                }}
                            >
                                Assigned Complaints ({complaints.length})
                            </button>
                            <button
                                type="button"
                                className={`staffcomplaints-tab-btn ${
                                    activeTab === "history" ? "active" : ""
                                }`}
                                onClick={() => {
                                    setActiveTab("history");
                                    setCurrentPage(1);
                                }}
                            >
                                Complaint History ({historyComplaints.length})
                            </button>
                        </div>
                        <span className="staffcomplaints-result-count">
                            Showing {filteredComplaints.length} complaint
                            {filteredComplaints.length === 1 ? "" : "s"}
                        </span>
                    </div>

                    <section className="staffcomplaints-filters-card">
                        <div className="staffcomplaints-filters-grid">
                            <input
                                type="search"
                                className="staffcomplaints-filter-input search-wide"
                                placeholder="Search code, student name, student ID, room or subject..."
                                value={searchTerm}
                                onChange={(e) => {
                                    setSearchTerm(e.target.value);
                                    setCurrentPage(1);
                                }}
                            />

                            {activeTab === "all" && (
                                <select
                                    className="staffcomplaints-filter-input"
                                    value={statusFilter}
                                    onChange={(e) => {
                                        setStatusFilter(e.target.value);
                                        setCurrentPage(1);
                                    }}
                                    aria-label="Filter by status"
                                >
                                    <option value="All">All Statuses</option>
                                    {STATUS_OPTIONS.map((st) => (
                                        <option key={st} value={st}>
                                            {st}
                                        </option>
                                    ))}
                                </select>
                            )}

                            <select
                                className="staffcomplaints-filter-input"
                                value={categoryFilter}
                                onChange={(e) => {
                                    setCategoryFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                aria-label="Filter by category"
                            >
                                <option value="All">All Categories</option>
                                {categoryChoices.map((cat) => (
                                    <option key={cat} value={cat}>
                                        {cat}
                                    </option>
                                ))}
                            </select>

                            <input
                                type="date"
                                className="staffcomplaints-filter-input"
                                value={assignedDateFilter}
                                onChange={(e) => {
                                    setAssignedDateFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                aria-label="Filter by assigned date"
                                title="Filter by assigned date"
                            />

                            <select
                                className="staffcomplaints-filter-input"
                                value={overdueFilter}
                                onChange={(e) => {
                                    setOverdueFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                aria-label="Filter by deadline state"
                            >
                                <option value="All">All Deadlines</option>
                                <option value="overdue">Overdue Only</option>
                                <option value="on_time">On Schedule</option>
                            </select>

                            <select
                                className="staffcomplaints-filter-input"
                                value={otpFilter}
                                onChange={(e) => {
                                    setOtpFilter(e.target.value);
                                    setCurrentPage(1);
                                }}
                                aria-label="Filter by OTP verification"
                            >
                                <option value="All">All OTP States</option>
                                <option value="verified">OTP Verified (Yes)</option>
                                <option value="pending">OTP Pending (No)</option>
                            </select>

                            <button
                                type="button"
                                className="staffcomplaints-reset-btn"
                                onClick={resetFilters}
                            >
                                Reset Filters
                            </button>
                        </div>
                    </section>

                    {loading ? (
                        <div className="staffcomplaints-state-card">
                            <div className="staffcomplaints-spinner" />
                            <p>Loading assigned complaints...</p>
                        </div>
                    ) : paginatedComplaints.length === 0 ? (
                        <div className="staffcomplaints-state-card">
                            <h3>
                                {sourceList.length === 0
                                    ? activeTab === "history"
                                        ? "No Closed Complaint History"
                                        : "No Complaints Assigned Yet"
                                    : "No Matching Complaints"}
                            </h3>
                            <p>
                                {sourceList.length === 0
                                    ? activeTab === "history"
                                        ? "Verified and closed complaints assigned to you will appear here."
                                        : "New complaints matching your role will appear here automatically."
                                    : "Try adjusting or resetting your search filters."}
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="staffcomplaints-table-wrap">
                                <table className="staffcomplaints-table">
                                    <thead>
                                        {activeTab === "history" ? (
                                            <tr>
                                                <th>Complaint</th>
                                                <th>Student</th>
                                                <th>Room</th>
                                                <th>Subject & Category</th>
                                                <th>Timeline Dates (IST)</th>
                                                <th>Closed & Rating</th>
                                                <th>Action</th>
                                            </tr>
                                        ) : (
                                            <tr>
                                                <th>Complaint</th>
                                                <th>Student</th>
                                                <th>Room</th>
                                                <th>Category & Subject</th>
                                                <th>Assigned / Expected (IST)</th>
                                                <th>Status & OTP</th>
                                                <th>Action</th>
                                            </tr>
                                        )}
                                    </thead>
                                    <tbody>
                                        {paginatedComplaints.map((c) => (
                                            <tr key={c.id}>
                                                <td>
                                                    <strong className="staffcomplaints-code">
                                                        {c.complaint_code}
                                                    </strong>
                                                    {c.is_overdue && (
                                                        <span className="staffcomplaints-overdue-pill">
                                                            Overdue
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    <div className="staffcomplaints-person-cell">
                                                        <AvatarThumb
                                                            photo={c.student_photo}
                                                            folder="students"
                                                            name={c.student_name}
                                                            fallback="S"
                                                        />
                                                        <div>
                                                            <strong>{c.student_name || "Student"}</strong>
                                                            <span>ID: #{c.student_id}</span>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>
                                                    <strong>{c.student_room || "—"}</strong>
                                                    {c.student_block && (
                                                        <span className="staffcomplaints-subtext">
                                                            Block {c.student_block}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="staffcomplaints-subject-cell">
                                                    <span className="staffcomplaints-cat-badge">
                                                        {c.category}
                                                    </span>
                                                    <strong className="staffcomplaints-subject-text">
                                                        {c.subject}
                                                    </strong>
                                                    {activeTab === "history" && c.rating_feedback && (
                                                        <span className="staffcomplaints-feedback-snippet">
                                                            “{c.rating_feedback}”
                                                        </span>
                                                    )}
                                                </td>
                                                <td>
                                                    {activeTab === "history" ? (
                                                        <div className="staffcomplaints-dates-stack">
                                                            <span>
                                                                <b>Assigned:</b>{" "}
                                                                {formatDateTimeIST(
                                                                    c.assigned_at || c.created_at,
                                                                    "—"
                                                                )}
                                                            </span>
                                                            <span>
                                                                <b>Expected:</b>{" "}
                                                                {formatDateTimeIST(
                                                                    c.expected_resolution_at,
                                                                    "Not Set"
                                                                )}
                                                            </span>
                                                            <span>
                                                                <b>Resolved:</b>{" "}
                                                                {formatDateTimeIST(
                                                                    c.resolution_marked_at,
                                                                    "—"
                                                                )}
                                                            </span>
                                                            <span>
                                                                <b>OTP Verified:</b>{" "}
                                                                {formatDateTimeIST(c.otp_verified_at, "—")}
                                                            </span>
                                                        </div>
                                                    ) : (
                                                        <div className="staffcomplaints-dates-stack">
                                                            <span>
                                                                <b>Assigned:</b>{" "}
                                                                {formatDateTimeIST(
                                                                    c.assigned_at || c.created_at,
                                                                    "—"
                                                                )}
                                                            </span>
                                                            <span>
                                                                <b>Expected:</b>{" "}
                                                                {formatDateTimeIST(
                                                                    c.expected_resolution_at,
                                                                    "Not Set"
                                                                )}
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    {activeTab === "history" ? (
                                                        <div className="staffcomplaints-dates-stack">
                                                            <span>
                                                                <b>Closed:</b>{" "}
                                                                {formatDateTimeIST(c.closed_at, "—")}
                                                            </span>
                                                            <strong className="staffcomplaints-rating-pill">
                                                                {c.rating !== null && c.rating !== undefined
                                                                    ? `★ ${c.rating} / 5`
                                                                    : "No Rating Yet"}
                                                            </strong>
                                                        </div>
                                                    ) : (
                                                        <div className="staffcomplaints-status-stack">
                                                            <span
                                                                className={`staffcomplaints-status-badge status-${getStatusClass(
                                                                    c.status
                                                                )}`}
                                                            >
                                                                {c.status}
                                                            </span>
                                                            <span className="staffcomplaints-otp-flag">
                                                                OTP Verified: <b>{c.otp_verified || "No"}</b>
                                                            </span>
                                                        </div>
                                                    )}
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="staffcomplaints-view-btn"
                                                        onClick={() => navigate(`/staff/complaints/${c.id}`)}
                                                    >
                                                        View Details
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            <div className="staffcomplaints-cards-mobile">
                                {paginatedComplaints.map((c) => (
                                    <article className="staffcomplaints-mobile-card" key={c.id}>
                                        <div className="staffcomplaints-card-top">
                                            <div className="staffcomplaints-card-badges">
                                                <strong className="staffcomplaints-code">
                                                    {c.complaint_code}
                                                </strong>
                                                <span className="staffcomplaints-cat-badge">
                                                    {c.category}
                                                </span>
                                                {c.is_overdue && (
                                                    <span className="staffcomplaints-overdue-pill">
                                                        Overdue
                                                    </span>
                                                )}
                                            </div>
                                            <span
                                                className={`staffcomplaints-status-badge status-${getStatusClass(
                                                    c.status
                                                )}`}
                                            >
                                                {c.status}
                                            </span>
                                        </div>

                                        <h3>{c.subject}</h3>

                                        <div className="staffcomplaints-person-cell">
                                            <AvatarThumb
                                                photo={c.student_photo}
                                                folder="students"
                                                name={c.student_name}
                                                fallback="S"
                                            />
                                            <div>
                                                <strong>{c.student_name || "Student"}</strong>
                                                <span>
                                                    ID: #{c.student_id} • Room {c.student_room || "—"}
                                                    {c.student_block ? ` (Block ${c.student_block})` : ""}
                                                </span>
                                            </div>
                                        </div>

                                        <div className="staffcomplaints-card-meta-grid">
                                            <div>
                                                <span>Assigned</span>
                                                <strong>
                                                    {formatDateTimeIST(c.assigned_at || c.created_at, "—")}
                                                </strong>
                                            </div>
                                            <div>
                                                <span>Expected Resolution</span>
                                                <strong>
                                                    {formatDateTimeIST(c.expected_resolution_at, "Not Set")}
                                                </strong>
                                            </div>
                                            <div>
                                                <span>OTP Verified</span>
                                                <strong>{c.otp_verified || "No"}</strong>
                                            </div>
                                            {activeTab === "history" && (
                                                <div>
                                                    <span>Student Rating</span>
                                                    <strong>
                                                        {c.rating !== null && c.rating !== undefined
                                                            ? `★ ${c.rating} / 5`
                                                            : "No Rating Yet"}
                                                    </strong>
                                                </div>
                                            )}
                                        </div>

                                        <button
                                            type="button"
                                            className="staffcomplaints-view-btn full"
                                            onClick={() => navigate(`/staff/complaints/${c.id}`)}
                                        >
                                            View Details
                                        </button>
                                    </article>
                                ))}
                            </div>

                            {totalPages > 1 && (
                                <div className="staffcomplaints-pagination">
                                    <button
                                        type="button"
                                        disabled={safePage <= 1}
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    >
                                        Previous
                                    </button>
                                    <span>
                                        Page {safePage} of {totalPages}
                                    </span>
                                    <button
                                        type="button"
                                        disabled={safePage >= totalPages}
                                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                                    >
                                        Next
                                    </button>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}

export default Complaints;
