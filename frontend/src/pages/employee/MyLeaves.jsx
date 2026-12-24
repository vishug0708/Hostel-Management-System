import { API_ORIGIN } from "../../services/environment.js"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useToast } from "../components/common/ToastContext";
import "./MyLeaves.css";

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

function formatDate(d) {
    if (!d) return "-";
    const dt = new Date(`${String(d).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return d;
    return dt.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export default function MyLeaves() {
    const navigate = useNavigate();
    const location = useLocation();
    const toast = useToast();
    const role = resolvePortalRole(location.pathname);

    const [leaves, setLeaves] = useState([]);
    const [balance, setBalance] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showApply, setShowApply] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [cancellingId, setCancellingId] = useState(null);

    const [form, setForm] = useState({
        leave_type: "Casual",
        from_date: "",
        to_date: "",
        day_mode: "Full Day",
        half_day_portion: "First Half",
        reason: "",
        document: null
    });
    const [fieldErrors, setFieldErrors] = useState({});

    const loadLeaves = useCallback(async () => {
        const token = getAuthToken(role);
        if (!token) {
            navigate(`/${role}/login`, { replace: true });
            return;
        }
        try {
            setLoading(true);
            const res = await fetch(`${API_URL}/api/${role}/leaves`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                navigate(`/${role}/login`, { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to load leaves.");
            setLeaves(Array.isArray(data.leaves) ? data.leaves : []);
            setBalance(data.balance || null);
        } catch (err) {
            toast.error(err.message || "Unable to load leave history.");
        } finally {
            setLoading(false);
        }
    }, [navigate, role, toast]);

    useEffect(() => {
        loadLeaves();
    }, [loadLeaves]);

    const estimatedDays = useMemo(() => {
        if (!form.from_date || !form.to_date) return 0;
        if (form.from_date > form.to_date) return 0;
        if (form.day_mode === "Half Day") return form.from_date === form.to_date ? 0.5 : 0;
        const start = new Date(`${form.from_date}T00:00:00Z`);
        const end = new Date(`${form.to_date}T00:00:00Z`);
        return Math.max(0, Math.round((end - start) / 86400000) + 1);
    }, [form.from_date, form.to_date, form.day_mode]);

    const handleApplySubmit = async (e) => {
        e.preventDefault();
        const errs = {};
        if (!form.from_date) errs.from_date = "From Date is required.";
        if (!form.to_date) errs.to_date = "To Date is required.";
        if (form.from_date && form.to_date && form.from_date > form.to_date) {
            errs.to_date = "To Date cannot be earlier than From Date.";
        }
        if (form.day_mode === "Half Day" && form.from_date !== form.to_date) {
            errs.to_date = "Half-day leave must be on a single date.";
        }
        if (String(form.reason || "").trim().length < 5) {
            errs.reason = "Please provide a reason (at least 5 characters).";
        }
        if (Object.keys(errs).length > 0) {
            setFieldErrors(errs);
            return;
        }

        const token = getAuthToken(role);
        if (!token) return;

        try {
            setSubmitting(true);
            setFieldErrors({});
            const fd = new FormData();
            fd.append("leave_type", form.leave_type);
            fd.append("from_date", form.from_date);
            fd.append("to_date", form.to_date);
            fd.append("day_mode", form.day_mode);
            if (form.day_mode === "Half Day") fd.append("half_day_portion", form.half_day_portion);
            fd.append("reason", form.reason.trim());
            if (form.document) fd.append("document", form.document);

            const res = await fetch(`${API_URL}/api/${role}/leaves`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body: fd
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                if (data.field) setFieldErrors({ [data.field]: data.message });
                throw new Error(data.message || "Unable to submit leave request.");
            }
            toast.success("Leave request submitted successfully.");
            setShowApply(false);
            setForm({
                leave_type: "Casual",
                from_date: "",
                to_date: "",
                day_mode: "Full Day",
                half_day_portion: "First Half",
                reason: "",
                document: null
            });
            await loadLeaves();
        } catch (err) {
            toast.error(err.message || "Failed to apply for leave.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleCancelPending = async (leaveId) => {
        const token = getAuthToken(role);
        if (!token || cancellingId) return;
        try {
            setCancellingId(leaveId);
            const res = await fetch(`${API_URL}/api/${role}/leaves/${leaveId}/cancel`, {
                method: "PATCH",
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to cancel leave.");
            toast.success("Pending leave request cancelled.");
            await loadLeaves();
        } catch (err) {
            toast.error(err.message || "Unable to cancel leave request.");
        } finally {
            setCancellingId(null);
        }
    };

    return (
        <div className="emp-leave-page">
            <header className="emp-leave-header">
                <button
                    type="button"
                    className="emp-back-btn"
                    onClick={() => navigate(role === "rector" ? "/rector/dashboard" : "/staff/dashboard")}
                >
                    ← Dashboard
                </button>
                <div>
                    <h1>My Leaves</h1>
                    <p>
                        {balance
                            ? `Casual Remaining: ${balance.casual_remaining} / ${balance.casual_allocated} · Sick Remaining: ${balance.sick_remaining} / ${balance.sick_allocated}`
                            : "View and manage your leave requests."}
                    </p>
                </div>
            </header>

            <main className="emp-leave-main">
                <section className="emp-leave-card">
                    <div className="emp-leave-card-head">
                        <div>
                            <h2>Leave History</h2>
                            <span>{leaves.length} request(s)</span>
                        </div>
                        <button
                            type="button"
                            className="emp-apply-btn"
                            onClick={() => setShowApply(true)}
                        >
                            + Apply Leave
                        </button>
                    </div>

                    {loading ? (
                        <div className="emp-leave-loading">Loading leave history...</div>
                    ) : leaves.length === 0 ? (
                        <div className="emp-leave-empty">
                            <h3>No Leave Requests</h3>
                            <p>Click Apply Leave at the top-right to submit your first leave request.</p>
                        </div>
                    ) : (
                        <div className="emp-leave-table-wrap">
                            <table className="emp-leave-table">
                                <thead>
                                    <tr>
                                        <th>No.</th>
                                        <th>Leave Type</th>
                                        <th>From Date</th>
                                        <th>To Date</th>
                                        <th>Total Days</th>
                                        <th>Paid or Unpaid</th>
                                        <th>Status</th>
                                        <th>Action</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {leaves.map((l, idx) => (
                                        <tr key={l.id}>
                                            <td>{idx + 1}</td>
                                            <td>
                                                <strong>{l.leave_type}</strong>
                                                {l.day_mode === "Half Day" && (
                                                    <small className="emp-sub-meta">
                                                        Half Day ({l.half_day_portion})
                                                    </small>
                                                )}
                                            </td>
                                            <td>{formatDate(l.from_date)}</td>
                                            <td>{formatDate(l.to_date)}</td>
                                            <td>{Number(l.total_days)}</td>
                                            <td>
                                                {l.status === "Approved"
                                                    ? Number(l.paid_days) > 0 && Number(l.unpaid_days) > 0
                                                        ? `Split (${l.paid_days} Paid / ${l.unpaid_days} Unpaid)`
                                                        : Number(l.paid_days) > 0
                                                          ? "Paid"
                                                          : "Unpaid"
                                                    : l.leave_type === "Personal"
                                                      ? "Unpaid"
                                                      : "Pending Policy"}
                                            </td>
                                            <td>
                                                <span className={`emp-status-pill is-${String(l.status).toLowerCase()}`}>
                                                    {l.status}
                                                </span>
                                            </td>
                                            <td>
                                                {l.status === "Pending" ? (
                                                    <button
                                                        type="button"
                                                        className="emp-cancel-btn"
                                                        disabled={cancellingId === l.id}
                                                        onClick={() => handleCancelPending(l.id)}
                                                    >
                                                        {cancellingId === l.id ? "Cancelling..." : "Cancel"}
                                                    </button>
                                                ) : l.admin_decision_reason ? (
                                                    <span className="emp-reason-note" title={l.admin_decision_reason}>
                                                        {l.admin_decision_reason}
                                                    </span>
                                                ) : (
                                                    "—"
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </main>

            {showApply && (
                <div className="emp-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="emp-modal">
                        <div className="emp-modal-head">
                            <h3>Apply for Leave</h3>
                            <button
                                type="button"
                                className="emp-modal-close"
                                onClick={() => !submitting && setShowApply(false)}
                            >
                                ×
                            </button>
                        </div>
                        <form className="emp-modal-form" onSubmit={handleApplySubmit}>
                            <div className="emp-form-grid">
                                <div className="emp-field">
                                    <label>Leave Type</label>
                                    <select
                                        value={form.leave_type}
                                        onChange={(e) => setForm({ ...form, leave_type: e.target.value })}
                                    >
                                        <option value="Casual">Casual Leave</option>
                                        <option value="Sick">Sick Leave</option>
                                        <option value="Emergency">Emergency Leave</option>
                                        <option value="Personal">Personal Leave (Unpaid)</option>
                                    </select>
                                </div>

                                <div className="emp-field">
                                    <label>Duration Mode</label>
                                    <select
                                        value={form.day_mode}
                                        onChange={(e) =>
                                            setForm({
                                                ...form,
                                                day_mode: e.target.value,
                                                to_date:
                                                    e.target.value === "Half Day" && form.from_date
                                                        ? form.from_date
                                                        : form.to_date
                                            })
                                        }
                                    >
                                        <option value="Full Day">Full Day</option>
                                        <option value="Half Day">Half Day</option>
                                    </select>
                                </div>

                                <div className="emp-field">
                                    <label>From Date</label>
                                    <input
                                        type="date"
                                        className={fieldErrors.from_date ? "has-error" : ""}
                                        value={form.from_date}
                                        onChange={(e) => {
                                            setFieldErrors({ ...fieldErrors, from_date: "" });
                                            setForm({
                                                ...form,
                                                from_date: e.target.value,
                                                to_date:
                                                    form.day_mode === "Half Day"
                                                        ? e.target.value
                                                        : form.to_date || e.target.value
                                            });
                                        }}
                                    />
                                    {fieldErrors.from_date && <small className="emp-err-txt">{fieldErrors.from_date}</small>}
                                </div>

                                <div className="emp-field">
                                    <label>To Date</label>
                                    <input
                                        type="date"
                                        className={fieldErrors.to_date ? "has-error" : ""}
                                        disabled={form.day_mode === "Half Day"}
                                        value={form.day_mode === "Half Day" ? form.from_date : form.to_date}
                                        onChange={(e) => {
                                            setFieldErrors({ ...fieldErrors, to_date: "" });
                                            setForm({ ...form, to_date: e.target.value });
                                        }}
                                    />
                                    {fieldErrors.to_date && <small className="emp-err-txt">{fieldErrors.to_date}</small>}
                                </div>

                                {form.day_mode === "Half Day" && (
                                    <div className="emp-field">
                                        <label>Shift Portion</label>
                                        <select
                                            value={form.half_day_portion}
                                            onChange={(e) => setForm({ ...form, half_day_portion: e.target.value })}
                                        >
                                            <option value="First Half">First Half</option>
                                            <option value="Second Half">Second Half</option>
                                        </select>
                                    </div>
                                )}

                                <div className="emp-field">
                                    <label>Calculated Days (excl. Offs/Holidays on submit)</label>
                                    <input type="text" readOnly value={`${estimatedDays} day(s)`} />
                                </div>
                            </div>

                            <div className="emp-field">
                                <label>Reason</label>
                                <textarea
                                    rows={3}
                                    className={fieldErrors.reason ? "has-error" : ""}
                                    placeholder="Enter reason for leave..."
                                    value={form.reason}
                                    onChange={(e) => {
                                        setFieldErrors({ ...fieldErrors, reason: "" });
                                        setForm({ ...form, reason: e.target.value });
                                    }}
                                />
                                {fieldErrors.reason && <small className="emp-err-txt">{fieldErrors.reason}</small>}
                            </div>

                            <div className="emp-field">
                                <label>Supporting Document (Optional)</label>
                                <input
                                    type="file"
                                    accept=".pdf,.png,.jpg,.jpeg"
                                    onChange={(e) => setForm({ ...form, document: e.target.files?.[0] || null })}
                                />
                            </div>

                            <div className="emp-modal-actions">
                                <button
                                    type="button"
                                    className="emp-btn-secondary"
                                    disabled={submitting}
                                    onClick={() => setShowApply(false)}
                                >
                                    Cancel
                                </button>
                                <button type="submit" className="emp-apply-btn" disabled={submitting}>
                                    {submitting ? "Submitting..." : "Submit Leave Request"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <footer className="emp-portal-footer">
                <span>© 2026 Hostel Management System. All rights reserved.</span>
                <span>{role === "rector" ? "Rector Panel" : "Staff Panel"}</span>
            </footer>
        </div>
    );
}
