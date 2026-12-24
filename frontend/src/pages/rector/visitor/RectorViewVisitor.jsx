import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import VisitorAvatar from "../../components/VisitorAvatar";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";
import "../../student/visitor/Visitor.css";
import "./RectorVisitors.css";

const API_URL = API_ORIGIN;

const RECTOR_MENU = [
  { label: "Dashboard", icon: "📊", path: "/rector/dashboard" },
  { label: "Manage Rooms", icon: "🛏️", path: "/rector/rooms" },
  { label: "Gate Pass", icon: "🎫", path: "/rector/gatepass" },
  { label: "Parent / Visitor", icon: "👥", path: "/rector/parent-visitor", active: true },
  { label: "Hostel Cancellation", icon: "📤", path: "/rector/hostel-cancellation" },
  { label: "Leave Requests", icon: "📝", path: "/rector/leaves" },
  { label: "Complaints", icon: "🛠️", path: "/rector/complaints" },
  { label: "Cricket Box", icon: "🏏", path: "/rector/cricket-box" },
  { label: "Announcements", icon: "📢", path: "/rector/announcements" },
  { label: "My Salary", icon: "💰", path: "/rector/salary" }
];

const RectorViewVisitor = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [approving, setApproving] = useState(false);
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [resendingMemberId, setResendingMemberId] = useState(null);

  const getToken = () =>
    localStorage.getItem("rectorToken") || localStorage.getItem("token");

  const fetchDetail = useCallback(async (showSpinner = false) => {
    const token = getToken();
    if (!token) {
      navigate("/rector/login", { replace: true });
      return;
    }

    try {
      if (showSpinner) setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/rector/visitors/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem("rectorToken");
        localStorage.removeItem("rector");
        navigate("/rector/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load visitor request details.");
      }

      setRequest(data.request);
    } catch (err) {
      setError(err.message || "Unable to fetch visitor request.");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchDetail(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchDetail]);

  const exceedsMaxExitTime = Boolean(
    request?.scheduled_exit_time && String(request.scheduled_exit_time) > "23:30:00"
  );

  const handleApprove = async () => {
    if (approving || rejecting || exceedsMaxExitTime) return;
    const token = getToken();
    if (!token) return;

    try {
      setApproving(true);
      setError("");
      setNotice("");

      const res = await fetch(`${API_URL}/api/rector/visitors/${id}/approve`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        }
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to approve request.");
      }

      setRequest(data.request);
      setNotice(data.message || "Visitor request approved.");
    } catch (err) {
      setError(err.message || "Unable to approve request.");
    } finally {
      setApproving(false);
    }
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (rejecting || approving) return;
    if (rejectReason.trim().length < 5) {
      setError("Please enter a rejection reason of at least 5 characters.");
      return;
    }

    const token = getToken();
    if (!token) return;

    try {
      setRejecting(true);
      setError("");
      setNotice("");

      const res = await fetch(`${API_URL}/api/rector/visitors/${id}/reject`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ rejection_reason: rejectReason.trim() })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to reject request.");
      }

      setRequest(data.request);
      setShowRejectBox(false);
      setNotice(data.message || "Visitor request rejected.");
    } catch (err) {
      setError(err.message || "Unable to reject request.");
    } finally {
      setRejecting(false);
    }
  };

  const handleResendEmail = async (memberId = null) => {
    const token = getToken();
    if (!token) return;
    try {
      setResendingMemberId(memberId || "all");
      setError("");
      setNotice("");

      const res = await fetch(`${API_URL}/api/rector/visitors/${id}/resend-emails`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(memberId ? { member_id: memberId } : {})
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to resend email.");
      }

      setRequest(data.request);
      setNotice(data.message || "Visitor emails resent.");
    } catch (err) {
      setError(err.message || "Email resend failed.");
    } finally {
      setResendingMemberId(null);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("rectorToken");
    localStorage.removeItem("rector");
    navigate("/rector/login", { replace: true });
  };

  return (
    <div className="rv-page">
      {mobileMenuOpen && (
        <div
          className="rv-overlay active"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`rv-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="rv-brand">
          <div className="rv-brand-icon">🏠</div>
          <div>
            <strong>Hostel</strong>
            <span>Rector Portal</span>
          </div>
        </div>

        <nav className="rv-nav">
          {RECTOR_MENU.map((item) => (
            <button
              key={item.path}
              type="button"
              className={item.active ? "active" : ""}
              onClick={() => {
                setMobileMenuOpen(false);
                navigate(item.path);
              }}
            >
              <span>{item.icon}</span>
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <button type="button" className="rv-logout" onClick={handleLogout}>
          <span>🚪</span>
          <span>Logout</span>
        </button>
      </aside>

      <main className="rv-main">
        <div className="rv-mobile-bar">
          <div className="rv-mobile-left">
            <button
              type="button"
              className="rv-hamburger"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Open navigation menu"
            >
              ☰
            </button>
            <div className="rv-mobile-brand">
              <strong>Hostel</strong>
              <span>Rector Portal</span>
            </div>
          </div>
        </div>

        <header className="rv-header">
          <div>
            <span className="rv-eyebrow">RECTOR VISITOR REVIEW</span>
            <h1>{request?.request_code || "Visitor Request"}</h1>
            <p>Inspect student and visitor profiles, make approval decisions, and track security scans.</p>
          </div>
          <button
            type="button"
            className="rv-btn-secondary"
            onClick={() => navigate("/rector/parent-visitor")}
          >
            ← Back to Visitor Requests
          </button>
        </header>

        {notice && (
          <div className="rv-success-banner" role="status">
            {notice}
          </div>
        )}

        {error && (
          <div className="rv-error-banner" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => fetchDetail(true)}>
              Refresh
            </button>
          </div>
        )}

        {loading ? (
          <section className="rv-section-card">
            <div className="vp-skeleton-row" />
            <div className="vp-skeleton-row" />
          </section>
        ) : request ? (
          <>
            <section className="vp-hero-banner">
              <div>
                <small>{request.hostel_name} · PARENT / VISITOR REQUEST</small>
                <h2>
                  {request.request_code} — {request.student_name}
                </h2>
                <p>
                  Visit Date: {request.visit_date_display} · {request.scheduled_entry_display} to{" "}
                  {request.scheduled_exit_display} IST
                </p>
              </div>
              <div className="vp-hero-badges">
                <span className={getVisitorBadgeClass(request.rector_status)}>
                  Rector: {request.rector_status}
                </span>
                <span className={getVisitorBadgeClass(request.visit_status)}>
                  Visit: {request.visit_status}
                </span>
              </div>
            </section>

            {/* MODERATION ACTIONS WHEN PENDING */}
            {request.rector_status === "Pending" && (
              <section className="rv-section-card">
                <div className="rv-decision-box">
                  <div>
                    <span className="rv-eyebrow">RECTOR DECISION REQUIRED</span>
                    <h2 style={{ margin: "4px 0" }}>Approve or Reject Visitor Request</h2>
                    <p style={{ margin: 0, color: "#475569", fontSize: "13.5px" }}>
                      Approving generates unique QR passes (VP-...-01 / -02) valid until{" "}
                      {request.scheduled_exit_display} on {request.visit_date_display} IST (maximum allowed 11:30 PM).
                    </p>
                  </div>

                  {exceedsMaxExitTime && (
                    <div className="rv-error-banner" role="alert">
                      <span>
                        Visitor exit time cannot be later than 11:30 PM. Approval is blocked for this schedule; you may reject this request.
                      </span>
                    </div>
                  )}

                  <div className="rv-decision-actions">
                    <button
                      type="button"
                      className="rv-btn-primary"
                      disabled={approving || rejecting || exceedsMaxExitTime}
                      onClick={handleApprove}
                    >
                      {approving ? "Approving & Generating Passes..." : "✓ Approve Request"}
                    </button>
                    <button
                      type="button"
                      className="rv-btn-danger"
                      disabled={approving || rejecting}
                      onClick={() => setShowRejectBox((prev) => !prev)}
                    >
                      ✕ Reject Request
                    </button>
                  </div>

                  {showRejectBox && (
                    <form onSubmit={handleRejectSubmit} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                      <label htmlFor="rv-reject-reason" style={{ fontWeight: 700, fontSize: "13px" }}>
                        Mandatory Rejection Reason *
                      </label>
                      <textarea
                        id="rv-reject-reason"
                        className="rv-reject-textarea"
                        rows={3}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="Explain clearly why this visitor request is rejected..."
                        required
                      />
                      <div className="rv-decision-actions">
                        <button
                          type="submit"
                          className="rv-btn-danger"
                          disabled={rejecting}
                        >
                          {rejecting ? "Submitting Rejection..." : "Confirm Rejection"}
                        </button>
                        <button
                          type="button"
                          className="rv-btn-secondary"
                          onClick={() => setShowRejectBox(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </section>
            )}

            {request.rector_status === "Rejected" && (
              <div className="rv-error-banner">
                <span>
                  <strong>Rejected By:</strong> {request.rejected_by_rector_name || "Rector"} ·{" "}
                  <strong>Reason:</strong> {request.rejection_reason}
                </span>
              </div>
            )}

            <div className="vp-details-grid">
              <section className="rv-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="rv-eyebrow">STUDENT INFORMATION</span>
                    <h2>Applicant Details</h2>
                  </div>
                </div>
                <div className="vp-kv-list">
                  <div className="vp-kv">
                    <span>Student Name</span>
                    <strong>{request.student_name}</strong>
                  </div>
                  <div className="vp-kv">
                    <span>Hostel &amp; Room</span>
                    <strong>
                      {request.hostel_name} · {request.room_no || "N/A"}
                      {request.block ? ` (${request.block})` : ""}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Mobile</span>
                    <strong>{request.student_mobile || "—"}</strong>
                  </div>
                  <div className="vp-kv">
                    <span>Email</span>
                    <strong>{request.student_email || "—"}</strong>
                  </div>
                </div>
              </section>

              <section className="rv-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="rv-eyebrow">VISIT SCHEDULE</span>
                    <h2>Timing &amp; Purpose</h2>
                  </div>
                </div>
                <div className="vp-kv-list">
                  <div className="vp-kv">
                    <span>Entry Date &amp; Time (IST)</span>
                    <strong>
                      {request.visit_date_display}, {request.scheduled_entry_display}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Exit Date &amp; Time (IST)</span>
                    <strong>
                      {request.visit_date_display}, {request.scheduled_exit_display}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Submitted On (IST)</span>
                    <strong>{request.created_at_ist}</strong>
                  </div>
                  <div className="vp-kv">
                    <span>Approved By</span>
                    <strong>{request.approved_by_rector_name || "—"}</strong>
                  </div>
                  <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                    <span>Purpose of Visit</span>
                    <strong>{request.purpose}</strong>
                  </div>
                </div>
              </section>
            </div>

            <section className="rv-section-card">
              <div className="vp-section-title">
                <div>
                  <span className="rv-eyebrow">VISITOR PROFILES &amp; MONITORING</span>
                  <h2>Individual Visitors ({request.total_visitors})</h2>
                </div>
                {request.rector_status === "Approved" &&
                  request.visitors?.some((v) => v.email_status !== "Sent") && (
                    <button
                      type="button"
                      className="rv-btn-secondary"
                      disabled={resendingMemberId !== null}
                      onClick={() => handleResendEmail(null)}
                    >
                      {resendingMemberId === "all" ? "Resending..." : "✉ Retry Failed Emails"}
                    </button>
                  )}
              </div>

              <div className="vp-member-cards-grid">
                {(request.visitors || []).map((member) => (
                  <article key={member.id} className="vp-member-card">
                    <div className="vp-member-header">
                      <div className="vp-member-identity">
                        <VisitorAvatar src={member.photo_url} name={member.full_name} />
                        <div>
                          <h3>{member.full_name}</h3>
                          <span>
                            Visitor {member.visitor_number} · {member.relationship}
                          </span>
                          {member.pass_code && (
                            <span style={{ color: "#0f766e", fontWeight: 700 }}>
                              Pass ID: {member.pass_code}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className={getVisitorBadgeClass(member.visit_status)}>
                        {member.visit_status}
                      </span>
                    </div>

                    <div className="vp-kv-list">
                      <div className="vp-kv">
                        <span>Mobile</span>
                        <strong>{member.phone}</strong>
                      </div>
                      <div className="vp-kv">
                        <span>Email</span>
                        <strong>{member.email}</strong>
                      </div>
                      <div className="vp-kv">
                        <span>Entry Time (IST)</span>
                        <strong>{member.actual_entry_time_ist || "Pending"}</strong>
                      </div>
                      <div className="vp-kv">
                        <span>Exit Time (IST)</span>
                        <strong>
                          {member.actual_exit_time_ist || "Pending"}
                          {member.late_exit_text ? ` (Late ${member.late_exit_text})` : ""}
                        </strong>
                      </div>
                      {request.rector_status === "Approved" && (
                        <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                          <span>Email Delivery Status</span>
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "4px", gap: "8px", flexWrap: "wrap" }}>
                            <span className={getVisitorBadgeClass(member.email_status)}>
                              {member.email_status}
                            </span>
                            {member.email_status !== "Sent" && (
                              <button
                                type="button"
                                className="rv-btn-secondary"
                                style={{ padding: "5px 10px", fontSize: "12px" }}
                                disabled={resendingMemberId !== null}
                                onClick={() => handleResendEmail(member.id)}
                              >
                                {resendingMemberId === member.id ? "Sending..." : "Resend Email"}
                              </button>
                            )}
                          </div>
                          {member.email_error && (
                            <small style={{ display: "block", marginTop: "4px", color: "#b91c1c" }}>
                              {member.email_error}
                            </small>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          </>
        ) : null}

        <footer className="rv-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Rector Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default RectorViewVisitor;
