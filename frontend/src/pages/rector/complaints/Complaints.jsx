import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./Complaints.css";

const API_URL = API_ORIGIN;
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

const RECTOR_MENU_ITEMS = [
    { label: "Dashboard", icon: "📊", path: "/rector/dashboard" },
    { label: "Manage Rooms", icon: "🏠", path: "/rector/rooms" },
    { label: "Gate Pass", icon: "🚪", path: "/rector/gatepass" },
    { label: "Parent / Visitor", icon: "👥", path: "/rector/parent-visitor" },
    { label: "Hostel Cancellation", icon: "📤", path: "/rector/hostel-cancellation" },
    { label: "Leave Requests", icon: "📋", path: "/rector/leave" },
    { label: "Complaints", icon: "📩", path: "/rector/complaints" },
    { label: "Cricket Box", icon: "🏏", path: "/rector/cricket-box" },
    { label: "Attendance", icon: "✅", path: "/rector/attendance" },
    { label: "Profile", icon: "👤", path: "/rector/profile" }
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

function getInitials(name, fallback = "U") {
    if (!name) return fallback;
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDate(date) {
    if (!date) return "—";
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return String(date);
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function formatDateTime(date, emptyLabel = "—") {
    if (!date) return emptyLabel;
    const parsed = new Date(date);
    if (Number.isNaN(parsed.getTime())) return String(date);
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

function isImageAttachment(path) {
    if (!path) return false;
    return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(String(path));
}

function PersonAvatar({ photo, folder, name, fallback = "U", className = "" }) {
    const [imgFailed, setImgFailed] = useState(false);
    const src = !imgFailed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className={`rector-complaints-avatar ${className}`}>
            {src ? (
                <img
                    src={src}
                    alt={name || "Profile"}
                    onError={() => setImgFailed(true)}
                />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function buildProgressTimeline(complaint) {
    if (!complaint) return [];

    const status = complaint.status;
    const isAtLeast = (targets) => targets.includes(status);

    return [
        {
            key: "submitted",
            label: "Complaint Submitted",
            completed: Boolean(complaint.created_at),
            timestamp: complaint.created_at,
            note: complaint.complaint_code ? `Code ${complaint.complaint_code}` : null
        },
        {
            key: "assigned",
            label: "Staff Assigned",
            completed: Boolean(complaint.assigned_staff_id || complaint.assigned_at),
            timestamp: complaint.assigned_at,
            note: complaint.assigned_staff_name
                ? `${complaint.assigned_staff_name}${complaint.assigned_staff_role ? ` (${complaint.assigned_staff_role})` : ""}`
                : "Not Assigned"
        },
        {
            key: "progress",
            label: "Work In Progress",
            completed: isAtLeast(["In Progress", "Resolution Pending", "OTP Verification", "Closed"]),
            timestamp: null,
            note: status === "In Progress" ? "Currently active" : null
        },
        {
            key: "resolution_marked",
            label: "Resolution Marked",
            completed: Boolean(complaint.resolution_marked_at) || isAtLeast(["Resolution Pending", "OTP Verification", "Closed"]),
            timestamp: complaint.resolution_marked_at,
            note: complaint.resolution_note ? "Resolution note recorded" : null
        },
        {
            key: "otp_verified",
            label: "OTP Verified",
            completed: String(complaint.otp_verified || "").toLowerCase() === "yes",
            timestamp: complaint.otp_verified_at,
            note:
                String(complaint.otp_verified || "").toLowerCase() === "yes"
                    ? `Verified (${complaint.otp_recipient_type || "Recipient"})`
                    : status === "OTP Verification"
                        ? "Awaiting student OTP"
                        : null
        },
        {
            key: "closed",
            label: "Complaint Closed",
            completed: Boolean(complaint.is_closed_verified),
            timestamp: complaint.closed_at,
            note: complaint.is_closed_verified ? "Closed after OTP verification" : null
        },
        {
            key: "rated",
            label: "Student Rating Submitted",
            completed: complaint.rating !== null && complaint.rating !== undefined,
            timestamp: complaint.rated_at,
            note:
                complaint.rating !== null && complaint.rating !== undefined
                    ? `${complaint.rating}/5 Stars`
                    : "Rating Pending"
        }
    ];
}

function Complaints() {
    const navigate = useNavigate();

    const [rector] = useState(() => {
        try {
            const saved = localStorage.getItem("rector");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [rectorPhotoError, setRectorPhotoError] = useState(false);

    const [complaints, setComplaints] = useState([]);
    const [historyComplaints, setHistoryComplaints] = useState([]);
    const [summary, setSummary] = useState(null);
    const [viewMode, setViewMode] = useState("all");

    const [initialLoading, setInitialLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [lastUpdated, setLastUpdated] = useState("");

    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [staffFilter, setStaffFilter] = useState("All");
    const [blockFilter, setBlockFilter] = useState("All");
    const [overdueFilter, setOverdueFilter] = useState("All");
    const [otpFilter, setOtpFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [currentPage, setCurrentPage] = useState(1);

    const [selectedComplaint, setSelectedComplaint] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);
    const selectedIdRef = useRef(null);
    const closeModalBtnRef = useRef(null);
    const lastTriggerBtnRef = useRef(null);

    const getToken = () => localStorage.getItem("rectorToken") || localStorage.getItem("token");

    const handleLogout = useCallback(() => {
        setMobileMenuOpen(false);
        localStorage.removeItem("rectorToken");
        localStorage.removeItem("token");
        localStorage.removeItem("rector");
        navigate("/rector/login", { replace: true });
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
            navigate("/rector/login", { replace: true });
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

            const detailId = selectedIdRef.current;
            const requests = [
                fetch(`${API_URL}/api/rector/complaints`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/rector/complaints/history`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                })
            ];

            if (detailId) {
                requests.push(
                    fetch(`${API_URL}/api/rector/complaints/${detailId}`, {
                        method: "GET",
                        headers: { Authorization: `Bearer ${token}` },
                        signal: controller.signal
                    })
                );
            }

            const [allRes, histRes, detailRes] = await Promise.all(requests);

            if (allRes.status === 401 || histRes.status === 401 || detailRes?.status === 401) {
                handleLogout();
                return;
            }

            const allData = await parseJsonSafe(allRes);
            const histData = await parseJsonSafe(histRes);

            if (allRes.status === 403 || histRes.status === 403) {
                throw new Error(allData.message || histData.message || "Unauthorized complaint access.");
            }
            if (!allRes.ok || !allData.success) {
                throw new Error(allData.message || "Failed to load complaints.");
            }
            if (!histRes.ok || !histData.success) {
                throw new Error(histData.message || "Failed to load complaint history.");
            }

            setComplaints(Array.isArray(allData.complaints) ? allData.complaints : []);
            setSummary(allData.summary || null);
            setHistoryComplaints(Array.isArray(histData.complaints) ? histData.complaints : []);
            setLastUpdated(new Date().toISOString());
            setError("");
            hasLoadedOnceRef.current = true;

            if (detailRes && detailId) {
                try {
                    const detailData = await parseJsonSafe(detailRes);
                    if (detailRes.ok && detailData.success && detailData.complaint) {
                        setSelectedComplaint(detailData.complaint);
                        setDetailError("");
                    }
                } catch (detailErr) {
                    if (detailErr.name !== "AbortError") {
                        setDetailError(detailErr.message || "Unable to refresh complaint details.");
                    }
                }
            }
        } catch (err) {
            if (err.name === "AbortError") return;
            console.error("Fetch Rector Complaints Error:", err);
            setError(err.message || "Unable to load complaints.");
        } finally {
            inFlightRef.current = false;
            setInitialLoading(false);
            setIsRefreshing(false);
        }
    }, [handleLogout, navigate, parseJsonSafe]);

    // Initial load + 15s polling (paused when hidden, refreshed on focus/visibility)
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

    // Lock body scroll and listen for Escape when mobile sidebar drawer is open
    useEffect(() => {
        if (!mobileMenuOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const onKey = (e) => {
            if (e.key === "Escape") setMobileMenuOpen(false);
        };
        document.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener("keydown", onKey);
        };
    }, [mobileMenuOpen]);

    const openDetailsModal = async (complaint, triggerEl = null) => {
        lastTriggerBtnRef.current = triggerEl || document.activeElement;
        selectedIdRef.current = complaint.id;
        setSelectedComplaint(complaint);
        setDetailError("");
        setDetailLoading(true);

        const token = getToken();
        if (!token) {
            navigate("/rector/login", { replace: true });
            return;
        }

        try {
            const response = await fetch(`${API_URL}/api/rector/complaints/${complaint.id}`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` }
            });
            if (response.status === 401) {
                handleLogout();
                return;
            }
            const data = await parseJsonSafe(response);
            if (!response.ok || !data.success || !data.complaint) {
                throw new Error(data.message || "Unable to fetch complaint details.");
            }
            if (selectedIdRef.current === complaint.id) {
                setSelectedComplaint(data.complaint);
            }
        } catch (err) {
            setDetailError(err.message || "Failed to load latest complaint details.");
        } finally {
            setDetailLoading(false);
        }
    };

    const closeDetailsModal = useCallback(() => {
        selectedIdRef.current = null;
        setSelectedComplaint(null);
        setDetailError("");
        setDetailLoading(false);
        if (lastTriggerBtnRef.current && typeof lastTriggerBtnRef.current.focus === "function") {
            lastTriggerBtnRef.current.focus();
        }
    }, []);

    useEffect(() => {
        if (!selectedComplaint) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        closeModalBtnRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === "Escape") closeDetailsModal();
        };
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [closeDetailsModal, selectedComplaint]);

    const activeDataset = viewMode === "history" ? historyComplaints : complaints;

    const categoryOptions = useMemo(() => {
        return Array.from(new Set(complaints.map((c) => c.category).filter(Boolean))).sort();
    }, [complaints]);

    const staffOptions = useMemo(() => {
        return Array.from(new Set(complaints.map((c) => c.assigned_staff_name).filter(Boolean))).sort();
    }, [complaints]);

    const blockOptions = useMemo(() => {
        return Array.from(new Set(complaints.map((c) => c.block).filter(Boolean))).sort();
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
        const q = searchTerm.trim().toLowerCase();
        const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
        const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;

        return activeDataset.filter((c) => {
            if (q) {
                const haystack = [
                    c.complaint_code,
                    c.id,
                    c.student_name,
                    c.student_id,
                    c.backup_student_name,
                    c.room_no,
                    c.block,
                    c.subject,
                    c.category,
                    c.assigned_staff_name
                ]
                    .map((v) => String(v || "").toLowerCase())
                    .join(" ");
                if (!haystack.includes(q)) return false;
            }

            if (viewMode === "all" && statusFilter !== "All" && c.status !== statusFilter) {
                return false;
            }
            if (categoryFilter !== "All" && c.category !== categoryFilter) {
                return false;
            }
            if (staffFilter === "__unassigned__") {
                if (c.assigned_staff_id || c.assigned_staff_name) return false;
            } else if (staffFilter !== "All" && c.assigned_staff_name !== staffFilter) {
                return false;
            }
            if (blockFilter !== "All" && String(c.block || "") !== blockFilter) {
                return false;
            }
            if (overdueFilter === "overdue" && !c.is_overdue) return false;
            if (overdueFilter === "not_overdue" && c.is_overdue) return false;
            if (otpFilter !== "All" && String(c.otp_verified || "No") !== otpFilter) return false;

            if (fromMs !== null || toMs !== null) {
                const createdMs = c.created_at ? new Date(c.created_at).getTime() : NaN;
                if (Number.isNaN(createdMs)) return false;
                if (fromMs !== null && createdMs < fromMs) return false;
                if (toMs !== null && createdMs > toMs) return false;
            }

            return true;
        });
    }, [
        activeDataset,
        blockFilter,
        categoryFilter,
        dateFrom,
        dateTo,
        otpFilter,
        overdueFilter,
        searchTerm,
        staffFilter,
        statusFilter,
        viewMode
    ]);

    const totalPages = Math.max(1, Math.ceil(filteredComplaints.length / PAGE_SIZE));
    const safePage = Math.min(currentPage, totalPages);
    const paginatedComplaints = useMemo(() => {
        const start = (safePage - 1) * PAGE_SIZE;
        return filteredComplaints.slice(start, start + PAGE_SIZE);
    }, [filteredComplaints, safePage]);

    const handleResetFilters = () => {
        setSearchTerm("");
        setStatusFilter("All");
        setCategoryFilter("All");
        setStaffFilter("All");
        setBlockFilter("All");
        setOverdueFilter("All");
        setOtpFilter("All");
        setDateFrom("");
        setDateTo("");
        setCurrentPage(1);
    };

    const hasActiveFilters =
        Boolean(searchTerm.trim()) ||
        statusFilter !== "All" ||
        categoryFilter !== "All" ||
        staffFilter !== "All" ||
        blockFilter !== "All" ||
        overdueFilter !== "All" ||
        otpFilter !== "All" ||
        Boolean(dateFrom) ||
        Boolean(dateTo);

    const summaryCards = [
        { key: "total", label: "TOTAL COMPLAINTS", icon: "📝", tone: "total", value: summary ? summary.total : "—" },
        { key: "submitted", label: "AWAITING ASSIGNMENT", icon: "📥", tone: "submitted", value: summary ? summary.submitted : "—" },
        { key: "assigned", label: "ASSIGNED", icon: "👷", tone: "assigned", value: summary ? summary.assigned : "—" },
        { key: "in_progress", label: "IN PROGRESS", icon: "🔧", tone: "progress", value: summary ? summary.in_progress : "—" },
        { key: "awaiting_otp", label: "AWAITING OTP VERIFICATION", icon: "🔐", tone: "otp", value: summary ? summary.awaiting_otp : "—" },
        { key: "closed", label: "CLOSED COMPLAINTS", icon: "✅", tone: "resolved", value: summary ? summary.closed : "—" },
        { key: "overdue", label: "OVERDUE COMPLAINTS", icon: "⏰", tone: "overdue", value: summary ? summary.overdue : "—" }
    ];

    const timelineStages = useMemo(
        () => buildProgressTimeline(selectedComplaint),
        [selectedComplaint]
    );

    const rectorPhoto = !rectorPhotoError && rector?.photo ? resolveUploadUrl(rector.photo, "rectors") : "";

    return (
        <div className="rector-complaints-page">
            {/* PRESERVED RECTOR SIDEBAR */}
            <aside className={`rector-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`} aria-label="Rector Navigation">
                <div className="rector-brand">
                    <div className="rector-brand-icon">🏠</div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Rector Portal</span>
                    </div>
                </div>

                <nav className="rector-nav">
                    {RECTOR_MENU_ITEMS.map((item) => (
                        <button
                            key={item.path}
                            type="button"
                            className={item.label === "Complaints" ? "active" : ""}
                            onClick={() => {
                                setMobileMenuOpen(false);
                                navigate(item.path);
                            }}
                        >
                            <span>{item.icon}</span>
                            <span>{item.label}</span>
                        </button>
                    ))}
                </nav>

                <button type="button" className="rector-logout" onClick={handleLogout}>
                    <span>🚪</span>
                    <span>Logout</span>
                </button>
            </aside>

            {mobileMenuOpen && (
                <div className="rector-mobile-overlay" onClick={() => setMobileMenuOpen(false)} aria-hidden="true" />
            )}

            <main className="rector-complaints-main">
                {/* MOBILE HEADER */}
                <header className="rector-mobile-topbar">
                    <button
                        type="button"
                        className="rector-mobile-menu-btn"
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open menu"
                    >
                        ☰
                    </button>

                    <div className="rector-mobile-brand">
                        <div className="rector-mobile-brand-icon">🏠</div>
                        <div>
                            <strong>Hostel</strong>
                            <span>Rector Portal</span>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="rector-mobile-photo"
                        onClick={() => navigate("/rector/profile")}
                        aria-label="Rector profile"
                    >
                        {rectorPhoto ? (
                            <img src={rectorPhoto} alt={rector?.name || "Rector"} onError={() => setRectorPhotoError(true)} />
                        ) : (
                            getInitials(rector?.name, "RP")
                        )}
                    </button>
                </header>

                {/* PAGE HEADER */}
                <header className="rector-complaints-header">
                    <div>
                        <div className="rector-complaints-eyebrow-row">
                            <span className="rector-complaints-eyebrow">RECTOR MONITORING</span>
                            <span className="rector-complaints-readonly-badge">🔒 Read-Only</span>
                        </div>
                        <h1>Complaint Management</h1>
                        <p>Monitor student complaints, assigned staff and resolution progress.</p>
                    </div>

                    <div className="rector-complaints-header-actions">
                        {lastUpdated && (
                            <span className="rector-complaints-last-updated">
                                {isRefreshing ? "Updating..." : `Updated ${formatTimeOnly(lastUpdated)}`}
                            </span>
                        )}
                        <button
                            type="button"
                            className="rector-complaints-refresh"
                            onClick={() => fetchComplaintData({ background: hasLoadedOnceRef.current })}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? "↻ Refreshing..." : "↻ Refresh"}
                        </button>
                        <button
                            type="button"
                            className="rector-header-profile"
                            onClick={() => navigate("/rector/profile")}
                            aria-label="Rector profile"
                        >
                            {rectorPhoto ? (
                                <img src={rectorPhoto} alt={rector?.name || "Rector"} onError={() => setRectorPhotoError(true)} />
                            ) : (
                                getInitials(rector?.name, "RP")
                            )}
                        </button>
                    </div>
                </header>

                <section className="rector-complaints-content">
                    {/* RECOVERABLE ERROR BANNER */}
                    {error && (
                        <div className="rector-complaints-error-banner" role="alert">
                            <div>
                                <strong>Unable to load latest complaint records</strong>
                                <p>{error}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => fetchComplaintData({ background: hasLoadedOnceRef.current })}
                            >
                                Try Again
                            </button>
                        </div>
                    )}

                    {initialLoading ? (
                        <div className="rector-complaints-loading">
                            <div className="rector-complaints-loader" />
                            <h2>Loading Complaints...</h2>
                            <p>Fetching live complaint records from the server.</p>
                        </div>
                    ) : (
                        <>
                            {/* 7 SUMMARY CARDS */}
                            <section className="rector-complaints-summary" aria-label="Complaint summary">
                                {summaryCards.map((card) => (
                                    <div key={card.key} className="rector-summary-card">
                                        <div className={`rector-summary-icon ${card.tone}`}>{card.icon}</div>
                                        <div>
                                            <span>{card.label}</span>
                                            <strong>{card.value}</strong>
                                        </div>
                                    </div>
                                ))}
                            </section>

                            {/* TABS & FILTERS */}
                            <section className="rector-complaints-toolbar">
                                <div className="rector-complaints-tabs" role="tablist" aria-label="Complaint views">
                                    <button
                                        type="button"
                                        role="tab"
                                        aria-selected={viewMode === "all"}
                                        className={`rector-complaints-tab ${viewMode === "all" ? "active" : ""}`}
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
                                        className={`rector-complaints-tab ${viewMode === "history" ? "active" : ""}`}
                                        onClick={() => {
                                            setViewMode("history");
                                            setCurrentPage(1);
                                        }}
                                    >
                                        Complaint History ({historyComplaints.length})
                                    </button>
                                </div>

                                <div className="rector-complaints-filters">
                                    <div className="rector-complaints-search">
                                        <span>🔍</span>
                                        <input
                                            type="text"
                                            value={searchTerm}
                                            onChange={(e) => {
                                                setSearchTerm(e.target.value);
                                                setCurrentPage(1);
                                            }}
                                            placeholder="Search code, student, backup, room, block, subject, category or staff..."
                                            aria-label="Search complaints"
                                        />
                                    </div>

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

                                    <select
                                        value={staffFilter}
                                        onChange={(e) => {
                                            setStaffFilter(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="Filter by assigned staff"
                                    >
                                        <option value="All">All Staff</option>
                                        <option value="__unassigned__">Unassigned</option>
                                        {staffOptions.map((name) => (
                                            <option key={name} value={name}>{name}</option>
                                        ))}
                                    </select>

                                    {blockOptions.length > 0 && (
                                        <select
                                            value={blockFilter}
                                            onChange={(e) => {
                                                setBlockFilter(e.target.value);
                                                setCurrentPage(1);
                                            }}
                                            aria-label="Filter by hostel block"
                                        >
                                            <option value="All">All Blocks</option>
                                            {blockOptions.map((blk) => (
                                                <option key={blk} value={blk}>Block {blk}</option>
                                            ))}
                                        </select>
                                    )}

                                    <select
                                        value={overdueFilter}
                                        onChange={(e) => {
                                            setOverdueFilter(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="Filter by overdue status"
                                    >
                                        <option value="All">All Timelines</option>
                                        <option value="overdue">Overdue Only</option>
                                        <option value="not_overdue">On Time / Closed</option>
                                    </select>

                                    <select
                                        value={otpFilter}
                                        onChange={(e) => {
                                            setOtpFilter(e.target.value);
                                            setCurrentPage(1);
                                        }}
                                        aria-label="Filter by OTP verification"
                                    >
                                        <option value="All">All OTP States</option>
                                        <option value="Yes">OTP Verified</option>
                                        <option value="No">OTP Pending</option>
                                    </select>

                                    <div className="rector-complaints-date-group">
                                        <input
                                            type="date"
                                            value={dateFrom}
                                            onChange={(e) => {
                                                setDateFrom(e.target.value);
                                                setCurrentPage(1);
                                            }}
                                            aria-label="Submitted from date"
                                        />
                                        <span>to</span>
                                        <input
                                            type="date"
                                            value={dateTo}
                                            onChange={(e) => {
                                                setDateTo(e.target.value);
                                                setCurrentPage(1);
                                            }}
                                            aria-label="Submitted to date"
                                        />
                                    </div>

                                    {hasActiveFilters && (
                                        <button type="button" className="rector-complaints-reset-btn" onClick={handleResetFilters}>
                                            Reset Filters
                                        </button>
                                    )}
                                </div>
                            </section>

                            {/* LISTING CARD */}
                            <section className="rector-complaints-card">
                                <div className="rector-complaints-card-header">
                                    <div>
                                        <span>
                                            {viewMode === "history"
                                                ? "VERIFIED & CLOSED RECORDS"
                                                : "HOSTEL COMPLAINTS"}
                                        </span>
                                        <h2>
                                            {viewMode === "history" ? "Complaint History" : "All Complaints"}
                                        </h2>
                                    </div>
                                    <div className="rector-complaints-count">
                                        {filteredComplaints.length}{" "}
                                        {filteredComplaints.length === 1 ? "Record" : "Records"}
                                    </div>
                                </div>

                                {filteredComplaints.length === 0 ? (
                                    <div className="rector-complaints-empty">
                                        <div className="rector-complaints-empty-icon">
                                            {activeDataset.length === 0 ? "📋" : "🔍"}
                                        </div>
                                        <h3>
                                            {activeDataset.length === 0
                                                ? viewMode === "history"
                                                    ? "No Closed Complaints Yet"
                                                    : "No Complaints Available"
                                                : "No Matching Complaints"}
                                        </h3>
                                        <p>
                                            {activeDataset.length === 0
                                                ? viewMode === "history"
                                                    ? "Only OTP-verified and closed complaints appear in history."
                                                    : "Student complaints will appear here automatically."
                                                : "Try resetting or adjusting your filters."}
                                        </p>
                                        {hasActiveFilters && (
                                            <button type="button" className="rector-complaints-reset-btn" onClick={handleResetFilters}>
                                                Reset Filters
                                            </button>
                                        )}
                                    </div>
                                ) : (
                                    <>
                                        {/* DESKTOP TABLE */}
                                        <div className="rector-complaints-table-wrap">
                                            <table className="rector-complaints-table">
                                                <thead>
                                                    <tr>
                                                        <th>Complaint Code</th>
                                                        <th>Student</th>
                                                        <th>Current Room</th>
                                                        <th>Category</th>
                                                        <th>Subject</th>
                                                        <th>Assigned Staff</th>
                                                        <th>Staff Role</th>
                                                        <th>Staff Mobile</th>
                                                        {viewMode === "history" ? (
                                                            <>
                                                                <th>Closed Date</th>
                                                                <th>OTP Status</th>
                                                                <th>Rating</th>
                                                            </>
                                                        ) : (
                                                            <>
                                                                <th>Submitted</th>
                                                                <th>Expected Resolution</th>
                                                                <th>Status</th>
                                                            </>
                                                        )}
                                                        <th>Action</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {paginatedComplaints.map((c) => (
                                                        <tr key={c.id}>
                                                            <td>
                                                                <strong className="rector-complaints-code">
                                                                    {c.complaint_code || `#${c.id}`}
                                                                </strong>
                                                                <span className="rector-complaints-sub-id">ID #{c.id}</span>
                                                            </td>

                                                            <td>
                                                                <div className="rector-complaints-person">
                                                                    <PersonAvatar
                                                                        photo={c.student_photo}
                                                                        folder="students"
                                                                        name={c.student_name}
                                                                        fallback="S"
                                                                    />
                                                                    <div>
                                                                        <strong>{c.student_name || "Unknown"}</strong>
                                                                        <span>ID #{c.student_id || "—"}</span>
                                                                    </div>
                                                                </div>
                                                            </td>

                                                            <td>
                                                                {c.room_no ? (
                                                                    <div className="rector-complaints-room-cell">
                                                                        <strong>Room {c.room_no}</strong>
                                                                        {c.block && <span>Block {c.block}</span>}
                                                                    </div>
                                                                ) : (
                                                                    <span className="rector-complaints-muted">Unassigned</span>
                                                                )}
                                                            </td>

                                                            <td>
                                                                <span className="rector-complaints-category-pill">
                                                                    {c.category || "General"}
                                                                </span>
                                                            </td>

                                                            <td>
                                                                <div className="rector-complaints-subject" title={c.subject}>
                                                                    <strong>{c.subject || "No Subject"}</strong>
                                                                </div>
                                                            </td>

                                                            <td>
                                                                {c.assigned_staff_name ? (
                                                                    <div className="rector-complaints-person">
                                                                        <PersonAvatar
                                                                            photo={c.assigned_staff_photo}
                                                                            folder="staff"
                                                                            name={c.assigned_staff_name}
                                                                            fallback="ST"
                                                                        />
                                                                        <div>
                                                                            <strong>{c.assigned_staff_name}</strong>
                                                                            {c.staff_code && <span>{c.staff_code}</span>}
                                                                        </div>
                                                                    </div>
                                                                ) : (
                                                                    <span className="rector-complaints-muted">Not Assigned</span>
                                                                )}
                                                            </td>

                                                            <td>{c.assigned_staff_role || "—"}</td>
                                                            <td>{c.assigned_staff_mobile || "—"}</td>

                                                            {viewMode === "history" ? (
                                                                <>
                                                                    <td>{formatDateTime(c.closed_at)}</td>
                                                                    <td>
                                                                        <span className="rector-status status-closed">
                                                                            {c.otp_verified === "Yes" ? "Verified" : "Pending"}
                                                                        </span>
                                                                    </td>
                                                                    <td>
                                                                        {c.rating !== null && c.rating !== undefined
                                                                            ? `${c.rating} / 5 ★`
                                                                            : "Pending"}
                                                                    </td>
                                                                </>
                                                            ) : (
                                                                <>
                                                                    <td>{formatDate(c.created_at)}</td>
                                                                    <td>
                                                                        <div>{formatDateTime(c.expected_resolution_at, "Not Set")}</div>
                                                                        {c.is_overdue && (
                                                                            <span className="rector-complaints-overdue-badge">
                                                                                Overdue
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                    <td>
                                                                        <span className={`rector-status status-${getStatusClass(c.status)}`}>
                                                                            {c.status || "Submitted"}
                                                                        </span>
                                                                    </td>
                                                                </>
                                                            )}

                                                            <td>
                                                                <button
                                                                    type="button"
                                                                    className="rector-complaints-view-btn"
                                                                    onClick={(e) => openDetailsModal(c, e.currentTarget)}
                                                                >
                                                                    View Details
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>

                                        {/* MOBILE CARDS */}
                                        <div className="rector-complaints-mobile-list">
                                            {paginatedComplaints.map((c) => (
                                                <article key={c.id} className="rector-complaints-mobile-card">
                                                    <div className="rector-complaints-mobile-card-top">
                                                        <div>
                                                            <span className="rector-complaints-code">
                                                                {c.complaint_code || `#${c.id}`}
                                                            </span>
                                                            <span className="rector-complaints-category-pill">
                                                                {c.category || "General"}
                                                            </span>
                                                        </div>
                                                        <div className="rector-complaints-status-stack">
                                                            <span className={`rector-status status-${getStatusClass(c.status)}`}>
                                                                {c.status || "Submitted"}
                                                            </span>
                                                            {c.is_overdue && (
                                                                <span className="rector-complaints-overdue-badge">Overdue</span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <h3 className="rector-complaints-mobile-subject">
                                                        {c.subject || "No Subject"}
                                                    </h3>

                                                    <div className="rector-complaints-mobile-grid">
                                                        <div className="rector-complaints-person">
                                                            <PersonAvatar
                                                                photo={c.student_photo}
                                                                folder="students"
                                                                name={c.student_name}
                                                                fallback="S"
                                                            />
                                                            <div>
                                                                <small>Student</small>
                                                                <strong>{c.student_name || "Unknown"}</strong>
                                                                <span>
                                                                    {c.room_no ? `Room ${c.room_no}${c.block ? ` (${c.block})` : ""}` : "No room"}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="rector-complaints-person">
                                                            <PersonAvatar
                                                                photo={c.assigned_staff_photo}
                                                                folder="staff"
                                                                name={c.assigned_staff_name || "NA"}
                                                                fallback="ST"
                                                            />
                                                            <div>
                                                                <small>Assigned Staff</small>
                                                                <strong>{c.assigned_staff_name || "Not Assigned"}</strong>
                                                                <span>
                                                                    {c.assigned_staff_role || "—"}
                                                                    {c.assigned_staff_mobile ? ` · ${c.assigned_staff_mobile}` : ""}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    </div>

                                                    <div className="rector-complaints-mobile-footer">
                                                        <div>
                                                            <small>Submitted: {formatDate(c.created_at)}</small>
                                                            <small>Expected: {formatDateTime(c.expected_resolution_at, "Not Set")}</small>
                                                        </div>
                                                        <button
                                                            type="button"
                                                            className="rector-complaints-view-btn"
                                                            onClick={(e) => openDetailsModal(c, e.currentTarget)}
                                                        >
                                                            View Details
                                                        </button>
                                                    </div>
                                                </article>
                                            ))}
                                        </div>

                                        {totalPages > 1 && (
                                            <div className="rector-complaints-pagination">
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

                            <div className="rector-complaints-note">
                                <span>ℹ️</span>
                                <div>
                                    <strong>Read-Only Monitoring Access</strong>
                                    <p>
                                        Rector can monitor hostel complaints, assigned staff details, OTP verification
                                        status and student ratings. Complaint status updates, staff assignment and OTP
                                        verification remain restricted to assigned staff and students.
                                    </p>
                                </div>
                            </div>
                        </>
                    )}
                </section>
            </main>

            {/* READ-ONLY DETAILS MODAL */}
            {selectedComplaint && (
                <div
                    className="rector-complaints-modal-overlay"
                    onClick={closeDetailsModal}
                    role="presentation"
                >
                    <div
                        className="rector-complaints-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="rector-complaint-modal-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="rector-complaints-modal-header">
                            <div>
                                <div className="rector-complaints-modal-badges">
                                    <span className="rector-complaints-code">
                                        {selectedComplaint.complaint_code || `#${selectedComplaint.id}`}
                                    </span>
                                    <span className={`rector-status status-${getStatusClass(selectedComplaint.status)}`}>
                                        {selectedComplaint.status}
                                    </span>
                                    {selectedComplaint.is_overdue && (
                                        <span className="rector-complaints-overdue-badge">Overdue</span>
                                    )}
                                </div>
                                <h2 id="rector-complaint-modal-title">
                                    {selectedComplaint.subject || "Complaint Details"}
                                </h2>
                            </div>
                            <button
                                ref={closeModalBtnRef}
                                type="button"
                                className="rector-complaints-modal-close"
                                onClick={closeDetailsModal}
                                aria-label="Close complaint details"
                            >
                                ✕
                            </button>
                        </div>

                        <div className="rector-complaints-modal-body">
                            {detailLoading && (
                                <p className="rector-complaints-modal-syncing">Refreshing latest details...</p>
                            )}
                            {detailError && (
                                <p className="rector-complaints-modal-error">{detailError}</p>
                            )}

                            {/* A. COMPLAINT INFORMATION */}
                            <section className="rector-complaints-modal-section">
                                <h3>A. Complaint Information</h3>
                                <div className="rector-complaints-detail-grid">
                                    <div>
                                        <small>Complaint Code</small>
                                        <strong>{selectedComplaint.complaint_code || `#${selectedComplaint.id}`}</strong>
                                    </div>
                                    <div>
                                        <small>Category</small>
                                        <strong>{selectedComplaint.category || "—"}</strong>
                                    </div>
                                    <div>
                                        <small>Submitted Date & Time</small>
                                        <strong>{formatDateTime(selectedComplaint.created_at)}</strong>
                                    </div>
                                    <div>
                                        <small>Current Status</small>
                                        <strong>{selectedComplaint.status || "—"}</strong>
                                    </div>
                                    <div className="full-span">
                                        <small>Full Description</small>
                                        <p className="rector-complaints-modal-desc">
                                            {selectedComplaint.description || "No description provided."}
                                        </p>
                                    </div>
                                    <div className="full-span">
                                        <small>Attachment</small>
                                        {selectedComplaint.attachment ? (
                                            <div className="rector-complaints-attachment-box">
                                                {isImageAttachment(selectedComplaint.attachment) && (
                                                    <img
                                                        src={resolveUploadUrl(selectedComplaint.attachment, "complaints")}
                                                        alt="Complaint attachment"
                                                        className="rector-complaints-attachment-img"
                                                    />
                                                )}
                                                <a
                                                    href={resolveUploadUrl(selectedComplaint.attachment, "complaints")}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="rector-complaints-attachment-link"
                                                >
                                                    📎 View Attachment
                                                </a>
                                            </div>
                                        ) : (
                                            <strong>No attachment uploaded</strong>
                                        )}
                                    </div>
                                </div>
                            </section>

                            {/* B. ORIGINAL STUDENT & C. BACKUP STUDENT */}
                            <div className="rector-complaints-modal-two-col">
                                <section className="rector-complaints-modal-section">
                                    <h3>B. Original Student</h3>
                                    <div className="rector-complaints-modal-person">
                                        <PersonAvatar
                                            photo={selectedComplaint.student_photo}
                                            folder="students"
                                            name={selectedComplaint.student_name}
                                            fallback="S"
                                            className="large"
                                        />
                                        <div>
                                            <strong>{selectedComplaint.student_name || "Unknown"}</strong>
                                            <span>Student ID: #{selectedComplaint.student_id || "—"}</span>
                                            <span>Hostel Block: {selectedComplaint.block ? `Block ${selectedComplaint.block}` : "—"}</span>
                                            <span>Current Room: {selectedComplaint.room_no ? `Room ${selectedComplaint.room_no}` : "Unassigned"}</span>
                                            <span>Mobile: {selectedComplaint.student_mobile || "—"}</span>
                                            <span>Email: {selectedComplaint.student_email || "—"}</span>
                                        </div>
                                    </div>
                                </section>

                                <section className="rector-complaints-modal-section">
                                    <h3>C. Backup Student</h3>
                                    {selectedComplaint.backup_student_id && selectedComplaint.backup_student_name ? (
                                        <div className="rector-complaints-modal-person">
                                            <PersonAvatar
                                                photo={selectedComplaint.backup_student_photo}
                                                folder="students"
                                                name={selectedComplaint.backup_student_name}
                                                fallback="BS"
                                                className="large"
                                            />
                                            <div>
                                                <strong>{selectedComplaint.backup_student_name}</strong>
                                                <span>Student ID: #{selectedComplaint.backup_student_id}</span>
                                                <span>
                                                    Current Room:{" "}
                                                    {selectedComplaint.backup_student_room_no
                                                        ? `Room ${selectedComplaint.backup_student_room_no}${selectedComplaint.backup_student_block ? ` (Block ${selectedComplaint.backup_student_block})` : ""}`
                                                        : "Unassigned"}
                                                </span>
                                                <span>Mobile: {selectedComplaint.backup_student_mobile || "—"}</span>
                                                <span>Email: {selectedComplaint.backup_student_email || "—"}</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="rector-complaints-muted">Backup student details unavailable.</p>
                                    )}
                                </section>
                            </div>

                            {/* D. ASSIGNED STAFF */}
                            <section className="rector-complaints-modal-section">
                                <h3>D. Assigned Staff</h3>
                                {selectedComplaint.assigned_staff_id ? (
                                    <div className="rector-complaints-modal-person">
                                        <PersonAvatar
                                            photo={selectedComplaint.assigned_staff_photo}
                                            folder="staff"
                                            name={selectedComplaint.assigned_staff_name}
                                            fallback="ST"
                                            className="large"
                                        />
                                        <div className="rector-complaints-detail-grid compact">
                                            <div>
                                                <small>Name</small>
                                                <strong>{selectedComplaint.assigned_staff_name || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Staff ID</small>
                                                <strong>
                                                    {selectedComplaint.staff_code || `#${selectedComplaint.assigned_staff_id}`}
                                                </strong>
                                            </div>
                                            <div>
                                                <small>Role</small>
                                                <strong>{selectedComplaint.assigned_staff_role || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Mobile Number</small>
                                                <strong>{selectedComplaint.assigned_staff_mobile || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Assignment Date & Time</small>
                                                <strong>{formatDateTime(selectedComplaint.assigned_at)}</strong>
                                            </div>
                                            <div>
                                                <small>Expected Resolution Date & Time</small>
                                                <strong>
                                                    {formatDateTime(selectedComplaint.expected_resolution_at, "Not Set")}
                                                </strong>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="rector-complaints-muted">Not Assigned</p>
                                )}
                            </section>

                            {/* E. COMPLAINT PROGRESS TIMELINE */}
                            <section className="rector-complaints-modal-section">
                                <h3>E. Complaint Progress Timeline</h3>
                                <ul className="rector-complaints-timeline">
                                    {timelineStages.map((stage) => (
                                        <li
                                            key={stage.key}
                                            className={`rector-complaints-timeline-item ${stage.completed ? "done" : "pending"}`}
                                        >
                                            <div className="rector-complaints-timeline-dot">
                                                {stage.completed ? "✓" : "•"}
                                            </div>
                                            <div>
                                                <strong>{stage.label}</strong>
                                                <span>
                                                    {stage.timestamp ? formatDateTime(stage.timestamp) : stage.completed ? "Completed" : "Pending"}
                                                </span>
                                                {stage.note && <small>{stage.note}</small>}
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            </section>

                            {/* F. RESOLUTION & VERIFICATION + G. STUDENT RATING */}
                            <div className="rector-complaints-modal-two-col">
                                <section className="rector-complaints-modal-section">
                                    <h3>F. Resolution and Verification</h3>
                                    <div className="rector-complaints-detail-grid compact">
                                        <div className="full-span">
                                            <small>Resolution Note</small>
                                            <strong>{selectedComplaint.resolution_note || "No resolution note recorded"}</strong>
                                        </div>
                                        <div>
                                            <small>Resolution Marked At</small>
                                            <strong>{formatDateTime(selectedComplaint.resolution_marked_at, "Not Marked")}</strong>
                                        </div>
                                        <div>
                                            <small>OTP Recipient Type</small>
                                            <strong>{selectedComplaint.otp_recipient_type || "Not Selected"}</strong>
                                        </div>
                                        <div>
                                            <small>Masked OTP Recipient Email</small>
                                            <strong>{selectedComplaint.otp_email_masked || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>OTP Verification Status</small>
                                            <strong>
                                                {selectedComplaint.otp_verified === "Yes"
                                                    ? "Verified"
                                                    : "Verification Pending"}
                                            </strong>
                                        </div>
                                        <div>
                                            <small>OTP Verified Date & Time</small>
                                            <strong>{formatDateTime(selectedComplaint.otp_verified_at, "Pending")}</strong>
                                        </div>
                                        <div>
                                            <small>Closed Date & Time</small>
                                            <strong>{formatDateTime(selectedComplaint.closed_at, "Not Closed")}</strong>
                                        </div>
                                    </div>
                                </section>

                                <section className="rector-complaints-modal-section">
                                    <h3>G. Student Rating</h3>
                                    {selectedComplaint.rating !== null && selectedComplaint.rating !== undefined ? (
                                        <div className="rector-complaints-rating-box">
                                            <div className="rector-complaints-stars" aria-label={`Rated ${selectedComplaint.rating} out of 5`}>
                                                {"★".repeat(Math.max(0, Math.min(5, selectedComplaint.rating)))}
                                                {"☆".repeat(Math.max(0, 5 - Math.min(5, selectedComplaint.rating)))}
                                                <span>{selectedComplaint.rating} / 5</span>
                                            </div>
                                            <p>{selectedComplaint.rating_feedback || "No written feedback provided."}</p>
                                            <small>Submitted on {formatDateTime(selectedComplaint.rated_at)}</small>
                                        </div>
                                    ) : (
                                        <div className="rector-complaints-rating-pending">Rating Pending</div>
                                    )}
                                </section>
                            </div>
                        </div>

                        <div className="rector-complaints-modal-footer">
                            <span className="rector-complaints-readonly-badge">🔒 Read-Only Monitoring</span>
                            <button type="button" className="rector-complaints-modal-close-btn" onClick={closeDetailsModal}>
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default Complaints;
