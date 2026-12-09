import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./Reports.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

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
    rejectedBookings: 0,
    totalRevenue: 0,
    paidRevenue: 0
};

const getAdminPhotoUrl = (photo) => {
    if (!photo) return "";
    const value = String(photo).trim();
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) return value;
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
    return `${API_URL}/uploads/admins/${normalized}`;
};

const formatCurrency = (value) => {
    return `₹${Number(value || 0).toLocaleString("en-IN")}`;
};

const formatBookingDate = (value) => {
    const clean = String(value || "").trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
        return clean || "—";
    }
    const parsed = new Date(`${clean}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) {
        return clean;
    }
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

function Reports() {
    const navigate = useNavigate();
    const [admin] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem("admin") || "{}");
        } catch {
            return {};
        }
    });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const [report, setReport] = useState({
        summary: EMPTY_SUMMARY,
        groundReport: [],
        dailyReport: [],
        grounds: []
    });

    const [filters, setFilters] = useState(DEFAULT_FILTERS);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const appliedFiltersRef = useRef(DEFAULT_FILTERS);
    const requestIdRef = useRef(0);
    const abortControllerRef = useRef(null);

    const handleLogout = useCallback(() => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const fetchReports = useCallback(async (activeFilters) => {
        const nextFilters = activeFilters || DEFAULT_FILTERS;

        if (
            nextFilters.from_date &&
            nextFilters.to_date &&
            nextFilters.from_date > nextFilters.to_date
        ) {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
            requestIdRef.current += 1;
            setLoading(false);
            setError("From Date cannot be after To Date.");
            return;
        }

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const currentRequestId = ++requestIdRef.current;

        setLoading(true);
        setError("");

        try {
            const params = new URLSearchParams();
            if (nextFilters.from_date) params.append("from_date", nextFilters.from_date);
            if (nextFilters.to_date) params.append("to_date", nextFilters.to_date);
            if (nextFilters.ground_id) params.append("ground_id", nextFilters.ground_id);
            if (nextFilters.status) params.append("status", nextFilters.status);

            const queryString = params.toString();
            const endpoint = queryString
                ? `${API_URL}/api/admin/cricket-reports?${queryString}`
                : `${API_URL}/api/admin/cricket-reports`;

            const response = await fetch(endpoint, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            });

            if (response.status === 401) {
                handleLogout();
                return;
            }

            const rawText = await response.text();
            let data = {};
            try {
                data = rawText ? JSON.parse(rawText) : {};
            } catch {
                data = {};
            }

            if (currentRequestId !== requestIdRef.current) {
                return;
            }

            if (!response.ok || !data.success) {
                throw new Error(data.message || `Failed to fetch cricket reports (HTTP ${response.status}).`);
            }

            setReport((prev) => ({
                summary: { ...EMPTY_SUMMARY, ...(data.summary || {}) },
                groundReport: Array.isArray(data.groundReport) ? data.groundReport : [],
                dailyReport: Array.isArray(data.dailyReport) ? data.dailyReport : [],
                grounds: Array.isArray(data.grounds) ? data.grounds : prev.grounds
            }));
        } catch (err) {
            if (err.name === "AbortError") {
                return;
            }

            console.error("Cricket Reports Error:", err);
            if (currentRequestId === requestIdRef.current) {
                setError(err.message || "Cannot connect to backend server.");
            }
        } finally {
            if (currentRequestId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [handleLogout, navigate]);

    useEffect(() => {
        const timer = setTimeout(() => {
            appliedFiltersRef.current = DEFAULT_FILTERS;
            fetchReports(DEFAULT_FILTERS);
        }, 0);

        return () => {
            clearTimeout(timer);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchReports]);

    const handleFilterChange = (e) => {
        const { name, value } = e.target;
        setFilters((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const handleApply = (e) => {
        if (e) e.preventDefault();
        const nextFilters = { ...filters };
        appliedFiltersRef.current = nextFilters;
        fetchReports(nextFilters);
    };

    const handleReset = () => {
        setFilters(DEFAULT_FILTERS);
        appliedFiltersRef.current = DEFAULT_FILTERS;
        fetchReports(DEFAULT_FILTERS);
    };

    const handleRetry = () => {
        fetchReports(appliedFiltersRef.current);
    };

    const closeMobileMenu = () => {
        setMobileMenuOpen(false);
    };

    const showCardPlaceholders = loading || Boolean(error);
    const hasBookings = Number(report.summary.totalBookings || 0) > 0;

    return (
        <div className="cricket-reports-page">
            {/* SIDEBAR */}
            <AdminSidebar
                mobileOpen={mobileMenuOpen}
                onClose={closeMobileMenu}
                onLogout={handleLogout}
            />

            {/* MAIN */}
            <main className="cricket-reports-main">
                <div className="admin-mobile-header">
                    <div className="admin-mobile-left">
                        <button
                            type="button"
                            className="admin-mobile-menu-btn"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="admin-mobile-brand">
                            <div className="admin-mobile-brand-icon">🏠</div>
                            <div><strong>Hostel</strong><span>Admin Panel</span></div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="admin-mobile-profile-btn"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open profile"
                    >
                        {getAdminPhotoUrl(admin?.photo) ? <img src={getAdminPhotoUrl(admin?.photo)} alt="Admin" /> : "👤"}
                    </button>
                </div>

                {/* HEADER */}
                <header className="cricket-reports-header">
                    <div>
                        <span className="cricket-reports-eyebrow">
                            CRICKET BOX MANAGEMENT
                        </span>

                        <h1>Cricket Box Reports</h1>

                        <p>
                            Analyze bookings, revenue and ground performance.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="cricket-reports-back"
                        onClick={() => navigate("/admin/cricket-box")}
                    >
                        ← Back to Grounds
                    </button>

                    <div className="admin-page-user">
                        <button
                            type="button"
                            className="admin-page-user-button"
                            onClick={() => navigate("/admin/profile")}
                            aria-label="Open admin profile"
                        >
                            {getAdminPhotoUrl(admin?.photo) ? <img src={getAdminPhotoUrl(admin?.photo)} alt="Admin" /> : <span>👤</span>}
                        </button>
                    </div>
                </header>

                {/* FILTERS */}
                <section className="cricket-reports-filters">
                    <form onSubmit={handleApply}>
                        <div className="cricket-reports-filter-title">
                            <div>
                                <h3>Report Filters</h3>
                                <p>
                                    Select a date range, ground or booking status.
                                </p>
                            </div>
                        </div>

                        <div className="cricket-reports-filter-grid">
                            <div>
                                <label htmlFor="report-from-date">From Date</label>
                                <input
                                    id="report-from-date"
                                    type="date"
                                    name="from_date"
                                    value={filters.from_date}
                                    onChange={handleFilterChange}
                                />
                            </div>

                            <div>
                                <label htmlFor="report-to-date">To Date</label>
                                <input
                                    id="report-to-date"
                                    type="date"
                                    name="to_date"
                                    value={filters.to_date}
                                    onChange={handleFilterChange}
                                />
                            </div>

                            <div>
                                <label htmlFor="report-ground-id">Ground</label>
                                <select
                                    id="report-ground-id"
                                    name="ground_id"
                                    value={filters.ground_id}
                                    onChange={handleFilterChange}
                                >
                                    <option value="">All Grounds</option>
                                    {report.grounds.map((ground) => (
                                        <option key={ground.id} value={ground.id}>
                                            {ground.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label htmlFor="report-status">Status</label>
                                <select
                                    id="report-status"
                                    name="status"
                                    value={filters.status}
                                    onChange={handleFilterChange}
                                >
                                    <option value="">All Status</option>
                                    <option value="Pending Approval">Pending Approval</option>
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
                                🔍 Apply Filters
                            </button>

                            <button
                                type="button"
                                className="report-reset-btn"
                                onClick={handleReset}
                                disabled={loading}
                            >
                                ↻ Reset
                            </button>
                        </div>
                    </form>
                </section>

                {/* ERROR */}
                {error && (
                    <div className="cricket-reports-error" role="alert">
                        <span>⚠️</span>
                        <p>{error}</p>
                        <button type="button" onClick={handleRetry}>
                            Retry
                        </button>
                    </div>
                )}

                {/* SUMMARY CARDS */}
                <section className="cricket-reports-summary">
                    <div className="report-card">
                        <div className="report-card-icon blue">📋</div>
                        <div>
                            <span>Total Bookings</span>
                            <strong>
                                {showCardPlaceholders ? "—" : report.summary.totalBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon green">✓</div>
                        <div>
                            <span>Confirmed</span>
                            <strong>
                                {showCardPlaceholders ? "—" : report.summary.confirmedBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon yellow">⏳</div>
                        <div>
                            <span>Pending</span>
                            <strong>
                                {showCardPlaceholders ? "—" : report.summary.pendingBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon purple">🏆</div>
                        <div>
                            <span>Completed</span>
                            <strong>
                                {showCardPlaceholders ? "—" : report.summary.completedBookings}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card revenue-card">
                        <div className="report-card-icon green">₹</div>
                        <div>
                            <span>Total Revenue</span>
                            <strong>
                                {showCardPlaceholders ? "—" : formatCurrency(report.summary.totalRevenue)}
                            </strong>
                        </div>
                    </div>

                    <div className="report-card">
                        <div className="report-card-icon teal">💳</div>
                        <div>
                            <span>Paid Revenue</span>
                            <strong>
                                {showCardPlaceholders ? "—" : formatCurrency(report.summary.paidRevenue)}
                            </strong>
                        </div>
                    </div>
                </section>

                {/* GROUND REPORT */}
                <section className="cricket-report-panel">
                    <div className="cricket-report-panel-header">
                        <div>
                            <span>GROUND PERFORMANCE</span>
                            <h2>Ground-wise Booking Report</h2>
                        </div>
                    </div>

                    {loading ? (
                        <div className="cricket-report-loading">
                            Loading report...
                        </div>
                    ) : error ? (
                        <div className="cricket-report-empty compact">
                            <div>⚠️</div>
                            <p>Unable to load ground-wise report. Please retry above.</p>
                        </div>
                    ) : !hasBookings || report.groundReport.length === 0 ? (
                        <div className="cricket-report-empty">
                            <div>🏏</div>
                            <h3>No Booking Data</h3>
                            <p>No bookings found for the selected filters.</p>
                        </div>
                    ) : (
                        <div className="cricket-report-table-wrapper">
                            <table className="cricket-report-table">
                                <thead>
                                    <tr>
                                        <th>Ground Name</th>
                                        <th>Total Bookings</th>
                                        <th>Confirmed Bookings</th>
                                        <th>Pending Bookings</th>
                                        <th>Completed Bookings</th>
                                        <th>Total Revenue</th>
                                        <th>Paid Revenue</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {report.groundReport.map((ground) => (
                                        <tr key={ground.ground_id}>
                                            <td>
                                                <div className="ground-name">
                                                    <span>🏏</span>
                                                    <div>
                                                        <strong>{ground.ground_name}</strong>
                                                        <small>
                                                            {ground.location || "Location not available"}
                                                        </small>
                                                    </div>
                                                </div>
                                            </td>
                                            <td>
                                                <strong>{ground.total_bookings}</strong>
                                            </td>
                                            <td>{ground.confirmed_bookings}</td>
                                            <td>{ground.pending_bookings}</td>
                                            <td>{ground.completed_bookings}</td>
                                            <td className="total-revenue-text">
                                                {formatCurrency(ground.total_revenue)}
                                            </td>
                                            <td className="revenue-text">
                                                {formatCurrency(ground.paid_revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {/* DAILY REPORT */}
                <section className="cricket-report-panel">
                    <div className="cricket-report-panel-header">
                        <div>
                            <span>BOOKING ACTIVITY</span>
                            <h2>Daily Booking Report</h2>
                        </div>
                    </div>

                    {loading ? (
                        <div className="cricket-report-loading">
                            Loading report...
                        </div>
                    ) : error ? (
                        <div className="cricket-report-empty compact">
                            <div>⚠️</div>
                            <p>Unable to load daily booking report. Please retry above.</p>
                        </div>
                    ) : report.dailyReport.length === 0 ? (
                        <div className="cricket-report-empty compact">
                            <div>📅</div>
                            <p>No bookings found for the selected filters.</p>
                        </div>
                    ) : (
                        <div className="cricket-report-table-wrapper">
                            <table className="cricket-report-table">
                                <thead>
                                    <tr>
                                        <th>Booking Date</th>
                                        <th>Total Bookings</th>
                                        <th>Confirmed Bookings</th>
                                        <th>Pending Bookings</th>
                                        <th>Completed Bookings</th>
                                        <th>Total Revenue</th>
                                        <th>Paid Revenue</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {report.dailyReport.map((day) => (
                                        <tr key={day.booking_date}>
                                            <td>
                                                <strong>{formatBookingDate(day.booking_date)}</strong>
                                            </td>
                                            <td>
                                                <strong>{day.total_bookings}</strong>
                                            </td>
                                            <td>{day.confirmed_bookings}</td>
                                            <td>{day.pending_bookings}</td>
                                            <td>{day.completed_bookings}</td>
                                            <td className="total-revenue-text">
                                                {formatCurrency(day.total_revenue)}
                                            </td>
                                            <td className="revenue-text">
                                                {formatCurrency(day.paid_revenue)}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <footer className="cricket-reports-footer">
                    <span>© 2026 Hostel Management System</span>
                    <span>Cricket Box Reports</span>
                </footer>
            </main>
        </div>
    );
}

export default Reports;
