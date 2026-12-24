import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import VisitorAvatar from "../../components/VisitorAvatar";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";
import "./Visitor.css";

const API_URL = API_ORIGIN;

const ACTIVE_POLL_STATES = new Set([
  "Awaiting Approval",
  "Awaiting Entry",
  "Partially Entered",
  "In Progress",
  "Partially Completed",
  "Overdue"
]);

function formatVisitorDisplayStatus(member, rectorStatus) {
  if (rectorStatus === "Rejected" || member.visit_status === "Rejected") {
    return "Rejected";
  }
  if (member.visit_status === "Expired") {
    return "Expired";
  }
  if (member.visit_status === "Overdue" || member.is_overdue) {
    return "Overdue";
  }
  if (member.visit_status === "Exited" || member.visit_status === "Late Exit") {
    return "Checked Out";
  }
  if (member.visit_status === "Inside Hostel") {
    return "Inside Hostel";
  }
  if (rectorStatus === "Pending" || member.visit_status === "Pending Approval") {
    return "Pending";
  }
  return "Awaiting Entry";
}

const ViewVisitor = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());

  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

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

  const rectorStatus = request?.rector_status || "Pending";
  const reviewedBy =
    rectorStatus === "Approved"
      ? request?.approved_by_rector_name || "Hostel Rector"
      : rectorStatus === "Rejected"
        ? request?.rejected_by_rector_name || "Hostel Rector"
        : "Pending Review";

  const decisionTimestamp =
    rectorStatus === "Approved"
      ? request?.approved_at
        ? `${request.approved_at_ist} IST`
        : "Approved"
      : rectorStatus === "Rejected"
        ? request?.rejected_at
          ? `${request.rejected_at_ist} IST`
          : "Rejected"
        : "Pending";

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

        <header className="vp-topbar">
          <div className="vp-heading">
            <span className="vp-eyebrow">PARENT / VISITOR</span>
            <h1>Visitor Details</h1>
            <p>View visitor information, approval status and security entry/exit details.</p>
          </div>
          <div className="vp-header-right">
            <button
              type="button"
              className="vp-secondary-btn vp-back-btn"
              onClick={() => navigate("/student/parent-visitor")}
            >
              ← Back to My Visitor Requests
            </button>
          </div>
        </header>

        {error && (
          <div className="vp-error-banner" role="alert">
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
            {/* COMPACT RECTOR APPROVAL CARD */}
            <section className="vp-section-card">
              <div className="vp-section-title">
                <div>
                  <span className="vp-card-eyebrow">RECTOR APPROVAL DETAILS</span>
                  <h2>Approval Summary</h2>
                </div>
                {request.request_code && (
                  <span className="vp-badge vp-badge-gray">
                    Request: {request.request_code}
                  </span>
                )}
              </div>

              <div className="vp-approval-grid">
                <div className="vp-kv">
                  <span>Approval Status</span>
                  <div style={{ marginTop: "6px" }}>
                    <span className={getVisitorBadgeClass(rectorStatus)}>
                      {rectorStatus}
                    </span>
                  </div>
                </div>

                <div className="vp-kv">
                  <span>Reviewed By</span>
                  <strong>{reviewedBy}</strong>
                </div>

                <div className="vp-kv">
                  <span>Approval / Rejection Date &amp; Time</span>
                  <strong>{decisionTimestamp}</strong>
                </div>
              </div>

              {rectorStatus === "Rejected" && (
                <div className="vp-rejection-note" role="status">
                  <strong>Rejection Reason:</strong>{" "}
                  {request.rejection_reason || "No rejection reason specified."}
                </div>
              )}
            </section>

            {/* INDIVIDUAL VISITOR INFORMATION & ENTRY/EXIT CARDS */}
            <section className="vp-section-card">
              <div className="vp-section-title">
                <div>
                  <span className="vp-card-eyebrow">VISITOR INFORMATION &amp; GATE TRACKING</span>
                  <h2>
                    {request.total_visitors > 1 ? "Registered Visitors" : "Visitor Profile"}
                  </h2>
                </div>
              </div>

              <div className="vp-member-cards-grid">
                {(request.visitors || []).map((member) => {
                  const displayStatus = formatVisitorDisplayStatus(member, rectorStatus);
                  const actualEntryText = member.actual_entry_time
                    ? `${member.actual_entry_time_ist} IST`
                    : "Pending";
                  const actualExitText = member.actual_exit_time
                    ? `${member.actual_exit_time_ist} IST${
                        member.late_exit_text ? ` (Late ${member.late_exit_text})` : ""
                      }`
                    : "Pending";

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
                            <span style={{ color: "#0f766e", fontWeight: 700 }}>
                              Pass ID: {member.pass_code || "Pending Approval"}
                            </span>
                          </div>
                        </div>
                        <span className={getVisitorBadgeClass(displayStatus)}>
                          {displayStatus}
                        </span>
                      </div>

                      <div>
                        <span className="vp-subblock-label">Visitor Information</span>
                        <div className="vp-kv-list">
                          <div className="vp-kv">
                            <span>Visitor Pass ID</span>
                            <strong>{member.pass_code || "Pending Approval"}</strong>
                          </div>
                          <div className="vp-kv">
                            <span>Relationship</span>
                            <strong>{member.relationship || "—"}</strong>
                          </div>
                          <div className="vp-kv">
                            <span>Mobile Number</span>
                            <strong>{member.phone || "—"}</strong>
                          </div>
                          <div className="vp-kv">
                            <span>Email Address</span>
                            <strong>{member.email || "—"}</strong>
                          </div>
                          <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                            <span>Purpose of Visit</span>
                            <strong>{request.purpose || "—"}</strong>
                          </div>
                        </div>
                      </div>

                      <div>
                        <span className="vp-subblock-label">Visitor Entry &amp; Exit Details</span>
                        <div className="vp-kv-list">
                          <div className="vp-kv">
                            <span>Scheduled Entry</span>
                            <strong>
                              {request.visit_date_display}, {request.scheduled_entry_display} IST
                            </strong>
                          </div>
                          <div className="vp-kv">
                            <span>Scheduled Exit</span>
                            <strong>
                              {request.visit_date_display}, {request.scheduled_exit_display} IST
                            </strong>
                          </div>
                          <div className="vp-kv">
                            <span>Actual Security Entry</span>
                            <strong>{actualEntryText}</strong>
                          </div>
                          <div className="vp-kv">
                            <span>Actual Security Exit</span>
                            <strong>{actualExitText}</strong>
                          </div>
                          <div className="vp-kv" style={{ gridColumn: "1 / -1" }}>
                            <span>Current Visitor Status</span>
                            <div style={{ marginTop: "6px" }}>
                              <span className={getVisitorBadgeClass(displayStatus)}>
                                {displayStatus}
                              </span>
                              {member.is_overdue && member.overdue_text && (
                                <span className="vp-overdue-note">
                                  Overdue by {member.overdue_text}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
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
