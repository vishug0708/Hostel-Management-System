import { API_ORIGIN } from "../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "../components/common/ToastContext";
import "./MyAttendance.css";

const API_URL = API_ORIGIN;

function resolvePortalRole(pathname) {
    if (pathname.startsWith("/rector")) return "rector";
    return "staff";
}

function getAuthToken(role) {
    return role === "rector"
        ? localStorage.getItem("rectorToken")
        : localStorage.getItem("staffToken");
}

function formatDuration(minutes) {
    const m = Number(minutes || 0);
    if (m <= 0) return "—";
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return `${h}h ${rem}m`;
}

function formatDate(d) {
    if (!d) return "-";
    const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MyAttendance() {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const role = resolvePortalRole(location.pathname);

    const now = new Date();
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);

    const [todayDate, setTodayDate] = useState("");
    const [todayRecord, setTodayRecord] = useState(null);
    const [schedule, setSchedule] = useState(null);
    const [summary, setSummary] = useState({});
    const [records, setRecords] = useState([]);

    const loadAttendance = useCallback(async () => {
        const token = getAuthToken(role);
        if (!token) {
            navigate(`/${role}/login`, { replace: true });
            return;
        }
        try {
            setLoading(true);
            const res = await fetch(`${API_URL}/api/${role}/attendance?month=${month}&year=${year}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                navigate(`/${role}/login`, { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to load attendance.");
            setTodayDate(data.todayDate || "");
            setTodayRecord(data.today || null);
            setSchedule(data.schedule || null);
            setSummary(data.summary || {});
            setRecords(Array.isArray(data.records) ? data.records : []);
        } catch (err) {
            toast.error(err.message || "Unable to load attendance.");
        } finally {
            setLoading(false);
        }
    }, [month, year, navigate, role, toast]);

    useEffect(() => {
        loadAttendance();
    }, [loadAttendance]);

    const handleCheckAction = async (action) => {
        const token = getAuthToken(role);
        if (!token || submitting) return;
        try {
            setSubmitting(true);
            const res = await fetch(`${API_URL}/api/${role}/attendance/${action}`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || `Failed to ${action}.`);
            toast.success(data.message);
            await loadAttendance();
        } catch (err) {
            toast.error(err.message || "Attendance action failed.");
        } finally {
            setSubmitting(false);
        }
    };

    const isFullDayLeave =
        todayRecord &&
        (todayRecord.status === "Paid Leave" || todayRecord.status === "Unpaid Leave");
    const canCheckIn = !isFullDayLeave && !todayRecord?.check_in_time;
    const canCheckOut = !isFullDayLeave && Boolean(todayRecord?.check_in_time) && !todayRecord?.check_out_time;

    return (
        <div className="emp-att-page">
            <header className="emp-att-header">
                <button
                    type="button"
                    className="emp-att-back"
                    onClick={() => navigate(role === "rector" ? "/rector/dashboard" : "/staff/dashboard")}
                >
                    ← Dashboard
                </button>
                <div>
                    <h1>My Attendance</h1>
                    <p>
                        {schedule
                            ? `Shift: ${schedule.shift_name} (${String(schedule.shift_start).slice(0, 5)} – ${String(
                                  schedule.shift_end
                              ).slice(0, 5)}${schedule.is_overnight ? " Overnight" : ""})`
                            : "Track your daily check-in, check-out, and monthly attendance."}
                    </p>
                </div>
            </header>

            <main className="emp-att-main">
                <section className="emp-att-today-card">
                    <div>
                        <span className="emp-att-eyebrow">TODAY&apos;S SHIFT ({formatDate(todayDate)})</span>
                        <h2>{todayRecord?.status || "Not Marked"}</h2>
                        <div className="emp-att-times">
                            <span>Check In: <strong>{todayRecord?.check_in_time || "—"}</strong></span>
                            <span>Check Out: <strong>{todayRecord?.check_out_time || "—"}</strong></span>
                            <span>Duration: <strong>{formatDuration(todayRecord?.working_minutes)}</strong></span>
                        </div>
                    </div>
                    <div className="emp-att-today-actions">
                        <button
                            type="button"
                            className="emp-att-btn in"
                            disabled={!canCheckIn || submitting}
                            onClick={() => handleCheckAction("check-in")}
                        >
                            {submitting && canCheckIn ? "Checking In..." : "Check In"}
                        </button>
                        <button
                            type="button"
                            className="emp-att-btn out"
                            disabled={!canCheckOut || submitting}
                            onClick={() => handleCheckAction("check-out")}
                        >
                            {submitting && canCheckOut ? "Checking Out..." : "Check Out"}
                        </button>
                    </div>
                </section>

                <section className="emp-att-summary">
                    <div className="emp-att-stat">
                        <small>Scheduled Working Days</small>
                        <strong>{summary.scheduledWorkingDays || 0}</strong>
                    </div>
                    <div className="emp-att-stat">
                        <small>Present Days</small>
                        <strong>{summary.presentDays || 0}</strong>
                    </div>
                    <div className="emp-att-stat">
                        <small>Paid Leave</small>
                        <strong>{summary.paidLeaveDays || 0}</strong>
                    </div>
                    <div className="emp-att-stat">
                        <small>Unpaid Leave / Absent</small>
                        <strong>{(summary.unpaidLeaveDays || 0) + (summary.absentDays || 0)}</strong>
                    </div>
                </section>

                <section className="emp-att-card">
                    <div className="emp-att-card-head">
                        <h2>Attendance History</h2>
                        <div className="emp-att-filters">
                            <select value={month} onChange={(e) => setMonth(Number(e.target.value))}>
                                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                                    <option key={m} value={m}>
                                        {new Date(2026, m - 1, 1).toLocaleString("en-IN", { month: "long" })}
                                    </option>
                                ))}
                            </select>
                            <select value={year} onChange={(e) => setYear(Number(e.target.value))}>
                                {[now.getFullYear() - 1, now.getFullYear(), now.getFullYear() + 1].map((y) => (
                                    <option key={y} value={y}>{y}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {loading ? (
                        <div className="emp-att-loading">Loading attendance records...</div>
                    ) : records.length === 0 ? (
                        <div className="emp-att-empty">No attendance records found for the selected month.</div>
                    ) : (
                        <div className="emp-att-table-wrap">
                            <table className="emp-att-table">
                                <thead>
                                    <tr>
                                        <th>Date</th>
                                        <th>Shift</th>
                                        <th>Check In</th>
                                        <th>Check Out</th>
                                        <th>Working Duration</th>
                                        <th>Status</th>
                                        <th>Verification</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {records.map((r) => (
                                        <tr key={r.id}>
                                            <td><strong>{formatDate(r.attendance_date)}</strong></td>
                                            <td>{r.shift_name || "General Shift"}</td>
                                            <td>{r.check_in_time || "—"}</td>
                                            <td>{r.check_out_time || "—"}</td>
                                            <td>{formatDuration(r.working_minutes)}</td>
                                            <td>
                                                <span className={`emp-att-badge is-${String(r.status || "").toLowerCase().replace(/\s+/g, "-")}`}>
                                                    {r.status}
                                                </span>
                                            </td>
                                            <td>{r.verification_status || "unverified"}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </main>

            <footer className="emp-att-footer">
                <span>© 2026 Hostel Management System. All rights reserved.</span>
                <span>{role === "rector" ? "Rector Panel" : "Staff Panel"}</span>
            </footer>
        </div>
    );
}
