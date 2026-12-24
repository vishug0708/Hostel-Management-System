import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
    clearStaffSession,
    formatCurrencyINR,
    formatCricketDateIST,
    formatCricketDateTimeIST,
    formatCricketSlotRange,
    formatCricketTime12h,
    getStaffToken
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = API_ORIGIN;

const getBadgeClass = (value) => {
    const k = String(value || "").toLowerCase();
    if (k === "verified" || k === "valid") return "scb-badge scb-badge-teal";
    if (k.includes("active") || k.includes("confirm") || k === "paid") return "scb-badge scb-badge-green";
    if (k.includes("reject") || k.includes("invalid") || k.includes("used")) return "scb-badge scb-badge-red";
    if (k.includes("expire")) return "scb-badge scb-badge-slate";
    return "scb-badge scb-badge-amber";
};

export default function StaffCricketBookingDetail() {
    const navigate = useNavigate();
    const { id } = useParams();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [booking, setBooking] = useState(null);
    const [players, setPlayers] = useState([]);
    const [scanLogs, setScanLogs] = useState([]);

    const loadBookingDetail = useCallback(async () => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            setError("");
            const res = await fetch(`${API_URL}/api/staff/cricket-box/bookings/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearStaffSession();
                navigate("/staff/login", { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to load booking details.");
            }
            setBooking(data.booking || null);
            setPlayers(Array.isArray(data.players) ? data.players : []);
            setScanLogs(Array.isArray(data.scan_logs) ? data.scan_logs : []);
        } catch (err) {
            setError(err.message || "Unable to fetch booking details.");
        } finally {
            setLoading(false);
        }
    }, [id, navigate]);

    useEffect(() => {
        const timer = setTimeout(() => loadBookingDetail(), 0);
        return () => clearTimeout(timer);
    }, [loadBookingDetail]);

    return (
        <CricketStaffLayout
            eyebrow="BOOKING VERIFICATION RECORD"
            title={booking ? `Booking #${booking.booking_id}` : "Booking Details"}
            subtitle="Complete assigned-ground booking information, players and QR audit history."
            headerAction={
                <button
                    type="button"
                    className="scb-btn-outline scb-desktop-only-action"
                    onClick={() => navigate("/staff/cricket-box/bookings")}
                >
                    <CricketStaffIcon name="arrow-left" />
                    <span>Back to Booking History</span>
                </button>
            }
        >
            <div className="scb-mobile-only-action">
                <button
                    type="button"
                    className="scb-btn-outline"
                    onClick={() => navigate("/staff/cricket-box/bookings")}
                >
                    <CricketStaffIcon name="arrow-left" />
                    <span>Back to Booking History</span>
                </button>
            </div>

            {error && (
                <div className="scb-alert scb-alert-error" role="alert">
                    <CricketStaffIcon name="alert" />
                    <span>{error}</span>
                </div>
            )}

            {loading ? (
                <div className="scb-card">
                    <div className="scb-loading">
                        <div className="scb-spinner" />
                        <span>Loading booking details...</span>
                    </div>
                </div>
            ) : !booking ? (
                <div className="scb-card">
                    <div className="scb-empty">
                        <CricketStaffIcon name="alert" />
                        <h4>Booking Unavailable</h4>
                        <p>This booking either does not exist or belongs to an unassigned ground.</p>
                    </div>
                </div>
            ) : (
                <>
                    <section className="scb-banner">
                        <div className="scb-banner-left">
                            <span className="scb-banner-kicker">BOOKING #{booking.booking_id}</span>
                            <h2>{booking.ground_name}</h2>
                            <p>
                                {formatCricketDateIST(booking.booking_date)} •{" "}
                                {booking.time_slot_label ||
                                    formatCricketSlotRange(booking.start_time, booking.end_time)}
                            </p>
                        </div>
                        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                            <span className={getBadgeClass(booking.verification_status)}>
                                {booking.verification_status}
                            </span>
                            <span className={getBadgeClass(booking.payment_status)}>
                                {booking.payment_status}
                            </span>
                        </div>
                    </section>

                    <div className="scb-two-col">
                        <section className="scb-card">
                            <div className="scb-card-header">
                                <div className="scb-card-header-left">
                                    <h3>Booking & Schedule</h3>
                                    <span>Slot and ground information</span>
                                </div>
                            </div>
                            <div className="scb-card-body">
                                <div className="scb-preview-kv" style={{ marginTop: 0 }}>
                                    <div>
                                        <span>Ground Name</span>
                                        <strong>{booking.ground_name}</strong>
                                    </div>
                                    <div>
                                        <span>Location</span>
                                        <strong>{booking.ground_location || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Date</span>
                                        <strong>{formatCricketDateIST(booking.booking_date)}</strong>
                                    </div>
                                    <div>
                                        <span>Start / End Time</span>
                                        <strong>
                                            {formatCricketTime12h(booking.start_time)} -{" "}
                                            {formatCricketTime12h(booking.end_time)}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Duration</span>
                                        <strong>{booking.duration_label || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Total Amount</span>
                                        <strong>{formatCurrencyINR(booking.total_amount)}</strong>
                                    </div>
                                    <div>
                                        <span>Verified Timestamp</span>
                                        <strong>
                                            {booking.verified_at
                                                ? formatCricketDateTimeIST(booking.verified_at)
                                                : "Not Verified Yet"}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Verified By</span>
                                        <strong>{booking.verified_by_name || "—"}</strong>
                                    </div>
                                </div>
                            </div>
                        </section>

                        <section className="scb-card">
                            <div className="scb-card-header">
                                <div className="scb-card-header-left">
                                    <h3>Student & Players ({players.length})</h3>
                                    <span>Owner: {booking.student_name}</span>
                                </div>
                            </div>
                            <div className="scb-card-body">
                                <div className="scb-preview-kv" style={{ marginTop: 0, marginBottom: "14px" }}>
                                    <div>
                                        <span>Student Name</span>
                                        <strong>{booking.student_name}</strong>
                                    </div>
                                    <div>
                                        <span>Student ID</span>
                                        <strong>{booking.student_identifier || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Mobile</span>
                                        <strong>{booking.student_mobile || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Email</span>
                                        <strong>{booking.student_email || "—"}</strong>
                                    </div>
                                </div>

                                {players.length === 0 ? (
                                    <p style={{ color: "#64748b", margin: 0 }}>No player records found.</p>
                                ) : (
                                    <div className="scb-player-mini-list" style={{ marginTop: 0 }}>
                                        {players.map((p, idx) => (
                                            <div className="scb-player-mini-row" key={p.id || idx}>
                                                <span>
                                                    <strong>{idx + 1}. {p.student_name}</strong>
                                                    {p.student_id ? ` (${p.student_id})` : ""}
                                                </span>
                                                <span style={{ color: "#64748b" }}>{p.mobile || "—"}</span>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>
                    </div>

                    <section className="scb-card">
                        <div className="scb-card-header">
                            <div className="scb-card-header-left">
                                <h3>Verification Audit Logs</h3>
                                <span>Chronological scan history for Booking #{booking.booking_id}</span>
                            </div>
                        </div>
                        {scanLogs.length === 0 ? (
                            <div className="scb-empty" style={{ minHeight: "140px" }}>
                                <CricketStaffIcon name="clock" />
                                <h4>No Scans Recorded</h4>
                                <p>No QR scans have been attempted for this booking yet.</p>
                            </div>
                        ) : (
                            <div className="scb-table-wrap">
                                <table className="scb-table" style={{ minWidth: "600px" }}>
                                    <thead>
                                        <tr>
                                            <th>Timestamp</th>
                                            <th>Status</th>
                                            <th>Staff Member</th>
                                            <th>Remarks</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {scanLogs.map((log) => (
                                            <tr key={log.id}>
                                                <td>{formatCricketDateTimeIST(log.scanned_at)}</td>
                                                <td>
                                                    <span className={getBadgeClass(log.scan_status)}>
                                                        {log.scan_status}
                                                    </span>
                                                </td>
                                                <td>{log.scanned_by_name || "Staff"}</td>
                                                <td>{log.remarks || "—"}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </>
            )}
        </CricketStaffLayout>
    );
}
