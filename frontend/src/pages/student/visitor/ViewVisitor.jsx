import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import VisitorAvatar from "../../components/VisitorAvatar";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";
import "./Visitor.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const ACTIVE_POLL_STATES = new Set([
  "Awaiting Approval",
  "Awaiting Entry",
  "Partially Entered",
  "In Progress",
  "Partially Completed",
  "Overdue"
]);

const ViewVisitor = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [downloadingPass, setDownloadingPass] = useState(false);

  const fetchRequestDetail = useCallback(async (showSpinner = false) => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      if (showSpinner) setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/student/visitors/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load visitor request details.");
      }

      setRequest(data.request);
    } catch (err) {
      setError(err.message || "Unable to fetch visitor request details.");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchRequestDetail(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchRequestDetail]);

  useEffect(() => {
    if (!request || !ACTIVE_POLL_STATES.has(request.visit_status)) return undefined;
    const timer = window.setInterval(() => {
      fetchRequestDetail(false);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [request, fetchRequestDetail]);

  const triggerProtectedDownload = async (endpoint, filename) => {
    const token = getStudentToken();
    if (!token) return;
    try {
      setDownloadingPass(true);
      const res = await fetch(`${API_URL}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.message || "Download failed.");
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || "Unable to download visitor pass.");
    } finally {
      setDownloadingPass(false);
    }
  };

  return (
    <div className="vp-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="vp-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        <header className="vp-topbar vp-no-print">
          <div className="vp-heading">
            <span className="vp-eyebrow">PARENT / VISITOR PASS DETAILS</span>
            <h1>{request?.request_code || "Visitor Request Details"}</h1>
            <p>Track Rector approval, individual visitor QR passes, and Security gate scans.</p>
          </div>
          <div className="vp-header-right">
            <button
              type="button"
              className="vp-secondary-btn"
              onClick={() => navigate("/student/parent-visitor")}
            >
              ← My Visitor Requests
            </button>
            {request?.rector_status === "Approved" && (
              <>
                <button
                  type="button"
                  className="vp-primary-btn"
                  disabled={downloadingPass}
                  onClick={() =>
                    triggerProtectedDownload(
                      `/api/student/visitors/${request.id}/pass`,
                      `${request.request_code}-visitor-pass.html`
                    )
                  }
                >
                  {downloadingPass ? "Preparing..." : "⬇ Download Pass"}
                </button>
                <button
                  type="button"
                  className="vp-secondary-btn"
                  onClick={() => window.print()}
                >
                  🖨️ Print
                </button>
              </>
            )}
            <StudentHeaderActions student={student} />
          </div>
        </header>

        {error && (
          <div className="vp-error-banner vp-no-print" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => fetchRequestDetail(true)}>
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <section className="vp-section-card">
            <div className="vp-skeleton-row" />
            <div className="vp-skeleton-row" />
          </section>
        ) : request ? (
          <>
            <section className="vp-hero-banner">
              <div>
                <small>{request.hostel_name || "Hostel"} · HOSTEL MANAGEMENT SYSTEM</small>
                <h2>
                  {request.request_code} — {request.total_visitors} Visitor
                  {request.total_visitors > 1 ? "s" : ""}
                </h2>
                <p>
                  Scheduled {request.visit_date_display} · {request.scheduled_entry_display} to{" "}
                  {request.scheduled_exit_display} IST
                </p>
              </div>
              <div className="vp-hero-badges">
                <span className={getVisitorBadgeClass(request.rector_status)}>
                  Rector: {request.rector_status}
                </span>
                <span className={getVisitorBadgeClass(request.visit_status)}>
                  Status: {request.visit_status}
                </span>
              </div>
            </section>

            {request.rector_status === "Rejected" && (
              <div className="vp-error-banner" role="status">
                <div>
                  <strong>Request Rejected:</strong>{" "}
                  {request.rejection_reason || "No rejection reason specified."}
                </div>
              </div>
            )}

            <div className="vp-details-grid">
              <section className="vp-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="vp-card-eyebrow">VISIT SCHEDULE</span>
                    <h2>Student &amp; Timing Details</h2>
                  </div>
                </div>
                <div className="vp-kv-list">
                  <div className="vp-kv">
                    <span>Student Name</span>
                    <strong>{request.student_name || "—"}</strong>
                  </div>
                  <div className="vp-kv">
                    <span>Hostel &amp; Room</span>
                    <strong>
                      {request.hostel_name}
                      {request.room_no ? ` · Room ${request.room_no}` : ""}
                      {request.block ? ` (${request.block})` : ""}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Entry Date &amp; Time</span>
                    <strong>
                      {request.visit_date_display}, {request.scheduled_entry_display} IST
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Exit Date &amp; Time</span>
                    <strong>
                      {request.visit_date_display}, {request.scheduled_exit_display} IST
                    </strong>
                  </div>
                  <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                    <span>Maximum Permitted Visit Limit</span>
                    <strong>11:30 PM on {request.visit_date_display} (Same Calendar Day)</strong>
                  </div>
                  <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                    <span>Purpose of Visit</span>
                    <strong>{request.purpose || "—"}</strong>
                  </div>
                </div>
              </section>

              <section className="vp-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="vp-card-eyebrow">RECTOR APPROVAL</span>
                    <h2>Verification Summary</h2>
                  </div>
                </div>
                <div className="vp-kv-list">
                  <div className="vp-kv">
                    <span>Rector Decision</span>
                    <strong>{request.rector_status || "Pending"}</strong>
                  </div>
                  <div className="vp-kv">
                    <span>Reviewed By</span>
                    <strong>
                      {request.approved_by_rector_name ||
                        request.rejected_by_rector_name ||
                        "Awaiting Rector Review"}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Decision Time (IST)</span>
                    <strong>
                      {request.approved_at_ist !== "—"
                        ? request.approved_at_ist
                        : request.rejected_at_ist}
                    </strong>
                  </div>
                  <div className="vp-kv">
                    <span>Rector Mobile</span>
                    <strong>{request.approved_by_rector_phone || "—"}</strong>
                  </div>
                </div>
              </section>
            </div>

            <section className="vp-section-card">
              <div className="vp-section-title">
                <div>
                  <span className="vp-card-eyebrow">INDIVIDUAL VISITOR PASSES</span>
                  <h2>Visitors &amp; Security Check-In / Check-Out Status</h2>
                </div>
              </div>

              <div className="vp-member-cards-grid">
                {(request.visitors || []).map((member) => {
                  const qrActive =
                    request.rector_status === "Approved" &&
                    member.qr_payload &&
                    !["Expired", "Exited", "Late Exit", "Rejected"].includes(
                      member.visit_status
                    );

                  return (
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
                          {member.visit_status === "Overdue" || member.is_overdue
                            ? `Overdue${member.overdue_text ? ` (${member.overdue_text})` : ""}`
                            : member.visit_status}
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
                          <span>Security Entry (IST)</span>
                          <strong>{member.actual_entry_time_ist || "Pending"}</strong>
                        </div>
                        <div className="vp-kv">
                          <span>Security Exit (IST)</span>
                          <strong>
                            {member.actual_exit_time_ist || "Pending"}
                            {member.late_exit_text ? ` (Late ${member.late_exit_text})` : ""}
                          </strong>
                        </div>
                      </div>

                      {request.rector_status === "Approved" && (
                        <div className="vp-qr-box">
                          {qrActive ? (
                            <>
                              <div className="vp-qr-frame">
                                <QRCodeSVG
                                  value={member.qr_payload}
                                  size={168}
                                  level="M"
                                />
                              </div>
                              <div className="vp-qr-code-label">{member.pass_code}</div>
                              <div className="vp-qr-validity">
                                Valid {request.scheduled_entry_display} – {request.scheduled_exit_display} IST on{" "}
                                {request.visit_date_display} (Max exit limit: 11:30 PM)
                              </div>
                              <button
                                type="button"
                                className="vp-secondary-btn vp-no-print"
                                onClick={() =>
                                  triggerProtectedDownload(
                                    `/api/student/visitors/${request.id}/members/${member.id}/qr.png`,
                                    `${member.pass_code || `VP-${request.id}`}-qr.png`
                                  )
                                }
                              >
                                ⬇ Download QR Image
                              </button>
                            </>
                          ) : (
                            <div className="vp-qr-validity">
                              <strong>Pass Status: {member.visit_status}</strong>
                              <p style={{ margin: "6px 0 0" }}>
                                {member.visit_status === "Expired"
                                  ? "Scheduled exit time elapsed without check-in. QR code is inactive."
                                  : "Visit check-in & check-out have been completed."}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        ) : null}

        <footer className="vp-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default ViewVisitor;
