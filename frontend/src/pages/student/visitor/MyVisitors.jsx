import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";
import "./Visitor.css";

const API_URL = API_ORIGIN;

function VisitorIcon({ name }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  };

  if (name === "plus") {
    return (
      <svg {...props}>
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    );
  }
  if (name === "eye") {
    return (
      <svg {...props}>
        <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    );
  }
  return (
    <svg {...props}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

const MyVisitors = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRequests = useCallback(async (showSpinner = false) => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      if (showSpinner) setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/student/visitors`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const contentType = res.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error(`Unexpected server response (HTTP ${res.status}).`);
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load visitor requests.");
      }

      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (err) {
      setError(err.message || "Unable to load visitor requests.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      fetchRequests(true);
    }, 0);
    const interval = window.setInterval(() => {
      fetchRequests(false);
    }, 15000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [fetchRequests]);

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
            <span className="vp-eyebrow">HOSTEL SERVICES</span>
            <h1>Parent / Visitor</h1>
            <p>Manage your parent and visitor requests and track visit status.</p>
          </div>
          <StudentHeaderActions student={student} />
        </header>

        {error && (
          <div className="vp-error-banner" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => fetchRequests(true)}>
              Retry
            </button>
          </div>
        )}

        <section className="vp-panel">
          <div className="vp-card-head">
            <div className="vp-card-heading">
              <span className="vp-card-eyebrow">VISITOR MANAGEMENT</span>
              <h2>My Visitor Requests</h2>
              <p>Track submitted requests, Rector approvals, QR passes, and gate activity.</p>
            </div>

            <button
              type="button"
              className="vp-primary-btn vp-apply-btn"
              onClick={() => navigate("/student/parent-visitor/apply")}
            >
              <VisitorIcon name="plus" />
              <span>+ Apply Visitor</span>
            </button>
          </div>

          {loading ? (
            <div className="vp-skeleton-wrap" aria-label="Loading visitor requests">
              <div className="vp-skeleton-row" />
              <div className="vp-skeleton-row" />
              <div className="vp-skeleton-row" />
            </div>
          ) : requests.length === 0 ? (
            <div className="vp-empty">
              <div className="vp-empty-icon">
                <VisitorIcon name="users" />
              </div>
              <h3>No Visitor Requests Found</h3>
              <p>You have not submitted any parent or visitor requests yet.</p>
            </div>
          ) : (
            <div className="vp-table-wrapper">
              <table className="vp-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Visitor Names</th>
                    <th>Total Visitors</th>
                    <th>Visit Date</th>
                    <th>Scheduled Entry Time</th>
                    <th>Scheduled Exit Time</th>
                    <th>Rector Status</th>
                    <th>Visit Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td className="vp-code-cell">{item.request_code}</td>
                      <td className="vp-names-cell">{item.visitor_names_display || "—"}</td>
                      <td>{item.total_visitors}</td>
                      <td>{item.visit_date_display || "—"}</td>
                      <td>{item.scheduled_entry_display || "—"}</td>
                      <td>{item.scheduled_exit_display || "—"}</td>
                      <td>
                        <span className={getVisitorBadgeClass(item.rector_status)}>
                          {item.rector_status || "Pending"}
                        </span>
                      </td>
                      <td>
                        <span className={getVisitorBadgeClass(item.visit_status)}>
                          {item.visit_status || "Awaiting Approval"}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="vp-view-btn"
                          onClick={() => navigate(`/student/parent-visitor/view/${item.id}`)}
                        >
                          <VisitorIcon name="eye" />
                          <span>View Details</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="vp-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default MyVisitors;
