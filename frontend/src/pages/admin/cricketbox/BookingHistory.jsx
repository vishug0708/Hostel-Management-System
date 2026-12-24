import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./BookingHistory.css";

const API_URL =
    API_ORIGIN;

function HistoryIcon({ name, size = 18 }) {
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
        case "calendar":
            return (
                <svg {...props}>
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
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
        case "search":
            return (
                <svg {...props}>
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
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

export default function BookingHistory() {
    const navigate = useNavigate();

    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        const adminData = localStorage.getItem("admin");

        if (!token || !adminData) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const fetchBookingHistory = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_URL}/api/admin/cricket-bookings/history`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Failed to fetch booking history."
                    );
                }

                if (!cancelled) {
                    setBookings(data.bookings || []);
                }
            } catch (err) {
                console.error("Admin Booking History Error:", err);
                if (!cancelled) {
                    setError(
                        err.message || "Unable to load cricket booking history."
                    );
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(fetchBookingHistory);

        return () => {
            cancelled = true;
        };
    }, [navigate]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const filteredBookings = useMemo(() => {
        const query = search.trim().toLowerCase();

        return bookings.filter((b) => {
            const matchesSearch =
                !query ||
                String(b.booking_id || b.id)
                    .toLowerCase()
                    .includes(query) ||
                String(b.student_name || "")
                    .toLowerCase()
                    .includes(query) ||
                String(b.student_email || "")
                    .toLowerCase()
                    .includes(query) ||
                String(b.ground_name || "")
                    .toLowerCase()
                    .includes(query);

            const matchesStatus =
                statusFilter === "All" ||
                String(b.booking_status || "").toLowerCase() ===
                    statusFilter.toLowerCase();

            return matchesSearch && matchesStatus;
        });
    }, [bookings, search, statusFilter]);

    const totalBookings = bookings.length;
    const confirmedBookings = bookings.filter(
        (b) => String(b.booking_status || "").toLowerCase() === "confirmed"
    ).length;
    const pendingBookings = bookings.filter(
        (b) =>
            String(b.booking_status || "").toLowerCase() === "pending approval"
    ).length;
    const completedBookings = bookings.filter(
        (b) => String(b.booking_status || "").toLowerCase() === "completed"
    ).length;

    const formatDate = (dateValue) => {
        if (!dateValue) return "—";
        const date = new Date(dateValue);
        if (Number.isNaN(date.getTime())) return String(dateValue);
        return date.toLocaleDateString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    };

    const formatTime = (timeString) => {
        if (!timeString) return "";
        const [hourStr, minuteStr] = String(timeString).split(":");
        const hour = Number(hourStr);
        if (Number.isNaN(hour)) return String(timeString);
        const period = hour >= 12 ? "PM" : "AM";
        const displayHour = hour % 12 === 0 ? 12 : hour % 12;
        return `${displayHour}:${minuteStr || "00"} ${period}`;
    };

    const getBookingStatusClass = (status) => {
        const value = String(status || "").toLowerCase();
        if (value === "confirmed") return "status-confirmed";
        if (value === "pending approval") return "status-pending";
        if (value === "rejected") return "status-rejected";
        if (value === "completed") return "status-completed";
        return "status-default";
    };

    const getPaymentStatusClass = (status) => {
        const value = String(status || "").toLowerCase();
        if (value === "paid") return "payment-paid";
        if (value === "pending") return "payment-pending";
        return "payment-default";
    };

    return (
        <div className="booking-history-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="booking-history-main">
                <header className="booking-history-header">
                    <div className="booking-history-header-text">
                        <h1>Booking History</h1>
                        <p>
                            View all student cricket box reservations and
                            payment statuses.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="booking-history-back"
                        onClick={() => navigate("/admin/cricket-box")}
                    >
                        <HistoryIcon name="arrow-left" size={16} />
                        <span>Back to Grounds</span>
                    </button>
                </header>

                <section className="booking-history-stats">
                    <div className="booking-history-stat-card">
                        <div className="booking-history-stat-icon total-icon">
                            <HistoryIcon name="calendar" size={20} />
                        </div>
                        <div className="booking-history-stat-body">
                            <span>TOTAL BOOKINGS</span>
                            <strong>{loading ? "—" : totalBookings}</strong>
                        </div>
                    </div>

                    <div className="booking-history-stat-card">
                        <div className="booking-history-stat-icon confirmed-icon">
                            <HistoryIcon name="check-circle" size={20} />
                        </div>
                        <div className="booking-history-stat-body">
                            <span>CONFIRMED</span>
                            <strong>{loading ? "—" : confirmedBookings}</strong>
                        </div>
                    </div>

                    <div className="booking-history-stat-card">
                        <div className="booking-history-stat-icon pending-icon">
                            <HistoryIcon name="clock" size={20} />
                        </div>
                        <div className="booking-history-stat-body">
                            <span>PENDING</span>
                            <strong>{loading ? "—" : pendingBookings}</strong>
                        </div>
                    </div>

                    <div className="booking-history-stat-card">
                        <div className="booking-history-stat-icon completed-icon">
                            <HistoryIcon name="award" size={20} />
                        </div>
                        <div className="booking-history-stat-body">
                            <span>COMPLETED</span>
                            <strong>{loading ? "—" : completedBookings}</strong>
                        </div>
                    </div>
                </section>

                <section className="booking-history-toolbar">
                    <div className="booking-history-search">
                        <span className="booking-history-search-icon">
                            <HistoryIcon name="search" size={16} />
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search student, ground or booking ID..."
                        />
                    </div>

                    <select
                        className="booking-history-filter"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        aria-label="Filter by booking status"
                    >
                        <option value="All">All Status</option>
                        <option value="Pending Approval">
                            Pending Approval
                        </option>
                        <option value="Confirmed">Confirmed</option>
                        <option value="Rejected">Rejected</option>
                        <option value="Completed">Completed</option>
                    </select>
                </section>

                {error && (
                    <div className="booking-history-error" role="alert">
                        <div className="booking-history-error-left">
                            <HistoryIcon name="alert" size={18} />
                            <span>{error}</span>
                        </div>
                        <button
                            type="button"
                            onClick={() => setError("")}
                            aria-label="Dismiss error"
                        >
                            ×
                        </button>
                    </div>
                )}

                <section className="booking-history-table-card">
                    <div className="booking-history-table-header">
                        <h2>Booking Records</h2>
                        <span>
                            {loading
                                ? "Loading..."
                                : `${filteredBookings.length} records found`}
                        </span>
                    </div>

                    {loading ? (
                        <div
                            className="booking-history-inline-loading"
                            role="status"
                        >
                            Loading booking records...
                        </div>
                    ) : filteredBookings.length === 0 ? (
                        <div className="booking-history-empty">
                            <div className="booking-history-empty-icon">
                                <HistoryIcon name="inbox" size={26} />
                            </div>
                            <h3>No Booking Records</h3>
                            <p>
                                No cricket box bookings match your current
                                search or status filter.
                            </p>
                        </div>
                    ) : (
                        <div className="booking-history-table-wrapper">
                            <table className="booking-history-table">
                                <thead>
                                    <tr>
                                        <th>Booking ID</th>
                                        <th>Student</th>
                                        <th>Ground</th>
                                        <th>Booking Schedule</th>
                                        <th>Amount</th>
                                        <th>Payment</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredBookings.map((booking) => (
                                        <tr key={booking.id}>
                                            <td>
                                                <strong className="booking-history-id">
                                                    #
                                                    {booking.booking_id ||
                                                        booking.id}
                                                </strong>
                                            </td>

                                            <td>
                                                <div className="booking-history-student">
                                                    <div className="booking-history-student-avatar">
                                                        {String(
                                                            booking.student_name ||
                                                                "S"
                                                        )
                                                            .charAt(0)
                                                            .toUpperCase()}
                                                    </div>
                                                    <div className="booking-history-student-meta">
                                                        <strong>
                                                            {booking.student_name ||
                                                                "Unknown Student"}
                                                        </strong>
                                                        <span>
                                                            {booking.student_email ||
                                                                "—"}
                                                        </span>
                                                    </div>
                                                </div>
                                            </td>

                                            <td>
                                                <span className="booking-history-ground">
                                                    {booking.ground_name ||
                                                        "Unknown Ground"}
                                                </span>
                                            </td>

                                            <td>
                                                <div className="booking-history-schedule">
                                                    <span className="booking-history-schedule-date">
                                                        {formatDate(
                                                            booking.booking_date
                                                        )}
                                                    </span>
                                                    <span className="booking-history-schedule-time">
                                                        {formatTime(
                                                            booking.start_time
                                                        )}
                                                        {" - "}
                                                        {formatTime(
                                                            booking.end_time
                                                        )}
                                                    </span>
                                                </div>
                                            </td>

                                            <td>
                                                <strong className="booking-history-amount">
                                                    ₹
                                                    {Number(
                                                        booking.total_amount ||
                                                            0
                                                    ).toLocaleString("en-IN")}
                                                </strong>
                                            </td>

                                            <td>
                                                <span
                                                    className={`booking-history-badge ${getPaymentStatusClass(
                                                        booking.payment_status
                                                    )}`}
                                                >
                                                    {booking.payment_status ||
                                                        "Pending"}
                                                </span>
                                            </td>

                                            <td>
                                                <span
                                                    className={`booking-history-badge ${getBookingStatusClass(
                                                        booking.booking_status
                                                    )}`}
                                                >
                                                    {booking.booking_status ||
                                                        "Unknown"}
                                                </span>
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
