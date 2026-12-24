import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    clearStaffSession,
    formatCricketDateIST,
    formatCricketTime12h,
    getStaffToken
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = API_ORIGIN;

const getAttendanceBadge = (status) => {
    const s = String(status || "").toLowerCase();
    if (s === "present") return "scb-badge scb-badge-green";
    if (s === "absent") return "scb-badge scb-badge-red";
    if (s === "late" || s === "half day") return "scb-badge scb-badge-amber";
    return "scb-badge scb-badge-slate";
};

export default function StaffCricketAttendance() {
    const navigate = useNavigate();
    const [month, setMonth] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [records, setRecords] = useState([]);
    const [summary, setSummary] = useState({
        totalDays: 0,
        presentDays: 0,
        absentDays: 0,
        leaveDays: 0,
        lateDays: 0,
        halfDays: 0
    });

    const loadAttendance = useCallback(async (selectedMonth = month) => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            setError("");
            const query = selectedMonth ? `?month=${encodeURIComponent(selectedMonth)}` : "";
            const res = await fetch(`${API_URL}/api/staff/cricket-box/attendance${query}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearStaffSession();
                navigate("/staff/login", { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to fetch attendance records.");
            }
            setSummary(data.summary || {
                totalDays: 0,
                presentDays: 0,
                absentDays: 0,
                leaveDays: 0,
                lateDays: 0,
                halfDays: 0
            });
            setRecords(Array.isArray(data.records) ? data.records : []);
        } catch (err) {
            setError(err.message || "Unable to fetch attendance records.");
        } finally {
            setLoading(false);
        }
    }, [month, navigate]);

    useEffect(() => {
        const timer = setTimeout(() => loadAttendance(month), 0);
        return () => clearTimeout(timer);
    }, [loadAttendance, month]);

    const leaveAndLate = Number(summary.leaveDays || 0) + Number(summary.lateDays || 0) + Number(summary.halfDays || 0);

    return (
        <CricketStaffLayout
            eyebrow="STAFF SERVICES"
            title="Attendance"
            subtitle="View your official hostel duty attendance summary and monthly records."
        >
            {error && (
                <div className="scb-alert scb-alert-error" role="alert">
                    <CricketStaffIcon name="alert" />
                    <span>{error}</span>
                </div>
            )}

            <section className="scb-stats-grid">
                <article className="scb-stat-card">
                    <div className="scb-stat-icon slate">
                        <CricketStaffIcon name="attendance" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Total Working Days</small>
                        <strong>{Number(summary.totalDays || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon">
                        <CricketStaffIcon name="check-circle" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Present Days</small>
                        <strong>{Number(summary.presentDays || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon red">
                        <CricketStaffIcon name="alert" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Absent Days</small>
                        <strong>{Number(summary.absentDays || 0)}</strong>
                    </div>
                </article>
                <article className="scb-stat-card">
                    <div className="scb-stat-icon amber">
                        <CricketStaffIcon name="clock" />
                    </div>
                    <div className="scb-stat-info">
                        <small>Leave / Late</small>
                        <strong>{leaveAndLate}</strong>
                    </div>
                </article>
            </section>

            <section className="scb-card">
                <div className="scb-card-header">
                    <div className="scb-card-header-left">
                        <h3>Attendance Records</h3>
                        <span>{records.length} record{records.length !== 1 ? "s" : ""} found</span>
                    </div>
                </div>

                <div className="scb-filter-bar">
                    <div className="scb-filter-field" style={{ maxWidth: "240px" }}>
                        <label htmlFor="att-month">Filter by Month</label>
                        <input
                            id="att-month"
                            className="scb-input"
                            type="month"
                            value={month}
                            onChange={(e) => setMonth(e.target.value)}
                        />
                    </div>
                    <button
                        type="button"
                        className="scb-btn-outline"
                        onClick={() => setMonth("")}
                    >
                        All Months
                    </button>
                </div>

                {loading ? (
                    <div className="scb-loading">
                        <div className="scb-spinner" />
                        <span>Loading attendance records...</span>
                    </div>
                ) : records.length === 0 ? (
                    <div className="scb-empty">
                        <CricketStaffIcon name="attendance" />
                        <h4>No Attendance Records Yet</h4>
                        <p>No duty attendance records exist for the selected period.</p>
                    </div>
                ) : (
                    <div className="scb-table-wrap">
                        <table className="scb-table" style={{ minWidth: "680px" }}>
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Status</th>
                                    <th>Check In</th>
                                    <th>Check Out</th>
                                    <th>Remarks</th>
                                </tr>
                            </thead>
                            <tbody>
                                {records.map((rec) => (
                                    <tr key={rec.id}>
                                        <td><strong>{formatCricketDateIST(rec.attendance_date)}</strong></td>
                                        <td>
                                            <span className={getAttendanceBadge(rec.status)}>
                                                {rec.status}
                                            </span>
                                        </td>
                                        <td>{formatCricketTime12h(rec.check_in_time)}</td>
                                        <td>{formatCricketTime12h(rec.check_out_time)}</td>
                                        <td>{rec.remarks || "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </CricketStaffLayout>
    );
}
