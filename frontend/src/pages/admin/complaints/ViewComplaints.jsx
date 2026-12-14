import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchComplaintDetailCached,
    fetchComplaintsCached,
    getCachedComplaintDetail,
    getCachedComplaints,
    resolveComplaintUploadUrl
} from "./complaintCache";
import { ComplaintAvatar, ComplaintIcon } from "./complaintUi";
import "./ViewComplaints.css";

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

function getStatusClass(status) {
    return String(status || "Submitted")
        .toLowerCase()
        .replace(/\s+/g, "-");
}

function isImageAttachment(path) {
    if (!path) return false;
    return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(String(path));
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
                ? `${complaint.assigned_staff_name}${complaint.staff_role ? ` (${complaint.staff_role})` : ""}`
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
            key: "otp",
            label: "OTP Verification",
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

function ViewComplaints() {
    const navigate = useNavigate();

    const initialCache = useMemo(() => getCachedComplaints(), []);
    const [complaints, setComplaints] = useState(() => initialCache.complaints || []);
    const [historyComplaints, setHistoryComplaints] = useState(() => initialCache.historyComplaints || []);
    const [summary, setSummary] = useState(() => initialCache.summary || null);
    const [viewMode, setViewMode] = useState("all");

    const [loading, setLoading] = useState(() => !initialCache.complaints);
    const [error, setError] = useState("");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [dateFrom, setDateFrom] = useState("");
    const [dateTo, setDateTo] = useState("");
    const [currentPage, setCurrentPage] = useState(1);

    const [selectedComplaint, setSelectedComplaint] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState("");

    const requestSeqRef = useRef(0);
    const abortControllerRef = useRef(null);
    const selectedIdRef = useRef(null);
    const closeModalBtnRef = useRef(null);
    const lastTriggerBtnRef = useRef(null);

    const handleLogout = useCallback(() => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const fetchComplaintData = useCallback(async ({ background = false } = {}) => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const reqSeq = ++requestSeqRef.current;
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;

        try {
            const payload = await fetchComplaintsCached({
                apiUrl: API_URL,
                token,
                signal: controller.signal
            });

            if (reqSeq !== requestSeqRef.current) return;

            setComplaints(payload.complaints);
            setHistoryComplaints(payload.historyComplaints);
            setSummary(payload.summary);
            setError("");

            const detailId = selectedIdRef.current;
            if (detailId) {
                fetchComplaintDetailCached({
                    apiUrl: API_URL,
                    token,
                    id: detailId,
                    signal: controller.signal
                })
                    .then((detail) => {
                        if (selectedIdRef.current === detailId) {
                            setSelectedComplaint(detail);
                            setDetailError("");
                        }
                    })
                    .catch((detailErr) => {
                        if (detailErr.name !== "AbortError") {
                            setDetailError(detailErr.message || "Unable to refresh complaint details.");
                        }
                    });
            }
        } catch (err) {
            if (err.name === "AbortError") return;
            if (err.status === 401) {
                handleLogout();
                return;
            }
            console.error("Fetch Complaints Error:", err);
            if (!background || complaints.length === 0) {
                setError(err.message || "Unable to load complaints.");
            }
        } finally {
            if (reqSeq === requestSeqRef.current) {
                setLoading(false);
            }
        }
    }, [complaints.length, handleLogout, navigate]);

    useEffect(() => {
        const hasCached = Boolean(initialCache.complaints);
        if (!hasCached || initialCache.isStale) {
            Promise.resolve().then(() => {
                fetchComplaintData({ background: hasCached });
            });
        }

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

        if (document.visibilityState === "visible") {
            startPolling();
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => {
            stopPolling();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchComplaintData, initialCache.complaints, initialCache.isStale]);

    const openDetailsModal = async (complaint, triggerEl = null) => {
        lastTriggerBtnRef.current = triggerEl || document.activeElement;
        selectedIdRef.current = complaint.id;
        const cachedDetail = getCachedComplaintDetail(complaint.id);
        setSelectedComplaint(cachedDetail || complaint);
        setDetailError("");
        setDetailLoading(true);

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        try {
            const detail = await fetchComplaintDetailCached({
                apiUrl: API_URL,
                token,
                id: complaint.id
            });
            if (selectedIdRef.current === complaint.id) {
                setSelectedComplaint(detail);
            }
        } catch (err) {
            if (err.status === 401) {
                handleLogout();
                return;
            }
            if (selectedIdRef.current === complaint.id) {
                setDetailError(err.message || "Failed to refresh detailed view.");
            }
        } finally {
            if (selectedIdRef.current === complaint.id) {
                setDetailLoading(false);
            }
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
            if (event.key === "Escape") {
                closeDetailsModal();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [closeDetailsModal, selectedComplaint]);

    const activeDataset = viewMode === "history" ? historyComplaints : complaints;

    const categoryOptions = useMemo(() => {
        const set = new Set();
        for (const item of complaints) {
            if (item.category) set.add(item.category);
        }
        return Array.from(set).sort();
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
                const haystack = [
                    c.complaint_code,
                    c.id,
                    c.student_name,
                    c.student_id,
                    c.backup_student_name,
                    c.room_no,
                    c.subject,
                    c.category,
                    c.assigned_staff_name,
                    c.staff_name
                ]
                    .map((v) => String(v || "").toLowerCase())
                    .join(" ");
                if (!haystack.includes(q)) return false;
            }

            if (viewMode === "all" && statusFilter !== "All") {
                if (String(c.status || "") !== statusFilter) return false;
            }

            if (categoryFilter !== "All" && String(c.category || "") !== categoryFilter) {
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
        setStatusFilter("All");
        setCategoryFilter("All");
        setDateFrom("");
        setDateTo("");
        setCurrentPage(1);
    };

    const hasActiveFilters =
        Boolean(search.trim()) ||
        statusFilter !== "All" ||
        categoryFilter !== "All" ||
        Boolean(dateFrom) ||
        Boolean(dateTo);

    const summaryCards = [
        {
            key: "total",
            label: "TOTAL COMPLAINTS",
            icon: "clipboard-list",
            tone: "total",
            value: summary ? summary.total : loading ? "—" : complaints.length
        },
        {
            key: "assigned",
            label: "ASSIGNED",
            icon: "user-check",
            tone: "assigned",
            value: summary ? summary.assigned : "—"
        },
        {
            key: "in_progress",
            label: "IN PROGRESS",
            icon: "wrench",
            tone: "progress",
            value: summary ? summary.in_progress : "—"
        },
        {
            key: "closed",
            label: "CLOSED COMPLAINTS",
            icon: "circle-check",
            tone: "resolved",
            value: summary ? summary.closed : loading ? "—" : historyComplaints.length
        }
    ];

    const timelineStages = useMemo(
        () => buildProgressTimeline(selectedComplaint),
        [selectedComplaint]
    );

    return (
        <div className="view-complaints-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="view-complaints-main">
                {/* PAGE HEADER */}
                <header className="view-complaints-header">
                    <div>
                        <span className="view-complaints-eyebrow">HOSTEL MANAGEMENT</span>
                        <h1>Complaint Management</h1>
                        <p>Monitor and manage student complaints.</p>
                    </div>
                </header>

                {error && (
                    <div className="view-complaints-error-banner" role="alert">
                        <div>
                            <strong>Unable to load latest complaint data</strong>
                            <p>{error}</p>
                        </div>
                        <button type="button" onClick={() => fetchComplaintData({ background: false })}>
                            Try Again
                        </button>
                    </div>
                )}

                {/* 4 DATABASE-DRIVEN SUMMARY CARDS */}
                <section className="view-complaints-summary" aria-label="Complaint summary counts">
                    {summaryCards.map((card) => (
                        <div key={card.key} className="complaint-summary-card">
                            <div className={`complaint-summary-icon ${card.tone}`}>
                                <ComplaintIcon name={card.icon} size={20} />
                            </div>
                            <div>
                                <span>{card.label}</span>
                                <strong>{card.value}</strong>
                            </div>
                        </div>
                    ))}
                </section>

                {/* TABS & FILTERS */}
                <section className="view-complaints-toolbar">
                    <div className="view-complaints-tabs" role="tablist" aria-label="Complaint views">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={viewMode === "all"}
                            className={`view-complaints-tab ${viewMode === "all" ? "active" : ""}`}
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
                            className={`view-complaints-tab ${viewMode === "history" ? "active" : ""}`}
                            onClick={() => {
                                setViewMode("history");
                                setCurrentPage(1);
                            }}
                        >
                            Closed History ({historyComplaints.length})
                        </button>
                    </div>

                    <div className="view-complaints-filters">
                        <div className="complaint-search">
                            <span className="complaint-search-icon">
                                <ComplaintIcon name="search" size={17} />
                            </span>
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    setCurrentPage(1);
                                }}
                                placeholder="Search code, student, room, subject, category or staff..."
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

                        <div className="view-complaints-date-group">
                            <input
                                type="date"
                                value={dateFrom}
                                onChange={(e) => {
                                    setDateFrom(e.target.value);
                                    setCurrentPage(1);
                                }}
                                aria-label="Submitted from date"
                                title="Submitted from date"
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
                                title="Submitted to date"
                            />
                        </div>

                        {hasActiveFilters && (
                            <button
                                type="button"
                                className="view-complaints-reset-btn"
                                onClick={handleResetFilters}
                            >
                                Reset Filters
                            </button>
                        )}
                    </div>
                </section>

                {/* COMPLAINTS LIST CARD */}
                <section className="view-complaints-card">
                    <div className="view-complaints-card-header">
                        <div>
                            <span>
                                {viewMode === "history"
                                    ? "VERIFIED & CLOSED RECORDS"
                                    : "STUDENT COMPLAINTS"}
                            </span>
                            <h2>
                                {viewMode === "history" ? "Closed History" : "All Complaints"}
                            </h2>
                        </div>

                        <div className="view-complaints-count">
                            {filteredComplaints.length}{" "}
                            {filteredComplaints.length === 1 ? "Record" : "Records"}
                        </div>
                    </div>

                    {loading ? (
                        <div className="complaints-table-wrapper">
                            <table className="complaints-table">
                                <thead>
                                    <tr>
                                        <th>Complaint Code</th>
                                        <th>Student Information</th>
                                        <th>Room Information</th>
                                        <th>Category &amp; Subject</th>
                                        <th>Assigned Staff</th>
                                        <th>Submitted Date</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[1, 2, 3, 4, 5].map((n) => (
                                        <tr key={n}>
                                            <td><div className="vc-skeleton-line" style={{ width: 82 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 150 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 90 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 165 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 140 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 85 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 80 }} /></td>
                                            <td><div className="vc-skeleton-line" style={{ width: 88 }} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : filteredComplaints.length === 0 ? (
                        <div className="view-complaints-empty">
                            <div className="view-complaints-empty-icon">
                                <ComplaintIcon
                                    name={activeDataset.length === 0 ? "clipboard-list" : "search"}
                                    size={26}
                                />
                            </div>
                            <h3>
                                {activeDataset.length === 0
                                    ? viewMode === "history"
                                        ? "No Closed Complaints Yet"
                                        : "No Complaints Available"
                                    : "No Matching Complaints Found"}
                            </h3>
                            <p>
                                {activeDataset.length === 0
                                    ? viewMode === "history"
                                        ? "Only OTP-verified and closed complaints appear in Closed History."
                                        : "Submitted hostel complaints will appear here."
                                    : "Try clearing or adjusting your search or filter selections."}
                            </p>
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    className="view-complaints-reset-btn"
                                    onClick={handleResetFilters}
                                >
                                    Reset Filters
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {/* COMPACT DESKTOP TABLE */}
                            <div className="complaints-table-wrapper">
                                <table className="complaints-table">
                                    <thead>
                                        <tr>
                                            <th>Complaint Code</th>
                                            <th>Student Information</th>
                                            <th>Room Information</th>
                                            <th>Category &amp; Subject</th>
                                            <th>Assigned Staff</th>
                                            <th>Submitted Date</th>
                                            <th>Status</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {paginatedComplaints.map((c) => (
                                            <tr key={c.id}>
                                                <td>
                                                    <strong className="view-complaints-code">
                                                        {c.complaint_code || `#${c.id}`}
                                                    </strong>
                                                </td>

                                                <td>
                                                    <div className="complaint-person">
                                                        <ComplaintAvatar
                                                            photo={c.student_photo}
                                                            folder="students"
                                                            name={c.student_name}
                                                            fallback="S"
                                                        />
                                                        <div>
                                                            <strong>{c.student_name || "Unknown"}</strong>
                                                            <span>
                                                                {c.student_id
                                                                    ? `STU-${String(c.student_id).padStart(4, "0")}`
                                                                    : "—"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>
                                                    {c.room_no ? (
                                                        <div className="view-complaints-room-cell">
                                                            <strong>Room {c.room_no}</strong>
                                                            {c.block && <span>Block {c.block}</span>}
                                                        </div>
                                                    ) : (
                                                        <span className="view-complaints-muted">Unassigned</span>
                                                    )}
                                                </td>

                                                <td>
                                                    <div className="complaint-subject">
                                                        <span className="view-complaints-category-pill">
                                                            {c.category || "General"}
                                                        </span>
                                                        <strong title={c.subject}>{c.subject || "No Subject"}</strong>
                                                    </div>
                                                </td>

                                                <td>
                                                    {c.assigned_staff_name ? (
                                                        <div className="complaint-person">
                                                            <ComplaintAvatar
                                                                photo={c.assigned_staff_photo || c.staff_photo}
                                                                folder="staff"
                                                                name={c.assigned_staff_name}
                                                                fallback="ST"
                                                            />
                                                            <div>
                                                                <strong>{c.assigned_staff_name}</strong>
                                                                <span>
                                                                    {[
                                                                        c.staff_code || (c.assigned_staff_id ? `#${c.assigned_staff_id}` : ""),
                                                                        c.staff_role
                                                                    ]
                                                                        .filter(Boolean)
                                                                        .join(" · ")}
                                                                </span>
                                                            </div>
                                                        </div>
                                                    ) : (
                                                        <span className="view-complaints-muted">Not Assigned</span>
                                                    )}
                                                </td>

                                                <td>{formatDate(c.created_at)}</td>

                                                <td>
                                                    <div className="view-complaints-status-stack">
                                                        <span className={`complaint-status ${getStatusClass(c.status)}`}>
                                                            {c.status || "Submitted"}
                                                        </span>
                                                        {c.is_overdue && (
                                                            <span className="view-complaints-overdue-badge">
                                                                Overdue
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>

                                                <td>
                                                    <button
                                                        type="button"
                                                        className="view-complaints-action-btn"
                                                        onClick={(e) => openDetailsModal(c, e.currentTarget)}
                                                        title="View Complaint Details"
                                                    >
                                                        <ComplaintIcon name="eye" size={15} />
                                                        <span>View</span>
                                                        <ComplaintIcon name="chevron-right" size={14} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>

                            {/* MOBILE RESPONSIVE CARDS (<= 768px) */}
                            <div className="view-complaints-mobile-cards">
                                {paginatedComplaints.map((c) => (
                                    <article key={c.id} className="view-complaints-mobile-card">
                                        <div className="view-complaints-mobile-card-top">
                                            <div>
                                                <span className="view-complaints-code">
                                                    {c.complaint_code || `#${c.id}`}
                                                </span>
                                                <span className="view-complaints-category-pill">
                                                    {c.category || "General"}
                                                </span>
                                            </div>
                                            <div className="view-complaints-status-stack">
                                                <span className={`complaint-status ${getStatusClass(c.status)}`}>
                                                    {c.status || "Submitted"}
                                                </span>
                                                {c.is_overdue && (
                                                    <span className="view-complaints-overdue-badge">
                                                        Overdue
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <h3 className="view-complaints-mobile-card-subject">
                                            {c.subject || "No Subject"}
                                        </h3>

                                        <div className="view-complaints-mobile-card-grid">
                                            <div className="complaint-person">
                                                <ComplaintAvatar
                                                    photo={c.student_photo}
                                                    folder="students"
                                                    name={c.student_name}
                                                    fallback="S"
                                                />
                                                <div>
                                                    <small>Student</small>
                                                    <strong>{c.student_name || "Unknown"}</strong>
                                                    <span>
                                                        {c.student_id
                                                            ? `STU-${String(c.student_id).padStart(4, "0")}`
                                                            : "—"}{" "}
                                                        · {c.room_no ? `Room ${c.room_no}${c.block ? ` (${c.block})` : ""}` : "No room"}
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="complaint-person">
                                                <ComplaintAvatar
                                                    photo={c.assigned_staff_photo || c.staff_photo}
                                                    folder="staff"
                                                    name={c.assigned_staff_name || "NA"}
                                                    fallback="ST"
                                                />
                                                <div>
                                                    <small>Assigned Staff</small>
                                                    <strong>{c.assigned_staff_name || "Not Assigned"}</strong>
                                                    <span>
                                                        {[c.staff_code, c.staff_role].filter(Boolean).join(" · ") || "—"}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="view-complaints-mobile-card-footer">
                                            <div>
                                                <small>Submitted: {formatDate(c.created_at)}</small>
                                            </div>
                                            <button
                                                type="button"
                                                className="view-complaints-action-btn"
                                                onClick={(e) => openDetailsModal(c, e.currentTarget)}
                                            >
                                                <ComplaintIcon name="eye" size={15} />
                                                <span>View Details</span>
                                                <ComplaintIcon name="chevron-right" size={14} />
                                            </button>
                                        </div>
                                    </article>
                                ))}
                            </div>

                            {/* PAGINATION (PRESERVED) */}
                            {totalPages > 1 && (
                                <div className="view-complaints-pagination">
                                    <button
                                        type="button"
                                        disabled={safePage <= 1}
                                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                                    >
                                        ← Previous
                                    </button>
                                    <span>
                                        Page {safePage} of {totalPages}
                                    </span>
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

                {/* FOOTER */}
                <footer className="view-complaints-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>

            {/* READ-ONLY COMPLAINT DETAILS MODAL */}
            {selectedComplaint && (
                <div
                    className="view-complaints-modal-overlay"
                    onClick={closeDetailsModal}
                    role="presentation"
                >
                    <div
                        className="view-complaints-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="complaint-modal-title"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="view-complaints-modal-header">
                            <div>
                                <div className="view-complaints-modal-badges">
                                    <span className="view-complaints-code">
                                        {selectedComplaint.complaint_code || `#${selectedComplaint.id}`}
                                    </span>
                                    <span className={`complaint-status ${getStatusClass(selectedComplaint.status)}`}>
                                        {selectedComplaint.status}
                                    </span>
                                    {selectedComplaint.is_overdue && (
                                        <span className="view-complaints-overdue-badge">Overdue</span>
                                    )}
                                </div>
                                <h2 id="complaint-modal-title">
                                    {selectedComplaint.subject || "Complaint Details"}
                                </h2>
                            </div>
                            <button
                                ref={closeModalBtnRef}
                                type="button"
                                className="view-complaints-modal-close"
                                onClick={closeDetailsModal}
                                aria-label="Close complaint details"
                            >
                                <ComplaintIcon name="x" size={18} />
                            </button>
                        </div>

                        <div className="view-complaints-modal-body">
                            {detailLoading && (
                                <p className="view-complaints-modal-syncing">Refreshing latest details...</p>
                            )}
                            {detailError && (
                                <p className="view-complaints-modal-error">{detailError}</p>
                            )}

                            {/* 1. COMPLAINT INFORMATION & DESCRIPTION */}
                            <section className="view-complaints-modal-section">
                                <h3>Complaint Information</h3>
                                <div className="view-complaints-detail-grid">
                                    <div>
                                        <small>Complaint Code</small>
                                        <strong>{selectedComplaint.complaint_code || `#${selectedComplaint.id}`}</strong>
                                    </div>
                                    <div>
                                        <small>Category</small>
                                        <strong>{selectedComplaint.category || "—"}</strong>
                                    </div>
                                    <div>
                                        <small>Submitted Date &amp; Time</small>
                                        <strong>{formatDateTime(selectedComplaint.created_at)}</strong>
                                    </div>
                                    <div>
                                        <small>Last Updated</small>
                                        <strong>{formatDateTime(selectedComplaint.updated_at)}</strong>
                                    </div>
                                    <div className="full-span">
                                        <small>Complaint Description</small>
                                        <p className="view-complaints-modal-desc">
                                            {selectedComplaint.description || "No description provided."}
                                        </p>
                                    </div>
                                    {selectedComplaint.attachment && (
                                        <div className="full-span">
                                            <small>Attachment</small>
                                            <div className="view-complaints-attachment-box">
                                                {isImageAttachment(selectedComplaint.attachment) && (
                                                    <img
                                                        src={resolveComplaintUploadUrl(selectedComplaint.attachment, "complaints")}
                                                        alt="Complaint attachment"
                                                        className="view-complaints-attachment-img"
                                                    />
                                                )}
                                                <a
                                                    href={resolveComplaintUploadUrl(selectedComplaint.attachment, "complaints")}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="view-complaints-attachment-link"
                                                >
                                                    <ComplaintIcon name="paperclip" size={15} />
                                                    <span>View Attachment</span>
                                                </a>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </section>

                            {/* 2. STUDENT & ROOM INFORMATION */}
                            <div className="view-complaints-modal-two-col">
                                <section className="view-complaints-modal-section">
                                    <h3>Student &amp; Room Information</h3>
                                    <div className="view-complaints-modal-person">
                                        <ComplaintAvatar
                                            photo={selectedComplaint.student_photo}
                                            folder="students"
                                            name={selectedComplaint.student_name}
                                            fallback="S"
                                            size={48}
                                            className="large"
                                        />
                                        <div>
                                            <strong>{selectedComplaint.student_name || "Unknown"}</strong>
                                            <span>
                                                Student ID:{" "}
                                                {selectedComplaint.student_id
                                                    ? `STU-${String(selectedComplaint.student_id).padStart(4, "0")}`
                                                    : "—"}
                                            </span>
                                            <span>
                                                Room:{" "}
                                                {selectedComplaint.room_no
                                                    ? `Room ${selectedComplaint.room_no}${selectedComplaint.block ? ` (Block ${selectedComplaint.block})` : ""}`
                                                    : "Unassigned"}
                                            </span>
                                            <span>Mobile: {selectedComplaint.student_mobile || "—"}</span>
                                            <span>Email: {selectedComplaint.student_email || "—"}</span>
                                        </div>
                                    </div>
                                </section>

                                {selectedComplaint.backup_student_id && selectedComplaint.backup_student_name && (
                                    <section className="view-complaints-modal-section">
                                        <h3>Backup Student</h3>
                                        <div className="view-complaints-modal-person">
                                            <ComplaintAvatar
                                                photo={selectedComplaint.backup_student_photo}
                                                folder="students"
                                                name={selectedComplaint.backup_student_name}
                                                fallback="BS"
                                                size={48}
                                                className="large"
                                            />
                                            <div>
                                                <strong>{selectedComplaint.backup_student_name}</strong>
                                                <span>Student ID: STU-{String(selectedComplaint.backup_student_id).padStart(4, "0")}</span>
                                                <span>
                                                    Room:{" "}
                                                    {selectedComplaint.backup_student_room_no
                                                        ? `Room ${selectedComplaint.backup_student_room_no}${selectedComplaint.backup_student_block ? ` (Block ${selectedComplaint.backup_student_block})` : ""}`
                                                        : "Unassigned"}
                                                </span>
                                                <span>Mobile: {selectedComplaint.backup_student_mobile || "—"}</span>
                                                <span>Email: {selectedComplaint.backup_student_email || "—"}</span>
                                            </div>
                                        </div>
                                    </section>
                                )}
                            </div>

                            {/* 3. ASSIGNED STAFF INFORMATION */}
                            <section className="view-complaints-modal-section">
                                <h3>Assigned Staff Information</h3>
                                {selectedComplaint.assigned_staff_id ? (
                                    <div className="view-complaints-modal-person staff-layout">
                                        <ComplaintAvatar
                                            photo={selectedComplaint.assigned_staff_photo || selectedComplaint.staff_photo}
                                            folder="staff"
                                            name={selectedComplaint.assigned_staff_name}
                                            fallback="ST"
                                            size={48}
                                            className="large"
                                        />
                                        <div className="view-complaints-detail-grid compact">
                                            <div>
                                                <small>Staff Name</small>
                                                <strong>{selectedComplaint.assigned_staff_name || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Staff ID</small>
                                                <strong>
                                                    {selectedComplaint.staff_code || `#${selectedComplaint.assigned_staff_id}`}
                                                </strong>
                                            </div>
                                            <div>
                                                <small>Staff Role</small>
                                                <strong>{selectedComplaint.staff_role || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Mobile Number</small>
                                                <strong>{selectedComplaint.assigned_staff_mobile || "—"}</strong>
                                            </div>
                                            <div>
                                                <small>Assigned Date &amp; Time</small>
                                                <strong>{formatDateTime(selectedComplaint.assigned_at)}</strong>
                                            </div>
                                            <div>
                                                <small>Expected Resolution</small>
                                                <strong>
                                                    {formatDateTime(selectedComplaint.expected_resolution_at, "Not Set")}
                                                </strong>
                                            </div>
                                        </div>
                                    </div>
                                ) : (
                                    <p className="view-complaints-muted">Not Assigned</p>
                                )}
                            </section>

                            {/* 4. ACTIVITY HISTORY */}
                            <section className="view-complaints-modal-section">
                                <h3>Activity History</h3>
                                <ul className="view-complaints-timeline">
                                    {timelineStages.map((stage) => (
                                        <li
                                            key={stage.key}
                                            className={`view-complaints-timeline-item ${stage.completed ? "done" : "pending"}`}
                                        >
                                            <div className="view-complaints-timeline-dot">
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

                            {/* 5. RESOLUTION INFORMATION & RATING */}
                            <div className="view-complaints-modal-two-col">
                                <section className="view-complaints-modal-section">
                                    <h3>Resolution Information</h3>
                                    <div className="view-complaints-detail-grid compact">
                                        <div className="full-span">
                                            <small>Resolution Note</small>
                                            <strong>{selectedComplaint.resolution_note || "No resolution note yet"}</strong>
                                        </div>
                                        <div>
                                            <small>Resolution Marked At</small>
                                            <strong>{formatDateTime(selectedComplaint.resolution_marked_at, "Not Marked")}</strong>
                                        </div>
                                        <div>
                                            <small>OTP Verification</small>
                                            <strong>
                                                {selectedComplaint.otp_verified === "Yes"
                                                    ? `Verified (${selectedComplaint.otp_recipient_type || "Recipient"})`
                                                    : "Verification Pending"}
                                            </strong>
                                        </div>
                                        <div>
                                            <small>Verified Date &amp; Time</small>
                                            <strong>{formatDateTime(selectedComplaint.otp_verified_at, "Pending")}</strong>
                                        </div>
                                        <div>
                                            <small>Closed Date &amp; Time</small>
                                            <strong>{formatDateTime(selectedComplaint.closed_at, "Not Closed")}</strong>
                                        </div>
                                    </div>
                                </section>

                                {selectedComplaint.rating !== null && selectedComplaint.rating !== undefined && (
                                    <section className="view-complaints-modal-section">
                                        <h3>Student Rating &amp; Feedback</h3>
                                        <div className="view-complaints-rating-box">
                                            <div className="view-complaints-stars" aria-label={`Rated ${selectedComplaint.rating} out of 5`}>
                                                {"★".repeat(Math.max(0, Math.min(5, selectedComplaint.rating)))}
                                                {"☆".repeat(Math.max(0, 5 - Math.min(5, selectedComplaint.rating)))}
                                                <span>{selectedComplaint.rating} / 5</span>
                                            </div>
                                            <p>{selectedComplaint.rating_feedback || "No written feedback provided."}</p>
                                            <small>Submitted on {formatDateTime(selectedComplaint.rated_at)}</small>
                                        </div>
                                    </section>
                                )}
                            </div>
                        </div>

                        <div className="view-complaints-modal-footer">
                            <span className="view-complaints-readonly-badge">
                                <ComplaintIcon name="lock" size={13} />
                                <span>Read-Only Monitoring</span>
                            </span>
                            <button
                                type="button"
                                className="view-complaints-modal-close-btn"
                                onClick={closeDetailsModal}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ViewComplaints;
