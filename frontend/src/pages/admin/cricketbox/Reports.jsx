import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./Reports.css";

const API_URL =
    API_ORIGIN;

const DEFAULT_FILTERS = {
    from_date: "",
    to_date: "",
    ground_id: "",
    status: ""
};

const EMPTY_SUMMARY = {
    totalBookings: 0,
    confirmedBookings: 0,
    pendingBookings: 0,
    completedBookings: 0,
    totalRevenue: 0,
    paidRevenue: 0
};

function ReportIcon({ name, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.9,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "arrow-left":
            return (
                <svg {...props}>
                    <path d="M19 12H5" />
                    <path d="m12 19-7-7 7-7" />
                </svg>
            );
        case "search":
            return (
                <svg {...props}>
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
            );
        case "rotate-ccw":
            return (
                <svg {...props}>
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                </svg>
            );
        case "clipboard":
            return (
                <svg {...props}>
                    <rect x="8" y="2" width="8" height="4" rx="1" ry="1" />
                    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
                    <path d="M12 11h4" />
                    <path d="M12 16h4" />
                    <path d="M8 11h.01" />
                    <path d="M8 16h.01" />
                </svg>
            );
        case "check-circle":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                </svg>
            );
        case "clock":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                </svg>
            );
        case "award":
            return (
                <svg {...props}>
                    <circle cx="12" cy="8" r="6" />
                    <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
                </svg>
            );
        case "indian-rupee":
            return (
                <svg {...props}>
                    <path d="M6 3h12" />
                    <path d="M6 8h12" />
                    <path d="m6 13 8.5 8" />
                    <path d="M6 13h3" />
                    <path d="M9 13c6.667 0 6.667-10 0-10" />
                </svg>
            );
        case "wallet":
            return (
                <svg {...props}>
                    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                </svg>
            );
        case "alert":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        case "inbox":
            return (
                <svg {...props}>
                    <polyline points="22 12 16 12 14 15 10 15 8 12 2 12" />
                    <path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
                </svg>
            );
        default:
            return null;
    }
}

export default function Reports() {
    const navigate = useNavigate();

    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [appliedFilters, setAppliedFilters] = useState(DEFAULT_FILTERS);

    const [report, setReport] = useState({
        summary: EMPTY_SUMMARY,
        groundReport: [],
        dailyReport: [],
        grounds: []
    });

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const abortControllerRef = useRef(null);
    const requestIdRef = useRef(0);

    const fetchReport = useCallback(
        async (activeFilters) => {
            const token = localStorage.getItem("adminToken");
            const adminData = localStorage.getItem("admin");

            if (!token || !adminData) {
                navigate("/admin/login", { replace: true });
                return;
            }

            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }

            const controller = new AbortController();
            abortControllerRef.current = controller;
            const currentRequestId = ++requestIdRef.current;

            try {
                setLoading(true);
                setError("");

                const params = new URLSearchParams();
                if (activeFilters.from_date) {
                    params.append("from_date", activeFilters.from_date);
                }
                if (activeFilters.to_date) {
                    params.append("to_date", activeFilters.to_date);
                }
                if (activeFilters.ground_id) {
                    params.append("ground_id", activeFilters.ground_id);
                }
                if (activeFilters.status) {
                    params.append("status", activeFilters.status);
                }

                const queryString = params.toString();
                const url = queryString
                    ? `${API_URL}/api/admin/cricket-reports?${queryString}`
                    : `${API_URL}/api/admin/cricket-reports`;

                const response = await fetch(url, {
                    headers: {
                        Authorization: `Bearer ${token}`
                    },
                    signal: controller.signal
                });

                if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Failed to fetch cricket box report."
                    );
                }

                if (currentRequestId !== requestIdRef.current) {
                    return;
                }

                setReport({
                    summary: data.summary || EMPTY_SUMMARY,
                    groundReport: Array.isArray(data.groundReport)
                        ? data.groundReport
                        : [],
                    dailyReport: Array.isArray(data.dailyReport)
                        ? data.dailyReport
                        : [],
                    grounds: Array.isArray(data.grounds) ? data.grounds : []
                });
            } catch (err) {
                if (err.name === "AbortError") {
                    return;
                }
                if (currentRequestId !== requestIdRef.current) {
                    return;
                }
                console.error("Admin Cricket Report Error:", err);
                setError(
                    err.message || "Unable to load cricket box reports."
                );
            } finally {
                if (currentRequestId === requestIdRef.current) {
                    setLoading(false);
                }
            }
        },
        [navigate]
    );

    useEffect(() => {
        Promise.resolve().then(() => {
            fetchReport(DEFAULT_FILTERS);
        });

        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchReport]);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const handleApply = (e) => {
        e.preventDefault();
        if (
            filters.from_date &&
            filters.to_date &&
            filters.from_date > filters.to_date
        ) {
            setError("From Date cannot be later than To Date.");
            return;
        }
        setAppliedFilters(filters);
        fetchReport(filters);
    };

    const handleReset = () => {
        setFilters(DEFAULT_FILTERS);
        setAppliedFilters(DEFAULT_FILTERS);
        fetchReport(DEFAULT_FILTERS);
    };

    const handleRetry = () => {
        fetchReport(appliedFilters);
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const formatCurrency = (amount) =>
        `₹${Number(amount || 0).toLocaleString("en-IN")}`;

    const formatBookingDate = (value) => {
        if (!value) return "—";
        const date = new Date(value);
        if (Number.isNaN(date.getTime())) return String(value);
        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    const showCardPlaceholders = loading || Boolean(error);
    const hasBookings = Number(report.summary.totalBookings || 0) > 0;

    return (
        <div className="cricket-reports-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="cricket-reports-main">
                <header className="cricket-reports-header">
                    <div className="cricket-reports-header-text">
                        <h1>Cricket Box Reports</h1>
                        <p>
                            Analyze ground performance, booking breakdowns and
                            revenue collections.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="cricket-reports-back"
                        onClick={() => navigate("/admin/cricket-box")}
                    >
                        <ReportIcon name="arrow-left" size={16} />
                        <span>Back to Grounds</span>
                    </button>
                </header>

                <section className="cricket-reports-filter-card">
                    <form
                        className="cricket-reports-filter-form"
                        onSubmit={handleApply}
                    >
                        <div className="cricket-reports-filter-grid">
                            <div className="cricket-reports-field">
                                <label htmlFor="report-from-date">
                                    From Date
                                </label>
                                <input
                                    id="report-from-date"
                                    type="date"
                                    name="from_date"
                                    value={filters.from_date}
                                    onChange={handleFilterChange}
                                />
                            </div>

                            <div className="cricket-reports-field">
                                <label htmlFor="report-to-date">To Date</label>
                                <input
                                    id="report-to-date"
                                    type="date"
                                    name="to_date"
                                    value={filters.to_date}
                                    onChange={handleFilterChange}
                                />
                            </div>

                            <div className="cricket-reports-field">
                                <label htmlFor="report-ground-id">
                                    Ground
                                </label>
                                <select
                                    id="report-ground-id"
                                    name="ground_id"
                                    value={filters.ground_id}
                                    onChange={handleFilterChange}
                                >
                                    <option value="">All Grounds</option>
                                    {report.grounds.map((ground) => (
                                        <option
                                            key={ground.id}
                                            value={ground.id}
                                        >
                                            {ground.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="cricket-reports-field">
                                <label htmlFor="report-status">
                                    Booking Status
                                </label>
                                <select
                                    id="report-status"
                                    name="status"
                                    value={filters.status}
                                    onChange={handleFilterChange}
                                >
                                    <option value="">All Status</option>
                                    <option value="Pending Approval">
                                        Pending Approval
                                    </option>
                                    <option value="Confirmed">Confirmed</option>
                                    <option value="Completed">Completed</option>
                                    <option value="Rejected">Rejected</option>
                                </select>
                            </div>
                        </div>

                        <div className="cricket-reports-filter-actions">
                            <button
                                type="submit"
                                className="report-apply-btn"
                                disabled={loading}
                            >
                                <ReportIcon name="search" size={15} />
                                <span>Apply Filters</span>
                            </button>

                            <button
                                type="button"
                                className="report-reset-btn"
                                onClick={handleReset}
                                disabled={loading}
                            >
                                <ReportIcon name="rotate-ccw" size={15} />
                                <span>Reset</span>
                            </button>
                        </div>
                    </form>
                </section>

                {error && (
                    <div className="cricket-reports-error" role="alert">
                        <div className="cricket-reports-error-left">
                            <ReportIcon name="alert" size={18} />
                            <span>{error}</span>
                        </div>
                        <button type="button" onClick={handleRetry}>
                            Retry
                        </button>
                    </div>
                )}

                <section className="cricket-reports-summary">
                    <div className="report-card">
                        <div className="report-card-icon teal">
                            <ReportIcon name="clipboard" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>TOTAL BOOKINGS</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : report.summary.totalBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon green">
                            <ReportIcon name="check-circle" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>CONFIRMED</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : report.summary.confirmedBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon amber">
                            <ReportIcon name="clock" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>PENDING</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : report.summary.pendingBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon blue">
                            <ReportIcon name="award" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>COMPLETED</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : report.summary.completedBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon green">
                            <ReportIcon name="indian-rupee" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>TOTAL REVENUE</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : formatCurrency(
                                          report.summary.totalRevenue
                                      )}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon teal">
                            <ReportIcon name="wallet" size={20} />
                        </div>
                        <div className="report-card-body">
                            <span>PAID REVENUE</span>
                            <strong>
                                {showCardPlaceholders
                                    ? "—"
                                    : formatCurrency(
                                          report.summary.paidRevenue
                                      )}
                            </strong>
                        </div>
                    </div>
                </section>

                <section className="cricket-report-panel">
                    <div className="cricket-report-panel-header">
                        <h2>Ground-wise Booking Report</h2>
                        <span>
                            {loading
                                ? "Loading..."
                                : `${report.groundReport.length} grounds`}
                        </span>
                    </div>

                    {loading ? (
                        <div
                            className="cricket-report-loading"
                            role="status"
                        >
                            Loading ground-wise report...
                        </div>
                    ) : error ? (
                        <div className="cricket-report-empty compact">
                            <div className="cricket-report-empty-icon">
                                <ReportIcon name="alert" size={22} />
                            </div>
                            <p>
                                Unable to load ground-wise report. Please retry
                                above.
                            </p>
                        </div>
                    ) : !hasBookings || report.groundReport.length === 0 ? (
                        <div className="cricket-report-empty">
                            <div className="cricket-report-empty-icon">
                                <ReportIcon name="inbox" size={24} />
                            </div>
                            <h3>No Booking Data</h3>
                            <p>No bookings found for the selected filters.</p>
                        </div>
                    ) : (
                        <div className="cricket-report-table-wrapper">
                            <table className="cricket-report-table">
                                <thead>
                                    <tr>
                                        <th>Ground</th>
                                        <th>Bookings</th>
                                        <th>Booking Breakdown</th>
                                        <th>Revenue</th>
                                        <th>Paid Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.groundReport.map((ground) => (
                                        <tr key={ground.ground_id}>
                                            <td>
                                                <div className="report-ground-cell">
                                                    <strong>
                                                        {ground.ground_name}
                                                    </strong>
                                                    <span>
                                                        {ground.location ||
                                                            "Location not available"}
                                                    </span>
                                                </div>
                                            </td>
                                            <td>
                                                <strong className="report-count">
                                                    {ground.total_bookings}
                                                </strong>
                                            </td>
                                            <td>
                                                <div className="report-breakdown">
                                                    <span className="breakdown-chip is-confirmed">
                                                        Confirmed:{" "}
                                                        {
                                                            ground.confirmed_bookings
                                                        }
                                                    </span>
                                                    <span className="breakdown-chip is-pending">
                                                        Pending:{" "}
                                                        {
                                                            ground.pending_bookings
                                                        }
                                                    </span>
                                                    <span className="breakdown-chip is-completed">
                                                        Completed:{" "}
                                                        {
                                                            ground.completed_bookings
                                                        }
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="total-revenue-text">
                                                {formatCurrency(
                                                    ground.total_revenue
                                                )}
                                            </td>
                                            <td className="revenue-text">
                                                {formatCurrency(
                                                    ground.paid_revenue
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <section className="cricket-report-panel">
                    <div className="cricket-report-panel-header">
                        <h2>Daily Booking Report</h2>
                        <span>
                            {loading
                                ? "Loading..."
                                : `${report.dailyReport.length} days`}
                        </span>
                    </div>

                    {loading ? (
                        <div
                            className="cricket-report-loading"
                            role="status"
                        >
                            Loading daily booking report...
                        </div>
                    ) : error ? (
                        <div className="cricket-report-empty compact">
                            <div className="cricket-report-empty-icon">
                                <ReportIcon name="alert" size={22} />
                            </div>
                            <p>
                                Unable to load daily booking report. Please
                                retry above.
                            </p>
                        </div>
                    ) : report.dailyReport.length === 0 ? (
                        <div className="cricket-report-empty compact">
                            <div className="cricket-report-empty-icon">
                                <ReportIcon name="inbox" size={22} />
                            </div>
                            <p>No bookings found for the selected filters.</p>
                        </div>
                    ) : (
                        <div className="cricket-report-table-wrapper">
                            <table className="cricket-report-table">
                                <thead>
                                    <tr>
                                        <th>Booking Date</th>
                                        <th>Bookings</th>
                                        <th>Booking Breakdown</th>
                                        <th>Revenue</th>
                                        <th>Paid Revenue</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {report.dailyReport.map((day) => (
                                        <tr key={day.booking_date}>
                                            <td>
                                                <strong className="report-date">
                                                    {formatBookingDate(
                                                        day.booking_date
                                                    )}
                                                </strong>
                                            </td>
                                            <td>
                                                <strong className="report-count">
                                                    {day.total_bookings}
                                                </strong>
                                            </td>
                                            <td>
                                                <div className="report-breakdown">
                                                    <span className="breakdown-chip is-confirmed">
                                                        Confirmed:{" "}
                                                        {day.confirmed_bookings}
                                                    </span>
                                                    <span className="breakdown-chip is-pending">
                                                        Pending:{" "}
                                                        {day.pending_bookings}
                                                    </span>
                                                    <span className="breakdown-chip is-completed">
                                                        Completed:{" "}
                                                        {day.completed_bookings}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="total-revenue-text">
                                                {formatCurrency(
                                                    day.total_revenue
                                                )}
                                            </td>
                                            <td className="revenue-text">
                                                {formatCurrency(
                                                    day.paid_revenue
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
}
