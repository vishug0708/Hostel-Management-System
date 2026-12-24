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

const getBadgeClass = (value) => {
    const k = String(value || "").toLowerCase();
    if (k === "verified" || k === "valid") return "scb-badge scb-badge-teal";
    if (k.includes("active") || k.includes("confirm") || k === "paid") return "scb-badge scb-badge-green";
    if (k.includes("reject") || k.includes("invalid") || k.includes("used") || k.includes("fail")) {
        return "scb-badge scb-badge-red";
    }
    if (k.includes("expire")) return "scb-badge scb-badge-slate";
    return "scb-badge scb-badge-amber";
};

export default function StaffCricketBookingHistory() {
    const navigate = useNavigate();
    const [tab, setTab] = useState("bookings");

    const [grounds, setGrounds] = useState([]);
    const [bookings, setBookings] = useState([]);
    const [scanLogs, setScanLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const [filters, setFilters] = useState({
        ground_id: "",
        from_date: "",
        to_date: "",
        verification_status: "All",
        search: ""
    });

    const loadData = useCallback(async () => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        try {
            setLoading(true);
            setError("");

            if (tab === "bookings") {
                const params = new URLSearchParams();
                if (filters.ground_id) params.set("ground_id", filters.ground_id);
                if (filters.from_date) params.set("from_date", filters.from_date);
                if (filters.to_date) params.set("to_date", filters.to_date);
                if (filters.verification_status && filters.verification_status !== "All") {
                    params.set("verification_status", filters.verification_status);
                }
                if (filters.search.trim()) params.set("search", filters.search.trim());

                const res = await fetch(
                    `${API_URL}/api/staff/cricket-box/bookings?${params.toString()}`,
                    { headers: { Authorization: `Bearer ${token}` } }
                );
                if (res.status === 401) {
                    clearStaffSession();
                    navigate("/staff/login", { replace: true });
                    return;
                }
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.message || "Unable to fetch booking history.");
                }
                setGrounds(Array.isArray(data.assigned_grounds) ? data.assigned_grounds : []);
                setBookings(Array.isArray(data.bookings) ? data.bookings : []);
            } else {
                const res = await fetch(`${API_URL}/api/staff/cricket-box/history`, {
                    headers: { Authorization: `Bearer ${token}` }
                });
                if (res.status === 401) {
                    clearStaffSession();
                    navigate("/staff/login", { replace: true });
                    return;
                }
                const data = await res.json();
                if (!res.ok || !data.success) {
                    throw new Error(data.message || "Unable to fetch QR scan history.");
                }
                setScanLogs(Array.isArray(data.logs) ? data.logs : []);
            }
        } catch (err) {
            setError(err.message || "Unable to load data.");
        } finally {
            setLoading(false);
        }
    }, [filters, navigate, tab]);

    useEffect(() => {
        const timer = setTimeout(() => loadData(), 0);
        return () => clearTimeout(timer);
    }, [loadData]);

    const handleReset = () => {
        setFilters({
            ground_id: "",
            from_date: "",
            to_date: "",
            verification_status: "All",
            search: ""
        });
    };

    return (
        <CricketStaffLayout
            eyebrow="STAFF SERVICES"
            title="Booking History"
            subtitle="View cricket box bookings, verification statuses and QR scan logs for your assigned grounds."
            headerAction={
                <div className="scb-tabs scb-desktop-only-action">
                    <button
                        type="button"
                        className={`scb-tab-btn${tab === "bookings" ? " active" : ""}`}
                        onClick={() => setTab("bookings")}
                    >
                        Ground Bookings
                    </button>
                    <button
                        type="button"
                        className={`scb-tab-btn${tab === "logs" ? " active" : ""}`}
                        onClick={() => setTab("logs")}
                    >
                        QR Scan Logs
                    </button>
                </div>
            }
        >
            <div className="scb-mobile-only-action">
                <div className="scb-tabs">
                    <button
                        type="button"
                        className={`scb-tab-btn${tab === "bookings" ? " active" : ""}`}
                        onClick={() => setTab("bookings")}
                    >
                        Ground Bookings
                    </button>
                    <button
                        type="button"
                        className={`scb-tab-btn${tab === "logs" ? " active" : ""}`}
                        onClick={() => setTab("logs")}
                    >
                        QR Scan Logs
                    </button>
                </div>
            </div>

            {error && (
                <div className="scb-alert scb-alert-error" role="alert">
                    <CricketStaffIcon name="alert" />
                    <span>{error}</span>
                </div>
            )}

            {tab === "bookings" ? (
                <section className="scb-card">
                    <div className="scb-card-header">
                        <div className="scb-card-header-left">
                            <h3>Assigned Ground Bookings</h3>
                            <span>{bookings.length} booking{bookings.length !== 1 ? "s" : ""}</span>
                        </div>
                    </div>

                    <div className="scb-filter-bar">
                        <div className="scb-filter-field">
                            <label htmlFor="flt-search">Search Student / Booking</label>
                            <input
                                id="flt-search"
                                className="scb-input"
                                type="text"
                                placeholder="Name, ID or #booking"
                                value={filters.search}
                                onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                            />
                        </div>
                        <div className="scb-filter-field">
                            <label htmlFor="flt-ground">Assigned Ground</label>
                            <select
                                id="flt-ground"
                                className="scb-select"
                                value={filters.ground_id}
                                onChange={(e) => setFilters((f) => ({ ...f, ground_id: e.target.value }))}
                            >
                                <option value="">All Assigned Grounds</option>
                                {grounds.map((g) => (
                                    <option key={g.id} value={g.id}>
                                        {g.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="scb-filter-field">
                            <label htmlFor="flt-status">Verification Status</label>
                            <select
                                id="flt-status"
                                className="scb-select"
                                value={filters.verification_status}
                                onChange={(e) =>
                                    setFilters((f) => ({ ...f, verification_status: e.target.value }))
                                }
                            >
                                <option value="All">All Statuses</option>
                                <option value="QR Active">QR Active</option>
                                <option value="Awaiting Slot">Awaiting Slot</option>
                                <option value="Verified">Verified</option>
                                <option value="Expired">Expired</option>
                                <option value="Pending Approval">Pending Approval</option>
                                <option value="Rejected">Rejected</option>
                            </select>
                        </div>
                        <div className="scb-filter-field">
                            <label htmlFor="flt-from">From Date</label>
                            <input
                                id="flt-from"
                                className="scb-input"
                                type="date"
                                value={filters.from_date}
                                onChange={(e) => setFilters((f) => ({ ...f, from_date: e.target.value }))}
                            />
                        </div>
                        <div className="scb-filter-field">
                            <label htmlFor="flt-to">To Date</label>
                            <input
                                id="flt-to"
                                className="scb-input"
                                type="date"
                                value={filters.to_date}
                                onChange={(e) => setFilters((f) => ({ ...f, to_date: e.target.value }))}
                            />
                        </div>
                        <button type="button" className="scb-btn-outline" onClick={handleReset}>
                            Reset
                        </button>
                    </div>

                    {loading ? (
                        <div className="scb-loading">
                            <div className="scb-spinner" />
                            <span>Loading bookings...</span>
                        </div>
                    ) : bookings.length === 0 ? (
                        <div className="scb-empty">
                            <CricketStaffIcon name="history" />
                            <h4>No Bookings Found</h4>
                            <p>No cricket box bookings matched the selected filters for your assigned grounds.</p>
                        </div>
                    ) : (
                        <div className="scb-table-wrap">
                            <table className="scb-table">
                                <thead>
                                    <tr>
                                        <th>Booking</th>
                                        <th>Student</th>
                                        <th>Ground</th>
                                        <th>Booking Date</th>
                                        <th>Time Slot</th>
                                        <th>Players</th>
                                        <th>Payment</th>
                                        <th>Verification</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {bookings.map((b) => (
                                        <tr key={b.booking_id}>
                                            <td><strong>#{b.booking_id}</strong></td>
                                            <td>
                                                <strong>{b.student_name}</strong>
                                                {b.student_identifier && (
                                                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                                                        {b.student_identifier}
                                                    </div>
                                                )}
                                            </td>
                                            <td>
                                                <strong>{b.ground_name}</strong>
                                                {b.ground_location && (
                                                    <div style={{ fontSize: "12px", color: "#64748b" }}>
                                                        {b.ground_location}
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ whiteSpace: "nowrap" }}>
                                                {formatCricketDateIST(b.booking_date)}
                                            </td>
                                            <td style={{ whiteSpace: "nowrap" }}>
                                                {b.time_slot_label ||
                                                    formatCricketSlotRange(b.start_time, b.end_time)}
                                            </td>
                                            <td>{b.player_count || 0}</td>
                                            <td>
                                                <span className={getBadgeClass(b.payment_status)}>
                                                    {b.payment_status} ({formatCurrencyINR(b.total_amount)})
                                                </span>
                                            </td>
                                            <td>
                                                <span className={getBadgeClass(b.verification_status)}>
                                                    {b.verification_status}
                                                </span>
                                            </td>
                                            <td>
                                                <button
                                                    type="button"
                                                    className="scb-btn-outline"
                                                    onClick={() =>
                                                        navigate(`/staff/cricket-box/bookings/${b.booking_id}`)
                                                    }
                                                >
                                                    <CricketStaffIcon name="eye" />
                                                    <span>View</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            ) : (
                <section className="scb-card">
                    <div className="scb-card-header">
                        <div className="scb-card-header-left">
                            <h3>QR Scan Audit Logs</h3>
                            <span>{scanLogs.length} scan event{scanLogs.length !== 1 ? "s" : ""}</span>
                        </div>
                    </div>

                    {loading ? (
                        <div className="scb-loading">
                            <div className="scb-spinner" />
                            <span>Loading scan logs...</span>
                        </div>
                    ) : scanLogs.length === 0 ? (
                        <div className="scb-empty">
                            <CricketStaffIcon name="scan" />
                            <h4>No QR Scans Logged Yet</h4>
                            <p>Scan attempts on your assigned grounds will appear here.</p>
                        </div>
                    ) : (
                        <div className="scb-table-wrap">
                            <table className="scb-table">
                                <thead>
                                    <tr>
                                        <th>Timestamp</th>
                                        <th>Booking</th>
                                        <th>Student</th>
                                        <th>Ground</th>
                                        <th>Status</th>
                                        <th>Scanned By</th>
                                        <th>Remarks</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scanLogs.map((log) => (
                                        <tr key={log.id}>
                                            <td style={{ whiteSpace: "nowrap" }}>
                                                {formatCricketDateTimeIST(log.scanned_at)}
                                            </td>
                                            <td>{log.booking_id ? `#${log.booking_id}` : "—"}</td>
                                            <td>{log.student_name || "—"}</td>
                                            <td>{log.ground_name || "—"}</td>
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
            )}
        </CricketStaffLayout>
    );
}
