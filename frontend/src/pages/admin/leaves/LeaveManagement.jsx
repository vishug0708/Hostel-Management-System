import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useToast } from "../../components/common/ToastContext";
import "./LeaveManagement.css";

const API_URL = API_ORIGIN;

const TABS = [
    { key: "staff", label: "Staff Leaves" },
    { key: "rector", label: "Rector Leaves" },
    { key: "pending", label: "Pending Requests" },
    { key: "history", label: "Leave History" },
    { key: "settings", label: "Leave Settings" }
];

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatDate(d) {
    if (!d) return "-";
    const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function LeaveManagement() {
    const navigate = useNavigate();
    const toast = useToast();

    const [activeTab, setActiveTab] = useState("pending");
    const [leaves, setLeaves] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");

    const [detailModal, setDetailModal] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [decisionMode, setDecisionMode] = useState("auto");
    const [decisionReason, setDecisionReason] = useState("");
    const [overrideReason, setOverrideReason] = useState("");

    const [policy, setPolicy] = useState(null);
    const [holidays, setHolidays] = useState([]);
    const [holidayForm, setHolidayForm] = useState({ holiday_date: "", title: "" });
    const [savingPolicy, setSavingPolicy] = useState(false);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const loadData = useCallback(async () => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            const [leavesRes, settingsRes] = await Promise.all([
                fetch(`${API_URL}/api/admin/leaves`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                fetch(`${API_URL}/api/admin/leaves/settings`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            ]);
            if (leavesRes.status === 401 || leavesRes.status === 403) {
                handleLogout();
                return;
            }
            const leavesData = await leavesRes.json();
            const settingsData = await settingsRes.json();
            if (leavesData.success) setLeaves(leavesData.leaves || []);
            if (settingsData.success) {
                setPolicy(settingsData.policy || null);
                setHolidays(settingsData.holidays || []);
            }
        } catch (err) {
            toast.error(err.message || "Failed to load leave management data.");
        } finally {
            setLoading(false);
        }
    }, [navigate, toast]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const filteredLeaves = useMemo(() => {
        const q = search.trim().toLowerCase();
        return leaves.filter((l) => {
            if (activeTab === "staff" && l.person_type !== "staff") return false;
            if (activeTab === "rector" && l.person_type !== "rector") return false;
            if (activeTab === "pending" && l.status !== "Pending") return false;
            if (activeTab === "history" && l.status === "Pending") return false;
            if (!q) return true;
            return (
                String(l.person_name || "").toLowerCase().includes(q) ||
                String(l.person_code || "").toLowerCase().includes(q) ||
                String(l.leave_type || "").toLowerCase().includes(q)
            );
        });
    }, [leaves, activeTab, search]);

    const openDetails = async (leaveId) => {
        const token = localStorage.getItem("adminToken");
        if (!token) return;
        try {
            const res = await fetch(`${API_URL}/api/admin/leaves/${leaveId}/details`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to load details.");
            setDetailModal(data);
            setDecisionMode("auto");
            setDecisionReason("");
            setOverrideReason("");
        } catch (err) {
            toast.error(err.message || "Unable to open leave details.");
        }
    };

    const handleLeaveAction = async (action) => {
        if (!detailModal?.leave || actionLoading) return;
        const token = localStorage.getItem("adminToken");
        if (!token) return;

        if ((action === "reject" || action === "cancel") && decisionReason.trim().length < 3) {
            toast.error("Please enter a valid reason (minimum 3 characters).");
            return;
        }

        try {
            setActionLoading(true);
            const res = await fetch(`${API_URL}/api/admin/leaves/${detailModal.leave.id}/${action}`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    decision_mode: decisionMode,
                    reason: decisionReason.trim(),
                    admin_decision_reason: decisionReason.trim(),
                    policy_override_reason: overrideReason.trim()
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || `Failed to ${action} leave.`);
            toast.success(data.message);
            setDetailModal(null);
            await loadData();
        } catch (err) {
            toast.error(err.message || "Leave action failed.");
        } finally {
            setActionLoading(false);
        }
    };

    const handleSavePolicy = async (e) => {
        e.preventDefault();
        const token = localStorage.getItem("adminToken");
        if (!token || !policy) return;
        try {
            setSavingPolicy(true);
            const res = await fetch(`${API_URL}/api/admin/leaves/settings/policy`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(policy)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to update policy.");
            toast.success("Leave policy updated successfully.");
            setPolicy(data.policy);
        } catch (err) {
            toast.error(err.message || "Unable to save leave policy.");
        } finally {
            setSavingPolicy(false);
        }
    };

    const handleAddHoliday = async (e) => {
        e.preventDefault();
        const token = localStorage.getItem("adminToken");
        if (!token) return;
        try {
            const res = await fetch(`${API_URL}/api/admin/leaves/settings/holidays`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify(holidayForm)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to add holiday.");
            toast.success("Holiday added.");
            setHolidayForm({ holiday_date: "", title: "" });
            await loadData();
        } catch (err) {
            toast.error(err.message || "Unable to save holiday.");
        }
    };

    const handleDeleteHoliday = async (id) => {
        const token = localStorage.getItem("adminToken");
        if (!token) return;
        try {
            const res = await fetch(`${API_URL}/api/admin/leaves/settings/holidays/${id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to delete holiday.");
            toast.success("Holiday removed.");
            await loadData();
        } catch (err) {
            toast.error(err.message || "Unable to remove holiday.");
        }
    };

    return (
        <div className="adm-leave-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="adm-leave-main">
                <header className="adm-leave-header">
                    <div>
                        <span className="adm-leave-eyebrow">STAFF &amp; RECTOR MANAGEMENT</span>
                        <h1>Leave Management</h1>
                        <p>Review, approve, reject, cancel leaves and configure hostel leave policies.</p>
                    </div>
                </header>

                <nav className="adm-leave-tabs">
                    {TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            className={`adm-leave-tab${activeTab === t.key ? " active" : ""}`}
                            onClick={() => setActiveTab(t.key)}
                        >
                            {t.label}
                        </button>
                    ))}
                </nav>

                {activeTab === "settings" ? (
                    <div className="adm-leave-settings-grid">
                        {policy && (
                            <form className="adm-leave-card adm-policy-form" onSubmit={handleSavePolicy}>
                                <h2>Configurable Leave Policy</h2>
                                <div className="adm-policy-fields">
                                    <label>
                                        Casual Leave (Paid Days / Year)
                                        <input
                                            type="number"
                                            min="0"
                                            value={policy.casual_days_per_year}
                                            onChange={(e) => setPolicy({ ...policy, casual_days_per_year: e.target.value })}
                                        />
                                    </label>
                                    <label>
                                        Sick Leave (Paid Days / Year)
                                        <input
                                            type="number"
                                            min="0"
                                            value={policy.sick_days_per_year}
                                            onChange={(e) => setPolicy({ ...policy, sick_days_per_year: e.target.value })}
                                        />
                                    </label>
                                    <label>
                                        Emergency Leave Policy
                                        <select
                                            value={policy.emergency_policy}
                                            onChange={(e) => setPolicy({ ...policy, emergency_policy: e.target.value })}
                                        >
                                            <option value="admin_decision">Admin Decision</option>
                                            <option value="paid">Always Paid</option>
                                            <option value="unpaid">Always Unpaid</option>
                                        </select>
                                    </label>
                                    <label>
                                        Personal Leave Policy
                                        <select
                                            value={policy.personal_policy}
                                            onChange={(e) => setPolicy({ ...policy, personal_policy: e.target.value })}
                                        >
                                            <option value="unpaid">Unpaid</option>
                                            <option value="admin_decision">Admin Decision</option>
                                            <option value="paid">Paid</option>
                                        </select>
                                    </label>
                                    <label>
                                        Default Weekly Off
                                        <select
                                            value={policy.default_weekly_off}
                                            onChange={(e) => setPolicy({ ...policy, default_weekly_off: Number(e.target.value) })}
                                        >
                                            {WEEKDAYS.map((day, idx) => (
                                                <option key={day} value={idx}>{day}</option>
                                            ))}
                                        </select>
                                    </label>
                                </div>

                                <div className="adm-policy-checks">
                                    <label><input type="checkbox" checked={Boolean(policy.allow_half_day)} onChange={(e) => setPolicy({ ...policy, allow_half_day: e.target.checked ? 1 : 0 })} /> Support Half-Day Leave</label>
                                    <label><input type="checkbox" checked={Boolean(policy.excess_paid_becomes_unpaid)} onChange={(e) => setPolicy({ ...policy, excess_paid_becomes_unpaid: e.target.checked ? 1 : 0 })} /> Excess Paid Leave Becomes Unpaid</label>
                                    <label><input type="checkbox" checked={Boolean(policy.exclude_weekly_offs_and_holidays)} onChange={(e) => setPolicy({ ...policy, exclude_weekly_offs_and_holidays: e.target.checked ? 1 : 0 })} /> Exclude Weekly Offs &amp; Holidays</label>
                                    <label><input type="checkbox" checked={Boolean(policy.deduct_unauthorized_absence)} onChange={(e) => setPolicy({ ...policy, deduct_unauthorized_absence: e.target.checked ? 1 : 0 })} /> Deduct Unauthorized Absence in Salary</label>
                                    <label><input type="checkbox" checked={Boolean(policy.allow_negative_balance)} onChange={(e) => setPolicy({ ...policy, allow_negative_balance: e.target.checked ? 1 : 0 })} /> Allow Negative Leave Balance</label>
                                </div>

                                <button type="submit" className="adm-btn-primary" disabled={savingPolicy}>
                                    {savingPolicy ? "Saving..." : "Save Leave Policy"}
                                </button>
                            </form>
                        )}

                        <div className="adm-leave-card adm-policy-form">
                            <h2>Hostel Holidays</h2>
                            <form className="adm-holiday-form" onSubmit={handleAddHoliday}>
                                <input
                                    type="date"
                                    value={holidayForm.holiday_date}
                                    onChange={(e) => setHolidayForm({ ...holidayForm, holiday_date: e.target.value })}
                                    required
                                />
                                <input
                                    type="text"
                                    placeholder="Holiday title (e.g. Republic Day)"
                                    value={holidayForm.title}
                                    onChange={(e) => setHolidayForm({ ...holidayForm, title: e.target.value })}
                                    required
                                />
                                <button type="submit" className="adm-btn-primary">Add</button>
                            </form>

                            <ul className="adm-holiday-list">
                                {holidays.length === 0 ? (
                                    <li className="adm-empty-li">No holidays configured yet.</li>
                                ) : (
                                    holidays.map((h) => (
                                        <li key={h.id}>
                                            <span><strong>{formatDate(h.holiday_date)}</strong> — {h.title}</span>
                                            <button type="button" onClick={() => handleDeleteHoliday(h.id)}>Remove</button>
                                        </li>
                                    ))
                                )}
                            </ul>
                        </div>
                    </div>
                ) : (
                    <section className="adm-leave-card">
                        <div className="adm-leave-toolbar">
                            <input
                                type="text"
                                placeholder="Search employee name, ID or leave type..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                            />
                            <span>{filteredLeaves.length} record(s)</span>
                        </div>

                        {loading ? (
                            <div className="adm-leave-loading">Loading leave requests...</div>
                        ) : filteredLeaves.length === 0 ? (
                            <div className="adm-leave-loading">No leave requests match this view.</div>
                        ) : (
                            <div className="adm-leave-table-wrap">
                                <table className="adm-leave-table">
                                    <thead>
                                        <tr>
                                            <th>Employee</th>
                                            <th>Type</th>
                                            <th>From</th>
                                            <th>To</th>
                                            <th>Days</th>
                                            <th>Paid / Unpaid</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredLeaves.map((l) => (
                                            <tr key={l.id}>
                                                <td>
                                                    <strong>{l.person_name || `ID-${l.person_id}`}</strong>
                                                    <small className="adm-sub">{l.person_code} · {l.person_type === "rector" ? "Rector" : l.person_role}</small>
                                                </td>
                                                <td>
                                                    {l.leave_type}
                                                    {l.day_mode === "Half Day" && (
                                                        <small className="adm-sub">Half Day ({l.half_day_portion})</small>
                                                    )}
                                                </td>
                                                <td>{formatDate(l.from_date)}</td>
                                                <td>{formatDate(l.to_date)}</td>
                                                <td>{Number(l.total_days)}</td>
                                                <td>
                                                    {l.status === "Approved"
                                                        ? `${l.paid_days} Paid / ${l.unpaid_days} Unpaid`
                                                        : "—"}
                                                </td>
                                                <td>
                                                    <span className={`adm-pill is-${String(l.status).toLowerCase()}`}>{l.status}</span>
                                                </td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="adm-btn-view"
                                                        onClick={() => openDetails(l.id)}
                                                    >
                                                        Review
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

            {detailModal?.leave && (
                <div className="adm-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="adm-modal">
                        <div className="adm-modal-head">
                            <h3>Leave Request Review</h3>
                            <button type="button" onClick={() => setDetailModal(null)}>×</button>
                        </div>
                        <div className="adm-modal-body">
                            <div className="adm-modal-grid">
                                <div><small>Employee</small><strong>{detailModal.leave.person_name} ({detailModal.leave.person_code})</strong></div>
                                <div><small>Role</small><strong>{detailModal.leave.person_role}</strong></div>
                                <div><small>Leave Type</small><strong>{detailModal.leave.leave_type} ({detailModal.leave.day_mode})</strong></div>
                                <div><small>Dates</small><strong>{formatDate(detailModal.leave.from_date)} – {formatDate(detailModal.leave.to_date)} ({detailModal.leave.total_days}d)</strong></div>
                                <div><small>Casual Balance</small><strong>{detailModal.balance?.casual_remaining} / {detailModal.balance?.casual_allocated} left</strong></div>
                                <div><small>Sick Balance</small><strong>{detailModal.balance?.sick_remaining} / {detailModal.balance?.sick_allocated} left</strong></div>
                            </div>

                            <div className="adm-reason-box">
                                <small>Employee Reason</small>
                                <p>{detailModal.leave.reason}</p>
                                {detailModal.leave.document_path && (
                                    <a href={`${API_URL}${detailModal.leave.document_path}`} target="_blank" rel="noreferrer">
                                        View Supporting Document
                                    </a>
                                )}
                            </div>

                            {detailModal.leave.status === "Pending" && (
                                <>
                                    <div className="adm-decision-row">
                                        <label>
                                            Paid / Unpaid Decision
                                            <select value={decisionMode} onChange={(e) => setDecisionMode(e.target.value)}>
                                                <option value="auto">Follow Leave Policy &amp; Balance</option>
                                                <option value="paid">Approve as Paid</option>
                                                <option value="unpaid">Approve as Unpaid</option>
                                            </select>
                                        </label>
                                        {decisionMode !== "auto" && (
                                            <label>
                                                Policy Override Reason (if overriding)
                                                <input
                                                    type="text"
                                                    placeholder="Reason for override..."
                                                    value={overrideReason}
                                                    onChange={(e) => setOverrideReason(e.target.value)}
                                                />
                                            </label>
                                        )}
                                    </div>
                                    <label className="adm-full-label">
                                        Approval / Rejection Reason
                                        <input
                                            type="text"
                                            placeholder="Required for rejection, optional for approval..."
                                            value={decisionReason}
                                            onChange={(e) => setDecisionReason(e.target.value)}
                                        />
                                    </label>
                                    <div className="adm-modal-actions">
                                        <button type="button" className="adm-btn-danger" disabled={actionLoading} onClick={() => handleLeaveAction("reject")}>Reject</button>
                                        <button type="button" className="adm-btn-primary" disabled={actionLoading} onClick={() => handleLeaveAction("approve")}>Approve Leave</button>
                                    </div>
                                </>
                            )}

                            {detailModal.leave.status === "Approved" && (
                                <>
                                    <label className="adm-full-label">
                                        Cancellation Authorization Reason
                                        <input
                                            type="text"
                                            placeholder="Required reason to cancel approved leave..."
                                            value={decisionReason}
                                            onChange={(e) => setDecisionReason(e.target.value)}
                                        />
                                    </label>
                                    <div className="adm-modal-actions">
                                        <button type="button" className="adm-btn-danger" disabled={actionLoading} onClick={() => handleLeaveAction("cancel")}>
                                            Cancel Approved Leave &amp; Restore Balance
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
