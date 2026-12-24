import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    clearStaffSession,
    formatCurrencyINR,
    formatCricketDateIST,
    formatCricketDateTimeIST,
    formatCricketSlotRange,
    getStaffToken
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = API_ORIGIN;

const getStatusBadgeClass = (status) => {
    const k = String(status || "").toLowerCase();
    if (k === "verified" || k === "valid") return "scb-badge scb-badge-teal";
    if (k.includes("active") || k.includes("confirm")) return "scb-badge scb-badge-green";
    if (k.includes("reject") || k.includes("invalid") || k.includes("used")) return "scb-badge scb-badge-red";
    if (k.includes("expire")) return "scb-badge scb-badge-slate";
    return "scb-badge scb-badge-amber";
};

export default function StaffCricketDashboard() {
    const navigate = useNavigate();
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [dashboard, setDashboard] = useState({
        staff: null,
        assigned_grounds: [],
        stats: {},
        today_date: "",
        today_schedule: [],
        recent_activity: []
    });

    const loadDashboard = useCallback(async (showSpinner = false) => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }
        try {
            if (showSpinner) setLoading(true);
            setError("");
            const res = await fetch(`${API_URL}/api/staff/cricket-box/dashboard`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) {
                if (res.status === 401) {
                    clearStaffSession();
                    navigate("/staff/login", { replace: true });
                    return;
                }
            }
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to load Cricket Box dashboard.");
            }
            setDashboard({
                staff: data.staff || null,
                assigned_grounds: Array.isArray(data.assigned_grounds) ? data.assigned_grounds : [],
                stats: data.stats || {},
                today_date: data.today_date || "",
                today_schedule: Array.isArray(data.today_schedule) ? data.today_schedule : [],
                recent_activity: Array.isArray(data.recent_activity) ? data.recent_activity : []
            });
        } catch (err) {
            setError(err.message || "Unable to load dashboard.");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        const initTimer = setTimeout(() => loadDashboard(true), 0);
        const timer = setInterval(() => loadDashboard(false), 20000);
        return () => {
            clearTimeout(initTimer);
            clearInterval(timer);
        };
    }, [loadDashboard]);

    const { staff, assigned_grounds: grounds, stats, today_date: todayDate, today_schedule: todaySchedule, recent_activity: recentActivity } = dashboard;

    return (
        <CricketStaffLayout
            eyebrow="CRICKET OPERATIONS"
            title="Cricket Box Dashboard"
            subtitle="Monitor assigned ground schedules and verify student booking QR codes."
        >
            <section className="scb-banner">
                <div className="scb-banner-left">
                    <span className="scb-banner-kicker">
                        CRICKET BOX STAFF • {todayDate ? formatCricketDateIST(todayDate) : "TODAY"}
                    </span>
                    <h2>Welcome, {staff?.name || "Staff Member"}</h2>
                    <p>
                        {grounds.length > 0
                            ? `You are assigned to ${grounds.length} cricket box ground${grounds.length > 1 ? "s" : ""}.`
                            : "No cricket grounds are currently assigned to your account. Contact the Administrator."}
                    </p>
                    {grounds.length > 0 && (
                        <div className="scb-ground-chips">
                            {grounds.map((g) => (
                                <span key={g.id} className="scb-ground-chip">
                                    <CricketStaffIcon name="ground" />
                                    {g.name}{g.location ? ` (${g.location})` : ""}
                                </span>
                            ))}
                        </div>
                    )}
                </div>
                <button
                    type="button"
                    className="scb-banner-cta"
                    onClick={() => navigate("/staff/cricket-box/scan")}
                >
                    <CricketStaffIcon name="scan" />
                    <span>Open QR Scanner</span>
                </button>
            </section>

            {error && (
                <div className="scb-alert scb-alert-error" role="alert">
                    <CricketStaffIcon name="alert" />
                    <span>{error}</span>
                </div>
            )}

            <section className="scb-stats-grid">
                <article className="scb-stat-card">
                    <div className="scb-stat-icon">
                        <CricketStaffIcon name="ground" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Assigned Grounds</small>
                        <strong>{Number(stats.assignedGroundsCount || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon slate">
                        <CricketStaffIcon name="attendance" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Today&apos;s Bookings</small>
                        <strong>{Number(stats.todayBookings || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon">
                        <CricketStaffIcon name="check-circle" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Verified Today</small>
                        <strong>{Number(stats.verifiedToday || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon red">
                        <CricketStaffIcon name="alert" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Rejected Scans</small>
                        <strong>{Number(stats.rejectedToday || 0)}</strong>
                    </div>
                </article>
            </section>

            <section className="scb-quick-actions">
                <article className="scb-quick-card">
                    <h3>Scan Booking QR</h3>
                    <p>Scan camera QR or enter token to verify student ground entry atomically.</p>
                    <button
                        type="button"
                        className="scb-btn-primary"
                        onClick={() => navigate("/staff/cricket-box/scan")}
                    >
                        <CricketStaffIcon name="scan" />
                        <span>Launch Scanner</span>
                    </button>
                </article>
                <article className="scb-quick-card">
                    <h3>Booking History</h3>
                    <p>Review bookings, player lists and verification timestamps for your grounds.</p>
                    <button
                        type="button"
                        className="scb-btn-outline"
                        onClick={() => navigate("/staff/cricket-box/bookings")}
                    >
                        <CricketStaffIcon name="history" />
                        <span>View Bookings</span>
                    </button>
                </article>
                <article className="scb-quick-card">
                    <h3>My Attendance</h3>
                    <p>Check your daily duty attendance summary and monthly logs.</p>
                    <button
                        type="button"
                        className="scb-btn-outline"
                        onClick={() => navigate("/staff/cricket-box/attendance")}
                    >
                        <CricketStaffIcon name="attendance" />
                        <span>View Attendance</span>
                    </button>
                </article>
            </section>

            <section className="scb-card">
                <div className="scb-card-header">
                    <div className="scb-card-header-left">
                        <h3>Today&apos;s Ground Schedule</h3>
                        <span>Bookings scheduled for your assigned grounds today</span>
                    </div>
                    <button
                        type="button"
                        className="scb-btn-outline"
                        onClick={() => navigate("/staff/cricket-box/bookings")}
                    >
                        <span>All Bookings</span>
                        <CricketStaffIcon name="arrow-right" />
                    </button>
                </div>

                {loading ? (
                    <div className="scb-loading">
                        <div className="scb-spinner" />
                        <span>Loading today&apos;s bookings...</span>
                    </div>
                ) : todaySchedule.length === 0 ? (
                    <div className="scb-empty">
                        <CricketStaffIcon name="cricket" />
                        <h4>No Bookings Scheduled Today</h4>
                        <p>
                            {grounds.length === 0
                                ? "Assign grounds in Admin Staff Management to see ground bookings here."
                                : "There are no reservations on your assigned grounds for today."}
                        </p>
                    </div>
                ) : (
                    <div className="scb-table-wrap">
                        <table className="scb-table">
                            <thead>
                                <tr>
                                    <th>Booking</th>
                                    <th>Student</th>
                                    <th>Ground</th>
                                    <th>Time Slot</th>
                                    <th>Players</th>
                                    <th>Amount</th>
                                    <th>Status</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {todaySchedule.map((row) => (
                                    <tr key={row.booking_id}>
                                        <td><strong>#{row.booking_id}</strong></td>
                                        <td>
                                            <div>
                                                <strong>{row.student_name}</strong>
                                                {row.student_identifier && (
                                                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                                                        {row.student_identifier}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td>
                                            <strong>{row.ground_name}</strong>
                                            {row.ground_location && (
                                                <div style={{ fontSize: "12px", color: "#64748b" }}>
                                                    {row.ground_location}
                                                </div>
                                            )}
                                        </td>
                                        <td>{row.time_slot_label || formatCricketSlotRange(row.start_time, row.end_time)}</td>
                                        <td>{row.player_count || 0}</td>
                                        <td>{formatCurrencyINR(row.total_amount)}</td>
                                        <td>
                                            <span className={getStatusBadgeClass(row.verification_status)}>
                                                {row.verification_status}
                                            </span>
                                        </td>
                                        <td>
                                            <button
                                                type="button"
                                                className="scb-btn-outline"
                                                onClick={() => navigate(`/staff/cricket-box/bookings/${row.booking_id}`)}
                                            >
                                                View
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="scb-card">
                <div className="scb-card-header">
                    <div className="scb-card-header-left">
                        <h3>Recent QR Verification Activity</h3>
                        <span>Latest verification and rejection events on assigned grounds</span>
                    </div>
                </div>
                <div className="scb-card-body">
                    {recentActivity.length === 0 ? (
                        <div className="scb-empty" style={{ minHeight: "140px" }}>
                            <CricketStaffIcon name="clock" />
                            <h4>No Recent Scans</h4>
                            <p>QR scan events for your assigned grounds will appear here.</p>
                        </div>
                    ) : (
                        <div className="scb-activity-list">
                            {recentActivity.map((log) => (
                                <div className="scb-activity-item" key={log.id}>
                                    <div className="scb-activity-left">
                                        <strong>
                                            {log.ground_name || "Unassigned / Unknown Ground"}
                                            {log.booking_id ? ` • Booking #${log.booking_id}` : ""}
                                        </strong>
                                        <span>
                                            {log.student_name ? `${log.student_name} • ` : ""}
                                            {log.remarks || "QR Scan"} • {formatCricketDateTimeIST(log.scanned_at)}
                                        </span>
                                    </div>
                                    <span className={getStatusBadgeClass(log.scan_status)}>
                                        {log.scan_status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </section>
        </CricketStaffLayout>
    );
}
