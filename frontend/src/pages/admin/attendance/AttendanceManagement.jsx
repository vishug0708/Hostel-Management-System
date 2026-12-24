import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useToast } from "../../components/common/ToastContext";
import "./AttendanceManagement.css";

const API_URL = API_ORIGIN;

const TABS = [
    { key: "staff", label: "Staff Attendance" },
    { key: "rector", label: "Rector Attendance" },
    { key: "daily", label: "Daily Attendance" },
    { key: "monthly", label: "Monthly Attendance" },
    { key: "settings", label: "Attendance Settings" }
];

const STATUS_OPTIONS = [
    "Present",
    "Absent",
    "Paid Leave",
    "Unpaid Leave",
    "Half Day",
    "Late",
    "Weekly Off",
    "Holiday",
    "Not Marked"
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatDuration(min) {
    const m = Number(min || 0);
    if (m <= 0) return "—";
    return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export default function AttendanceManagement() {
    const navigate = useNavigate();
    const toast = useToast();

    const now = new Date();
    const todayIso = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }))
        .toISOString()
        .slice(0, 10);

    const [activeTab, setActiveTab] = useState("daily");
    const [dateFilter, setDateFilter] = useState(todayIso);
    const [month, setMonth] = useState(now.getMonth() + 1);
    const [year, setYear] = useState(now.getFullYear());
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);

    const [records, setRecords] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [schedules, setSchedules] = useState([]);
    const [auditLogs, setAuditLogs] = useState([]);

    const [editTarget, setEditTarget] = useState(null);
    const [savingEdit, setSavingEdit] = useState(false);

    const [scheduleForm, setScheduleForm] = useState({
        person_type: "staff",
        person_id: "",
        shift_name: "General Shift",
        shift_start: "09:00",
        shift_end: "18:00",
        is_overnight: false,
        weekly_off_day: 0,
        grace_minutes: 15
    });

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const loadAttendance = useCallback(async () => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            const params = new URLSearchParams({ month: String(month), year: String(year) });
            if (activeTab === "daily" && dateFilter) params.set("date", dateFilter);
            if (activeTab === "staff") params.set("person_type", "staff");
            if (activeTab === "rector") params.set("person_type", "rector");

            const res = await fetch(`${API_URL}/api/admin/attendance?${params.toString()}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401 || res.status === 403) {
                handleLogout();
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to load attendance.");
            setRecords(data.records || []);
            setEmployees(data.employees || []);
            setSchedules(data.schedules || []);
            setAuditLogs(data.auditLogs || []);
        } catch (err) {
            toast.error(err.message || "Unable to load attendance data.");
        } finally {
            setLoading(false);
        }
    }, [activeTab, dateFilter, month, year, navigate, toast]);

    useEffect(() => {
        loadAttendance();
    }, [loadAttendance]);

    const dailyRows = useMemo(() => {
        const recMap = new Map();
        for (const r of records) {
            if (r.attendance_date === dateFilter) {
                recMap.set(`${r.person_type}-${r.staff_id}`, r);
            }
        }
        const q = search.trim().toLowerCase();
        return employees
            .map((emp) => {
                const existing = recMap.get(`${emp.person_type}-${emp.id}`);
                return (
                    existing || {
                        id: `missing-${emp.person_type}-${emp.id}`,
                        person_type: emp.person_type,
                        staff_id: emp.id,
                        person_name: emp.person_name,
                        person_code: emp.person_code,
                        person_role: emp.person_role,
                        attendance_date: dateFilter,
                        shift_name: "General Shift",
                        check_in_time: null,
                        check_out_time: null,
                        working_minutes: 0,
                        status: "Not Marked",
                        verification_status: "unverified"
                    }
                );
            })
            .filter(
                (r) =>
                    !q ||
                    String(r.person_name || "").toLowerCase().includes(q) ||
                    String(r.person_code || "").toLowerCase().includes(q)
            );
    }, [employees, records, dateFilter, search]);

    const monthlyReportRows = useMemo(() => {
        const map = new Map();
        for (const emp of employees) {
            map.set(`${emp.person_type}-${emp.id}`, {
                ...emp,
                present: 0,
                paidLeave: 0,
                unpaidLeave: 0,
                absent: 0,
                halfDay: 0,
                late: 0
            });
        }
        for (const r of records) {
            const key = `${r.person_type}-${r.staff_id}`;
            const entry = map.get(key);
            if (!entry) continue;
            if (r.status === "Present") entry.present += 1;
            else if (r.status === "Late") entry.late += 1;
            else if (r.status === "Paid Leave") entry.paidLeave += 1;
            else if (r.status === "Unpaid Leave") entry.unpaidLeave += 1;
            else if (r.status === "Absent") entry.absent += 1;
            else if (r.status === "Half Day") entry.halfDay += 1;
        }
        const q = search.trim().toLowerCase();
        return Array.from(map.values()).filter(
            (e) =>
                !q ||
                String(e.person_name || "").toLowerCase().includes(q) ||
                String(e.person_code || "").toLowerCase().includes(q)
        );
    }, [employees, records, search]);

    const filteredRecords = useMemo(() => {
        const q = search.trim().toLowerCase();
        return records.filter(
            (r) =>
                !q ||
                String(r.person_name || "").toLowerCase().includes(q) ||
                String(r.person_code || "").toLowerCase().includes(q)
        );
    }, [records, search]);

    const handleSaveVerification = async (e) => {
        e.preventDefault();
        if (!editTarget || savingEdit) return;
        const token = localStorage.getItem("adminToken");
        if (!token) return;
        if (String(editTarget.reason || "").trim().length < 3) {
            toast.error("Verification/correction reason is required.");
            return;
        }
        try {
            setSavingEdit(true);
            const res = await fetch(`${API_URL}/api/admin/attendance/verify`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    person_type: editTarget.person_type,
                    person_id: editTarget.staff_id,
                    attendance_date: editTarget.attendance_date,
                    status: editTarget.status,
                    check_in_time: editTarget.check_in_time || null,
                    check_out_time: editTarget.check_out_time || null,
                    reason: editTarget.reason.trim()
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to update attendance.");
            toast.success(data.message);
            setEditTarget(null);
            await loadAttendance();
        } catch (err) {
            toast.error(err.message || "Unable to update attendance.");
        } finally {
            setSavingEdit(false);
        }
    };

    const handleSaveSchedule = async (e) => {
        e.preventDefault();
        const token = localStorage.getItem("adminToken");
        if (!token || !scheduleForm.person_id) return;
        try {
            const res = await fetch(`${API_URL}/api/admin/attendance/schedules`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    ...scheduleForm,
                    shift_start:
                        scheduleForm.shift_start.length === 5
                            ? `${scheduleForm.shift_start}:00`
                            : scheduleForm.shift_start,
                    shift_end:
                        scheduleForm.shift_end.length === 5
                            ? `${scheduleForm.shift_end}:00`
                            : scheduleForm.shift_end
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to save schedule.");
            toast.success("Employee shift & weekly off updated.");
            await loadAttendance();
        } catch (err) {
            toast.error(err.message || "Unable to save schedule.");
        }
    };

    return (
        <div className="adm-att-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="adm-att-main">
                <header className="adm-att-header">
                    <div>
                        <span className="adm-att-eyebrow">STAFF &amp; RECTOR MANAGEMENT</span>
                        <h1>Attendance Management</h1>
                        <p>Verify daily check-ins, review missing attendance, configure shifts, and sync payroll.</p>
                    </div>
                </header>

                <nav className="adm-att-tabs">
                    {TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            className={`adm-att-tab${activeTab === t.key ? " active" : ""}`}
                            onClick={() => setActiveTab(t.key)}
                        >
                            {t.label}
                        </button>
                    ))}
                </nav>

                {activeTab === "settings" ? (
                    <div className="adm-att-settings-grid">
                        <form className="adm-att-card adm-att-form" onSubmit={handleSaveSchedule}>
                            <h2>Configure Employee Shift &amp; Weekly Off</h2>
                            <div className="adm-att-form-grid">
                                <label>
                                    Employee
                                    <select
                                        value={scheduleForm.person_id ? `${scheduleForm.person_type}-${scheduleForm.person_id}` : ""}
                                        onChange={(e) => {
                                            const [pt, pid] = e.target.value.split("-");
                                            setScheduleForm({ ...scheduleForm, person_type: pt || "staff", person_id: pid || "" });
                                        }}
                                        required
                                    >
                                        <option value="">Select Employee</option>
                                        {employees.map((emp) => (
                                            <option key={`${emp.person_type}-${emp.id}`} value={`${emp.person_type}-${emp.id}`}>
                                                {emp.person_name} ({emp.person_code}) · {emp.person_role}
                                            </option>
                                        ))}
                                    </select>
                                </label>
                                <label>
                                    Shift Name
                                    <input
                                        type="text"
                                        value={scheduleForm.shift_name}
                                        onChange={(e) => setScheduleForm({ ...scheduleForm, shift_name: e.target.value })}
                                    />
                                </label>
                                <label>
                                    Shift Start
                                    <input
                                        type="time"
                                        value={scheduleForm.shift_start}
                                        onChange={(e) => setScheduleForm({ ...scheduleForm, shift_start: e.target.value })}
                                    />
                                </label>
                                <label>
                                    Shift End
                                    <input
                                        type="time"
                                        value={scheduleForm.shift_end}
                                        onChange={(e) => setScheduleForm({ ...scheduleForm, shift_end: e.target.value })}
                                    />
                                </label>
                                <label>
                                    Weekly Off Day
                                    <select
                                        value={scheduleForm.weekly_off_day}
                                        onChange={(e) => setScheduleForm({ ...scheduleForm, weekly_off_day: Number(e.target.value) })}
                                    >
                                        {WEEKDAYS.map((d, idx) => (
                                            <option key={d} value={idx}>{d}</option>
                                        ))}
                                    </select>
                                </label>
                                <label>
                                    Grace Minutes
                                    <input
                                        type="number"
                                        min="0"
                                        value={scheduleForm.grace_minutes}
                                        onChange={(e) => setScheduleForm({ ...scheduleForm, grace_minutes: Number(e.target.value) })}
                                    />
                                </label>
                            </div>
                            <label className="adm-att-check">
                                <input
                                    type="checkbox"
                                    checked={Boolean(scheduleForm.is_overnight)}
                                    onChange={(e) => setScheduleForm({ ...scheduleForm, is_overnight: e.target.checked })}
                                />
                                Overnight Shift (ends next calendar day)
                            </label>
                            <button type="submit" className="adm-att-btn-primary">Save Schedule</button>

                            {schedules.length > 0 && (
                                <div className="adm-sched-list">
                                    <h3>Configured Schedules ({schedules.length})</h3>
                                    {schedules.map((s) => (
                                        <div key={s.id} className="adm-sched-item">
                                            <span>{s.person_type.toUpperCase()} #{s.person_id} · {s.shift_name}</span>
                                            <span>{String(s.shift_start).slice(0, 5)}–{String(s.shift_end).slice(0, 5)} {s.is_overnight ? "(Overnight)" : ""} · Off: {WEEKDAYS[s.weekly_off_day]}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </form>

                        <div className="adm-att-card adm-att-form">
                            <h2>Recent Audit History</h2>
                            <div className="adm-audit-list">
                                {auditLogs.length === 0 ? (
                                    <p className="adm-muted">No attendance audit entries recorded yet.</p>
                                ) : (
                                    auditLogs.map((a) => (
                                        <div key={a.id} className="adm-audit-item">
                                            <strong>{a.person_name || `${a.person_type} #${a.person_id}`} · {a.attendance_date}</strong>
                                            <span>{a.old_status} → {a.new_status} ({a.action_type})</span>
                                            <small>{a.reason}</small>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <section className="adm-att-card">
                        <div className="adm-att-toolbar">
                            <input
                                type="text"
                                placeholder="Search employee name or ID..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <div className="adm-att-toolbar-right">
                                {activeTab === "daily" ? (
                                    <input
                                        type="date"
                                        value={dateFilter}
                                        onChange={(e) => setDateFilter(e.target.value)}
                                    />
                                ) : (
                                    <>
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
                                    </>
                                )}
                            </div>
                        </div>

                        {loading ? (
                            <div className="adm-att-loading">Loading attendance...</div>
                        ) : activeTab === "monthly" ? (
                            <div className="adm-att-table-wrap">
                                <table className="adm-att-table">
                                    <thead>
                                        <tr>
                                            <th>Employee</th>
                                            <th>Present</th>
                                            <th>Late</th>
                                            <th>Paid Leave</th>
                                            <th>Unpaid Leave</th>
                                            <th>Absent</th>
                                            <th>Half Day</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {monthlyReportRows.map((r) => (
                                            <tr key={`${r.person_type}-${r.id}`}>
                                                <td>
                                                    <strong>{r.person_name}</strong>
                                                    <small className="adm-sub">{r.person_code} · {r.person_role}</small>
                                                </td>
                                                <td>{r.present}</td>
                                                <td>{r.late}</td>
                                                <td>{r.paidLeave}</td>
                                                <td>{r.unpaidLeave}</td>
                                                <td>{r.absent}</td>
                                                <td>{r.halfDay}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <div className="adm-att-table-wrap">
                                <table className="adm-att-table">
                                    <thead>
                                        <tr>
                                            <th>Employee</th>
                                            <th>Date</th>
                                            <th>Shift</th>
                                            <th>Check In</th>
                                            <th>Check Out</th>
                                            <th>Duration</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(activeTab === "daily" ? dailyRows : filteredRecords).map((r) => (
                                            <tr key={r.id}>
                                                <td>
                                                    <strong>{r.person_name}</strong>
                                                    <small className="adm-sub">{r.person_code} · {r.person_role}</small>
                                                </td>
                                                <td>{r.attendance_date}</td>
                                                <td>{r.shift_name || "General Shift"}</td>
                                                <td>{r.check_in_time || "—"}</td>
                                                <td>{r.check_out_time || "—"}</td>
                                                <td>{formatDuration(r.working_minutes)}</td>
                                                <td>
                                                    <span className="adm-att-pill">{r.status}</span>
                                                    <small className="adm-sub">{r.verification_status}</small>
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="adm-att-btn-view"
                                                        onClick={() =>
                                                            setEditTarget({
                                                                ...r,
                                                                reason: ""
                                                            })
                                                        }
                                                    >
                                                        Verify / Correct
                                                    </button>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                )}

                <footer className="adm-global-footer">
                    <span>© 2026 Hostel Management System. All rights reserved.</span>
                    <span>Admin Panel</span>
                </footer>
            </main>

            {editTarget && (
                <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="adm-modal">
                        <div className="adm-modal-head">
                            <h3>Verify / Correct Attendance</h3>
                            <button type="button" onClick={() => !savingEdit && setEditTarget(null)}>×</button>
                        </div>
                        <form className="adm-modal-body" onSubmit={handleSaveVerification}>
                            <p style={{ margin: 0 }}>
                                <strong>{editTarget.person_name}</strong> ({editTarget.person_code}) — {editTarget.attendance_date}
                            </p>
                            <div className="adm-att-form-grid">
                                <label>
                                    Attendance Status
                                    <select
                                        value={editTarget.status}
                                        onChange={(e) => setEditTarget({ ...editTarget, status: e.target.value })}
                                    >
                                        {STATUS_OPTIONS.map((st) => (
                                            <option key={st} value={st}>{st}</option>
                                        ))}
                                    </select>
                                </label>
                                <label>
                                    Check In Time
                                    <input
                                        type="time"
                                        value={editTarget.check_in_time ? String(editTarget.check_in_time).slice(0, 5) : ""}
                                        onChange={(e) => setEditTarget({ ...editTarget, check_in_time: e.target.value })}
                                    />
                                </label>
                                <label>
                                    Check Out Time
                                    <input
                                        type="time"
                                        value={editTarget.check_out_time ? String(editTarget.check_out_time).slice(0, 5) : ""}
                                        onChange={(e) => setEditTarget({ ...editTarget, check_out_time: e.target.value })}
                                    />
                                </label>
                            </div>
                            <label className="adm-full-label">
                                Mandatory Reason (Audit Log)
                                <input
                                    type="text"
                                    required
                                    placeholder="Enter verification or correction reason..."
                                    value={editTarget.reason}
                                    onChange={(e) => setEditTarget({ ...editTarget, reason: e.target.value })}
                                />
                            </label>
                            <div className="adm-modal-actions">
                                <button type="button" className="adm-btn-secondary" onClick={() => setEditTarget(null)}>Cancel</button>
                                <button type="submit" className="adm-att-btn-primary" disabled={savingEdit}>
                                    {savingEdit ? "Saving..." : "Save & Recalculate Salary"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
