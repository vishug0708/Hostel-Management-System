import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
    clearStudentSession,
    getStoredStudent,
    getStudentToken
} from "../../components/student/studentPortalUtils";
import {
    computeDurationLabelFrontend,
    formatCurrencyINR,
    formatCricketDateIST,
    formatCricketDateTimeIST,
    formatCricketSlotRange,
    formatCricketTime12h
} from "../../components/cricketPortalUtils";
import "./CricketBookingDetails.css";

const API_URL = API_ORIGIN;

function DetailsIcon({ name }) {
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
        case "arrow-left":
            return (
                <svg {...props}>
                    <line x1="19" y1="12" x2="5" y2="12" />
                    <polyline points="12 19 5 12 12 5" />
                </svg>
            );
        case "pin":
            return (
                <svg {...props}>
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                </svg>
            );
        case "calendar":
            return (
                <svg {...props}>
                    <rect x="3" y="4" width="18" height="17" rx="2" />
                    <line x1="8" y1="2" x2="8" y2="6" />
                    <line x1="16" y1="2" x2="16" y2="6" />
                    <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
            );
        case "card":
            return (
                <svg {...props}>
                    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
                    <line x1="2.5" y1="10" x2="21.5" y2="10" />
                    <line x1="7" y1="15" x2="11" y2="15" />
                </svg>
            );
        case "users":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            );
        case "phone":
            return (
                <svg {...props}>
                    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
            );
        case "info":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
            );
        case "qr":
            return (
                <svg {...props}>
                    <rect x="3" y="3" width="7" height="7" rx="1" />
                    <rect x="14" y="3" width="7" height="7" rx="1" />
                    <rect x="3" y="14" width="7" height="7" rx="1" />
                    <path d="M14 14h3v3h-3z" />
                    <path d="M17 17h4v4h-4z" />
                    <path d="M14 20h1" />
                </svg>
            );
        case "lock":
            return (
                <svg {...props}>
                    <rect x="5" y="11" width="14" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                </svg>
            );
        case "check-circle":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <polyline points="9 12.5 11.2 14.7 15.5 9.8" />
                </svg>
            );
        case "clock":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <polyline points="12 7 12 12 15 14" />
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

const getBadgeClass = (value) => {
    const k = String(value || "").toLowerCase();
    if (k === "verified" || k === "used") return "details-status details-status-teal";
    if (k.includes("confirm") || k === "paid" || k === "active") return "details-status details-status-success";
    if (k.includes("reject") || k.includes("cancel") || k.includes("fail") || k.includes("revok")) {
        return "details-status details-status-danger";
    }
    if (k.includes("expire")) return "details-status details-status-muted";
    return "details-status details-status-pending";
};

function CricketBookingDetails() {
    const navigate = useNavigate();
    const { id } = useParams();

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [student] = useState(() => getStoredStudent());
    const [booking, setBooking] = useState(null);
    const [players, setPlayers] = useState([]);
    const [qr, setQr] = useState(null);

    const [loading, setLoading] = useState(true);
    const [paymentLoading, setPaymentLoading] = useState(false);
    const [paymentMessage, setPaymentMessage] = useState("");
    const [loadError, setLoadError] = useState(null);
    const [actionError, setActionError] = useState("");
    const loadErrorRef = useRef(null);

    const setLoadErrorSynced = useCallback((errObj) => {
        loadErrorRef.current = errObj;
        setLoadError(errObj);
    }, []);

    const fetchBookingDetails = useCallback(async (showSpinner = false) => {
        const token = getStudentToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        try {
            if (showSpinner) setLoading(true);
            setLoadErrorSynced(null);

            const response = await fetch(`${API_URL}/api/student/cricket/bookings/${id}`, {
                headers: {
                    Authorization: `Bearer ${token}`
                }
            });

            if (response.status === 401) {
                clearStudentSession();
                navigate("/student/login", { replace: true });
                return;
            }

            const contentType = response.headers.get("content-type") || "";
            const isJson = contentType.includes("application/json");
            const data = isJson ? await response.json() : null;

            if (response.status === 404) {
                setBooking(null);
                setLoadErrorSynced({
                    kind: "not_found",
                    message: data?.message || "Booking Not Found."
                });
                return;
            }

            if (response.status === 403) {
                setBooking(null);
                setLoadErrorSynced({
                    kind: "forbidden",
                    message: data?.message || "Access Denied. You do not have permission to view this booking."
                });
                return;
            }

            if (!response.ok || !isJson || !data?.success) {
                setBooking(null);
                setLoadErrorSynced({
                    kind: "server",
                    message: "Unable to load booking details. Please try again."
                });
                return;
            }

            const bookingData = data.booking || data.data;
            setBooking(bookingData);
            setActionError("");
            setPlayers(
                Array.isArray(data.players)
                    ? data.players
                    : Array.isArray(bookingData?.players)
                    ? bookingData.players
                    : []
            );
            setQr(data.qr || null);
        } catch {
            setBooking(null);
            setLoadErrorSynced({
                kind: "network",
                message: "Connection error. Unable to reach the server. Please try again."
            });
        } finally {
            setLoading(false);
        }
    }, [id, navigate, setLoadErrorSynced]);

    useEffect(() => {
        const initTimer = setTimeout(() => fetchBookingDetails(true), 0);
        const intervalId = setInterval(() => {
            if (!loadErrorRef.current) {
                fetchBookingDetails(false);
            }
        }, 15000);
        const onFocus = () => {
            if (!loadErrorRef.current) {
                fetchBookingDetails(false);
            }
        };
        window.addEventListener("focus", onFocus);
        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
            window.removeEventListener("focus", onFocus);
        };
    }, [fetchBookingDetails]);

    const loadRazorpayScript = () =>
        new Promise((resolve) => {
            if (window.Razorpay) {
                resolve(true);
                return;
            }
            const existingScript = document.querySelector(
                'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
            );
            if (existingScript) {
                existingScript.addEventListener("load", () => resolve(true), { once: true });
                existingScript.addEventListener("error", () => resolve(false), { once: true });
                return;
            }
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.async = true;
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });

    const handlePayment = async () => {
        if (!booking || paymentLoading) return;

        const token = getStudentToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        setPaymentMessage("");
        setActionError("");

        if (booking.booking_status !== "Confirmed") {
            setActionError("Payment is available only after Rector approval.");
            return;
        }

        if (booking.payment_status === "Paid") {
            setPaymentMessage("This booking is already paid.");
            return;
        }

        try {
            setPaymentLoading(true);

            const orderResponse = await fetch(
                `${API_URL}/api/student/cricket/bookings/${id}/payment/order`,
                {
                    method: "POST",
                    headers: { Authorization: `Bearer ${token}` }
                }
            );

            const orderData = await orderResponse.json();
            if (!orderResponse.ok || !orderData.success) {
                throw new Error(orderData.message || "Unable to create Razorpay payment order.");
            }

            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded || !window.Razorpay) {
                throw new Error("Razorpay Checkout could not be loaded. Check your connection.");
            }

            const options = {
                key: orderData.key_id,
                amount: orderData.amount,
                currency: orderData.currency || "INR",
                name: "Hostel Management System",
                description: `Cricket Box Booking #${id}`,
                order_id: orderData.order_id,
                prefill: {
                    name: orderData.student?.name || student?.name || "",
                    email: orderData.student?.email || student?.email || "",
                    contact: orderData.student?.mobile || student?.mobile || ""
                },
                theme: { color: "#0f766e" },
                handler: async (response) => {
                    try {
                        const verifyResponse = await fetch(
                            `${API_URL}/api/student/cricket/bookings/${id}/payment/verify`,
                            {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json",
                                    Authorization: `Bearer ${token}`
                                },
                                body: JSON.stringify({
                                    razorpay_order_id: response.razorpay_order_id,
                                    razorpay_payment_id: response.razorpay_payment_id,
                                    razorpay_signature: response.razorpay_signature
                                })
                            }
                        );

                        const verifyData = await verifyResponse.json();
                        if (!verifyResponse.ok || !verifyData.success) {
                            throw new Error(verifyData.message || "Payment verification failed.");
                        }

                        setPaymentMessage("Payment verified successfully.");
                        await fetchBookingDetails(false);
                    } catch (verifyError) {
                        setActionError(verifyError.message || "Payment verification failed.");
                    } finally {
                        setPaymentLoading(false);
                    }
                },
                modal: {
                    ondismiss: () => {
                        setPaymentLoading(false);
                        setPaymentMessage("Payment window closed.");
                    }
                }
            };

            const razorpayCheckout = new window.Razorpay(options);
            razorpayCheckout.on("payment.failed", (response) => {
                setPaymentLoading(false);
                setActionError(response?.error?.description || "Razorpay payment failed.");
            });
            razorpayCheckout.open();
        } catch (paymentError) {
            setActionError(paymentError.message || "Unable to start Razorpay payment.");
            setPaymentLoading(false);
        }
    };

    const handleLogout = () => {
        clearStudentSession();
        navigate("/student/login", { replace: true });
    };

    const qrState = String(qr?.qr_state || booking?.qr_state || "").toUpperCase();
    const displayStatus = booking?.display_status || booking?.booking_status || "Pending Approval";
    const durationText =
        booking?.duration_label ||
        computeDurationLabelFrontend(booking?.start_time, booking?.end_time);

    const renderQrSectionContent = () => {
        if (!booking) return null;

        if (qrState === "ACTIVE" && qr?.qr_token) {
            return (
                <>
                    <p className="qr-available-text">
                        Present this QR code to the Cricket Box Staff at the ground entrance.
                    </p>
                    <div className="booking-qr-display">
                        <QRCodeSVG
                            value={qr.qr_token}
                            size={210}
                            level="H"
                            includeMargin={true}
                        />
                    </div>
                    <div className="qr-status-row">
                        <span>QR Status</span>
                        <strong className={getBadgeClass("Active")}>Active</strong>
                    </div>
                    <div className="qr-window-meta">
                        <div>
                            <span>Activated At</span>
                            <strong>{qr.activates_at_label || formatCricketDateTimeIST(qr.activates_at)}</strong>
                        </div>
                        <div>
                            <span>Valid Until</span>
                            <strong>{qr.expires_at_label || formatCricketDateTimeIST(qr.expires_at)}</strong>
                        </div>
                    </div>
                </>
            );
        }

        if (qrState === "USED") {
            return (
                <>
                    <p className="qr-state-msg">
                        Your booking QR has been verified by staff and invalidated to prevent reuse.
                    </p>
                    <div className="qr-status-row">
                        <span>QR Status</span>
                        <strong className={getBadgeClass("Verified")}>Verified</strong>
                    </div>
                    <div className="qr-window-meta">
                        <div>
                            <span>Verified At</span>
                            <strong>{formatCricketDateTimeIST(qr?.used_at || booking.verified_at)}</strong>
                        </div>
                        {(qr?.verified_by_name || booking.verified_by_name) && (
                            <div>
                                <span>Verified By</span>
                                <strong>{qr?.verified_by_name || booking.verified_by_name}</strong>
                            </div>
                        )}
                    </div>
                </>
            );
        }

        if (qrState === "EXPIRED") {
            return (
                <>
                    <p className="qr-state-msg">
                        The QR code verification window for this slot has expired unused.
                    </p>
                    <div className="qr-status-row">
                        <span>QR Status</span>
                        <strong className={getBadgeClass("Expired")}>Expired</strong>
                    </div>
                    <div className="qr-window-meta">
                        <div>
                            <span>Expired At</span>
                            <strong>{qr?.expires_at_label || formatCricketDateTimeIST(qr?.expires_at || booking.expires_at)}</strong>
                        </div>
                    </div>
                </>
            );
        }

        if (qrState === "NOT_YET_ACTIVE") {
            return (
                <>
                    <p className="qr-state-msg">
                        For security, your scannable QR code will appear 15 minutes before the slot starts.
                    </p>
                    <div className="qr-status-row">
                        <span>QR Status</span>
                        <strong className={getBadgeClass("Pending")}>Not Yet Active</strong>
                    </div>
                    <div className="qr-window-meta">
                        <div>
                            <span>Activates At</span>
                            <strong>{qr?.activates_at_label || formatCricketDateTimeIST(qr?.activates_at || booking.activates_at)}</strong>
                        </div>
                        <div>
                            <span>Expires At</span>
                            <strong>{qr?.expires_at_label || formatCricketDateTimeIST(qr?.expires_at || booking.expires_at)}</strong>
                        </div>
                    </div>
                </>
            );
        }

        if (qrState === "CANCELLED") {
            return (
                <>
                    <p className="qr-state-msg">
                        No QR code is available because this booking was rejected or cancelled.
                    </p>
                    <span className={getBadgeClass("Rejected")}>Cancelled</span>
                </>
            );
        }

        return (
            <>
                <p className="qr-state-msg">
                    QR code becomes available after Rector approval and completed payment.
                </p>
                <span className="qr-pending-pill">
                    {booking.booking_status === "Pending Approval"
                        ? "Awaiting Rector Approval"
                        : "Awaiting Payment"}
                </span>
            </>
        );
    };

    const qrCardIconName =
        qrState === "ACTIVE"
            ? "qr"
            : qrState === "USED"
            ? "check-circle"
            : qrState === "EXPIRED"
            ? "clock"
            : "lock";

    return (
        <div className="cricketbookingdetails-page">
            <StudentSidebar
                mobileOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                onLogout={handleLogout}
            />

            <div className="cricketbookingdetails-main">
                <StudentMobileHeader
                    mobileOpen={sidebarOpen}
                    onMenuClick={() => setSidebarOpen((prev) => !prev)}
                    student={student}
                />

                <header className="cricketbookingdetails-topbar">
                    <div className="cricketbookingdetails-heading">
                        <span className="cricketbookingdetails-eyebrow">CRICKET FACILITIES</span>
                        <h1>Booking Details</h1>
                        <p>View ground location, schedule, payment status, players and entry QR.</p>
                    </div>

                    <div className="cricketbookingdetails-desktop-actions">
                        <button
                            type="button"
                            className="details-back-btn"
                            onClick={() => navigate("/student/cricket-box/bookings")}
                        >
                            <DetailsIcon name="arrow-left" />
                            <span>Back to My Bookings</span>
                        </button>
                        <div className="details-header-profile-wrap">
                            <StudentHeaderActions student={student} />
                        </div>
                    </div>
                </header>

                <main className="cricketbookingdetails-content">
                    <div className="details-mobile-back-row">
                        <button
                            type="button"
                            className="details-back-btn"
                            onClick={() => navigate("/student/cricket-box/bookings")}
                        >
                            <DetailsIcon name="arrow-left" />
                            <span>Back to My Bookings</span>
                        </button>
                    </div>

                    {actionError && booking && (
                        <div className="cricketbookingdetails-error" role="alert">
                            <DetailsIcon name="alert" />
                            <span>{actionError}</span>
                        </div>
                    )}

                    {loading ? (
                        <div className="cricketbookingdetails-loading">
                            <div className="details-spinner" />
                            <span>Loading booking details...</span>
                        </div>
                    ) : !booking ? (
                        <div className="cricketbookingdetails-empty" role="alert">
                            <div className="empty-details-icon">
                                <DetailsIcon
                                    name={
                                        loadError?.kind === "not_found"
                                            ? "cricket"
                                            : loadError?.kind === "forbidden"
                                            ? "lock"
                                            : "alert"
                                    }
                                />
                            </div>
                            <h3>
                                {loadError?.kind === "forbidden"
                                    ? "Access Denied"
                                    : loadError?.kind === "server"
                                    ? "Unable to Load Booking Details"
                                    : loadError?.kind === "network"
                                    ? "Connection Error"
                                    : "Booking Not Found"}
                            </h3>
                            <p>
                                {loadError?.message || "We could not find this cricket box booking."}
                            </p>
                            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", justifyContent: "center" }}>
                                {(loadError?.kind === "server" || loadError?.kind === "network") && (
                                    <button
                                        type="button"
                                        className="cricket-pay-now-btn"
                                        onClick={() => fetchBookingDetails(true)}
                                    >
                                        Try Again
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="details-back-btn"
                                    onClick={() => navigate("/student/cricket-box/bookings")}
                                >
                                    <DetailsIcon name="arrow-left" />
                                    <span>Back to My Bookings</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <section className="booking-overview-card">
                                <div className="booking-overview-left">
                                    <div className="overview-cricket-icon">
                                        <DetailsIcon name="cricket" />
                                    </div>
                                    <div>
                                        <span className="overview-label">BOOKING #{booking.id}</span>
                                        <h2>{booking.ground_name || "Cricket Ground"}</h2>
                                        <p>
                                            {formatCricketDateIST(booking.booking_date, "Date unavailable")}
                                            {" • "}
                                            {booking.time_slot_label ||
                                                formatCricketSlotRange(
                                                    booking.start_time,
                                                    booking.end_time
                                                )}
                                        </p>
                                    </div>
                                </div>

                                <div className="overview-statuses">
                                    <div>
                                        <span>Booking Status</span>
                                        <strong className={getBadgeClass(displayStatus)}>
                                            {displayStatus}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Payment Status</span>
                                        <strong className={getBadgeClass(booking.payment_status)}>
                                            {booking.payment_status || "Pending"}
                                        </strong>
                                    </div>
                                </div>
                            </section>

                            <div className="cricketbookingdetails-grid">
                                <section className="details-info-card">
                                    <div className="details-card-title">
                                        <div className="details-icon-box">
                                            <DetailsIcon name="pin" />
                                        </div>
                                        <div>
                                            <h3>Ground Details</h3>
                                            <span>Assigned facility location</span>
                                        </div>
                                    </div>
                                    <div className="details-info-list">
                                        <div>
                                            <span>Ground Name</span>
                                            <strong>{booking.ground_name || "—"}</strong>
                                        </div>
                                        <div>
                                            <span>Location</span>
                                            <strong>{booking.location || booking.ground_location || "—"}</strong>
                                        </div>
                                    </div>
                                </section>

                                <section className="details-info-card">
                                    <div className="details-card-title">
                                        <div className="details-icon-box">
                                            <DetailsIcon name="calendar" />
                                        </div>
                                        <div>
                                            <h3>Schedule</h3>
                                            <span>Reserved slot details</span>
                                        </div>
                                    </div>
                                    <div className="details-info-list">
                                        <div>
                                            <span>Booking Date</span>
                                            <strong>{formatCricketDateIST(booking.booking_date, "Date unavailable")}</strong>
                                        </div>
                                        <div>
                                            <span>Start Time</span>
                                            <strong>{formatCricketTime12h(booking.start_time)}</strong>
                                        </div>
                                        <div>
                                            <span>End Time</span>
                                            <strong>{formatCricketTime12h(booking.end_time)}</strong>
                                        </div>
                                        <div>
                                            <span>Booking Duration</span>
                                            <strong>{durationText}</strong>
                                        </div>
                                    </div>
                                </section>

                                <section className="details-info-card">
                                    <div className="details-card-title">
                                        <div className="details-icon-box">
                                            <DetailsIcon name="card" />
                                        </div>
                                        <div>
                                            <h3>Payment Details</h3>
                                            <span>Transaction and fee record</span>
                                        </div>
                                    </div>
                                    <div className="details-info-list">
                                        <div>
                                            <span>Total Amount</span>
                                            <strong className="amount-value">
                                                {formatCurrencyINR(booking.total_amount)}
                                            </strong>
                                        </div>
                                        <div>
                                            <span>Payment Method</span>
                                            <strong>
                                                {booking.payment_method ||
                                                    (booking.payment_status === "Paid"
                                                        ? "Razorpay"
                                                        : "Not Paid")}
                                            </strong>
                                        </div>
                                        <div>
                                            <span>Payment Status</span>
                                            <strong className={getBadgeClass(booking.payment_status)}>
                                                {booking.payment_status || "Pending"}
                                            </strong>
                                        </div>
                                        <div>
                                            <span>Transaction ID</span>
                                            <strong className="txn-id">
                                                {booking.transaction_id || "—"}
                                            </strong>
                                        </div>
                                        <div>
                                            <span>Paid Timestamp</span>
                                            <strong>
                                                {booking.paid_at
                                                    ? formatCricketDateTimeIST(booking.paid_at)
                                                    : "—"}
                                            </strong>
                                        </div>
                                    </div>

                                    {booking.booking_status === "Confirmed" &&
                                        booking.payment_status !== "Paid" && (
                                            <div className="cricket-payment-action">
                                                <button
                                                    type="button"
                                                    className="cricket-pay-now-btn"
                                                    onClick={handlePayment}
                                                    disabled={paymentLoading}
                                                >
                                                    {paymentLoading
                                                        ? "Processing Payment..."
                                                        : `Pay ${formatCurrencyINR(booking.total_amount)} with Razorpay`}
                                                </button>
                                                <small>Test Mode • No real money will be deducted.</small>
                                            </div>
                                        )}

                                    {booking.payment_status === "Paid" && (
                                        <div className="cricket-payment-success">
                                            <DetailsIcon name="check-circle" />
                                            <span>Payment completed successfully.</span>
                                        </div>
                                    )}

                                    {paymentMessage && (
                                        <div className="cricket-payment-message">{paymentMessage}</div>
                                    )}
                                </section>

                                <section className="details-info-card">
                                    <div className="details-card-title">
                                        <div className="details-icon-box">
                                            <DetailsIcon name="users" />
                                        </div>
                                        <div>
                                            <h3>Players</h3>
                                            <span>Total members: {players.length}</span>
                                        </div>
                                    </div>

                                    {(booking.student_name || booking.student_identifier) && (
                                        <div className="booking-owner-strip">
                                            <span>Booking Owner</span>
                                            <strong>
                                                {booking.student_name || "Student"}
                                                {booking.student_identifier
                                                    ? ` (${booking.student_identifier})`
                                                    : ""}
                                            </strong>
                                        </div>
                                    )}

                                    <div className="players-list">
                                        {players.length === 0 ? (
                                            <div className="no-players">No player details recorded.</div>
                                        ) : (
                                            players.map((player, index) => (
                                                <div
                                                    className="player-detail"
                                                    key={player.id || index}
                                                >
                                                    <div className="player-avatar">{index + 1}</div>
                                                    <div className="player-detail-info">
                                                        <strong>{player.student_name}</strong>
                                                        {player.student_id && (
                                                            <span>ID: {player.student_id}</span>
                                                        )}
                                                        {player.mobile && (
                                                            <span className="player-mobile-line">
                                                                <DetailsIcon name="phone" />
                                                                {player.mobile}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </section>
                            </div>

                            {booking.rector_remark && (
                                <section className="rector-remark-card">
                                    <div className="remark-icon">
                                        <DetailsIcon name="info" />
                                    </div>
                                    <div>
                                        <strong>Rector Remark</strong>
                                        <p>{booking.rector_remark}</p>
                                    </div>
                                </section>
                            )}

                            <section className="qr-details-card">
                                <div className={`qr-card-icon qr-icon-${qrState.toLowerCase()}`}>
                                    <DetailsIcon name={qrCardIconName} />
                                </div>
                                <div className="qr-card-content">
                                    <h3>Booking QR Code</h3>
                                    {renderQrSectionContent()}
                                </div>
                            </section>
                        </>
                    )}
                </main>
            </div>
        </div>
    );
}

export default CricketBookingDetails;
