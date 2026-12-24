import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
    clearStudentSession,
    getStoredStudent,
    getStudentToken
} from "../../components/student/studentPortalUtils";
import {
    formatCricketDateIST,
    formatCricketSlotRange,
    formatCurrencyINR
} from "../../components/cricketPortalUtils";
import "./MyCricketBookings.css";

const API_URL = API_ORIGIN;

function CricketBookingsIcon({ name }) {
    const props = {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.9",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "plus":
            return (
                <svg {...props}>
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
            );
        case "eye":
            return (
                <svg {...props}>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                </svg>
            );
        case "alert":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        default:
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8.5 5.5c2 2.5 2 10.5 0 13" />
                    <path d="M15.5 5.5c-2 2.5-2 10.5 0 13" />
                </svg>
            );
    }
}

const getPaymentBadgeClass = (paymentStatus) => {
    const v = String(paymentStatus || "").toLowerCase();
    if (v === "paid") return "cb-badge cb-badge-paid";
    if (v === "failed") return "cb-badge cb-badge-danger";
    if (v.includes("refund")) return "cb-badge cb-badge-muted";
    return "cb-badge cb-badge-pending";
};

const getBookingDisplayStatus = (booking) => {
    const qrState = String(booking.qr_state || "").toUpperCase();
    if (qrState === "USED" || booking.is_verified) {
        return { label: "Verified", className: "cb-badge cb-badge-verified" };
    }
    if (qrState === "EXPIRED" || booking.is_expired) {
        return { label: "Expired", className: "cb-badge cb-badge-expired" };
    }
    const raw = String(booking.display_status || booking.booking_status || "Pending Approval");
    const lower = raw.toLowerCase();
    if (lower.includes("reject") || lower.includes("cancel") || lower.includes("revok")) {
        return { label: raw, className: "cb-badge cb-badge-danger" };
    }
    if (lower.includes("confirm")) {
        return { label: "Confirmed", className: "cb-badge cb-badge-confirmed" };
    }
    return { label: raw, className: "cb-badge cb-badge-pending" };
};

function MyCricketBookings() {
    const navigate = useNavigate();

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [student] = useState(() => getStoredStudent());
    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchBookings = useCallback(async (showSpinner = false) => {
        const token = getStudentToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        try {
            if (showSpinner) setLoading(true);
            setError("");

            const response = await fetch(`${API_URL}/api/student/cricket/bookings`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (response.status === 401 || response.status === 403) {
                clearStudentSession();
                navigate("/student/login", { replace: true });
                return;
            }

            const contentType = response.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(`Unexpected response from server (HTTP ${response.status}).`);
            }

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to load cricket bookings.");
            }

            const list = Array.isArray(data.bookings) ? data.bookings : [];
            setBookings(list);
        } catch (err) {
            setError(err.message || "Unable to load cricket bookings.");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        const initTimer = setTimeout(() => fetchBookings(true), 0);
        const intervalId = setInterval(() => fetchBookings(false), 15000);
        const onFocus = () => fetchBookings(false);
        window.addEventListener("focus", onFocus);
        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
            window.removeEventListener("focus", onFocus);
        };
    }, [fetchBookings]);

    const handleLogout = () => {
        clearStudentSession();
        navigate("/student/login", { replace: true });
    };

    return (
        <div className="mycricketbookings-page">
            <StudentSidebar
                mobileOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                onLogout={handleLogout}
            />

            <div className="mycricketbookings-main">
                <StudentMobileHeader
                    mobileOpen={sidebarOpen}
                    onMenuClick={() => setSidebarOpen((prev) => !prev)}
                    student={student}
                />

                <header className="mycricketbookings-topbar">
                    <div className="mycricketbookings-heading">
                        <span className="mycricketbookings-eyebrow">CRICKET FACILITIES</span>
                        <h1>My Cricket Bookings</h1>
                        <p>View, manage and track your hostel cricket box reservations.</p>
                    </div>

                    <div className="mycricketbookings-desktop-actions">
                        <StudentHeaderActions student={student} />
                    </div>
                </header>

                <main className="mycricketbookings-content">
                    {error && (
                        <div className="mycricketbookings-error" role="alert">
                            <CricketBookingsIcon name="alert" />
                            <span>{error}</span>
                        </div>
                    )}

                    <section className="mycricketbookings-table-card">
                        <div className="mycricketbookings-table-header">
                            <div className="mycricketbookings-table-title">
                                <h3>Booking History</h3>
                                <span>
                                    {bookings.length} booking{bookings.length !== 1 ? "s" : ""}
                                </span>
                            </div>

                            <button
                                type="button"
                                className="new-cricket-booking"
                                onClick={() => navigate("/student/cricketbox")}
                            >
                                <CricketBookingsIcon name="plus" />
                                <span>New Booking</span>
                            </button>
                        </div>

                        {loading ? (
                            <div className="mycricketbookings-loading">
                                <div className="booking-spinner" />
                                <span>Loading your cricket bookings...</span>
                            </div>
                        ) : bookings.length === 0 ? (
                            <div className="mycricketbookings-empty">
                                <div className="empty-cricket-icon">
                                    <CricketBookingsIcon name="cricket" />
                                </div>
                                <h3>No Cricket Bookings</h3>
                                <p>You have not reserved any cricket box slot yet.</p>
                                <button
                                    type="button"
                                    className="new-cricket-booking"
                                    onClick={() => navigate("/student/cricketbox")}
                                >
                                    <CricketBookingsIcon name="plus" />
                                    <span>Book Cricket Box</span>
                                </button>
                            </div>
                        ) : (
                            <div className="mycricketbookings-table-wrapper">
                                <table className="mycricketbookings-table">
                                    <thead>
                                        <tr>
                                            <th>No.</th>
                                            <th>Ground</th>
                                            <th>Booking Date</th>
                                            <th>Time Slot</th>
                                            <th>Amount</th>
                                            <th>Payment</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {bookings.map((booking, index) => {
                                            const rowNo =
                                                Number(booking.booking_number) ||
                                                bookings.length - index;
                                            const statusInfo = getBookingDisplayStatus(booking);
                                            const isVerified =
                                                String(booking.qr_state || "").toUpperCase() === "USED" ||
                                                Boolean(booking.is_verified);

                                            return (
                                                <tr key={booking.id}>
                                                    <td>
                                                        <strong className="booking-seq-no">
                                                            {rowNo}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <div className="ground-cell">
                                                            <strong className="ground-name">
                                                                {booking.ground_name || "Cricket Ground"}
                                                            </strong>
                                                            {(booking.location || booking.ground_location) && (
                                                                <span className="ground-loc-sub">
                                                                    {booking.location || booking.ground_location}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="cb-nowrap">
                                                        {formatCricketDateIST(
                                                            booking.booking_date,
                                                            "Date unavailable"
                                                        )}
                                                    </td>
                                                    <td>
                                                        <span className="time-slot">
                                                            {booking.time_slot_label ||
                                                                formatCricketSlotRange(
                                                                    booking.start_time,
                                                                    booking.end_time
                                                                )}
                                                        </span>
                                                    </td>
                                                    <td className="cb-nowrap">
                                                        <strong>
                                                            {formatCurrencyINR(booking.total_amount)}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <span
                                                            className={getPaymentBadgeClass(
                                                                booking.payment_status
                                                            )}
                                                        >
                                                            {booking.payment_status || "Pending"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <span className={statusInfo.className}>
                                                            {statusInfo.label}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className={`view-booking-btn${
                                                                isVerified ? " disabled" : ""
                                                            }`}
                                                            disabled={isVerified}
                                                            aria-disabled={isVerified}
                                                            title={
                                                                isVerified
                                                                    ? "Booking already verified"
                                                                    : "View booking details"
                                                            }
                                                            onClick={
                                                                isVerified
                                                                    ? undefined
                                                                    : () =>
                                                                          navigate(
                                                                              `/student/cricket-box/bookings/${booking.id}`
                                                                          )
                                                            }
                                                        >
                                                            <CricketBookingsIcon name="eye" />
                                                            <span>View</span>
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </main>
            </div>
        </div>
    );
}

export default MyCricketBookings;
