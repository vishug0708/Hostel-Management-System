import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import "./Leave.css";

const API_URL = API_ORIGIN;
const INDIA_TZ = "Asia/Kolkata";

function LeaveIcon({ name }) {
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

  return (
    <svg {...props}>
      <rect x="3" y="4" width="18" height="17" rx="2" />
      <path d="M8 2v4" />
      <path d="M16 2v4" />
      <path d="M3 10h18" />
      <path d="M8 15h5" />
    </svg>
  );
}

function formatLeaveDateIndia(value) {
  if (!value) return "—";
  const trimmed = String(value).trim();
  const ymdOnly = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
  const parsed = ymdOnly
    ? new Date(`${ymdOnly[1]}T00:00:00+05:30`)
    : new Date(trimmed);

  if (Number.isNaN(parsed.getTime())) {
    return String(value);
  }

  return parsed.toLocaleDateString("en-GB", {
    timeZone: INDIA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function getLeaveStatusClass(status) {
  const key = String(status || "Pending")
    .trim()
    .toLowerCase();

  if (key === "approved") return "status-approved";
  if (key === "rejected") return "status-rejected";
  return "status-pending";
}

const MyLeave = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());
  const [leaves, setLeaves] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchLeaves = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_URL}/api/student/leaves`, {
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
        throw new Error(data.message || "Failed to load leave requests.");
      }

      setLeaves(Array.isArray(data.leaves) ? data.leaves : []);
    } catch (err) {
      setError(err.message || "Unable to load leave requests.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchLeaves();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchLeaves]);

  return (
    <div className="student-leave-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="student-leave-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        {/* PAGE HEADER */}
        <header className="student-leave-topbar">
          <div className="student-leave-heading">
            <span className="student-leave-eyebrow">HOSTEL SERVICES</span>
            <h1>My Leave</h1>
            <p>View your submitted leave requests and apply for new leave.</p>
          </div>
        </header>

        {/* ERROR BANNER */}
        {error && (
          <div className="student-leave-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchLeaves}>
              Retry
            </button>
          </div>
        )}

        {/* MY LEAVES TABLE CONTAINER */}
        <section className="student-leave-panel leave-table-card">
          <div className="leave-card-head">
            <div className="leave-card-heading">
              <span className="leave-card-eyebrow">LEAVE MANAGEMENT</span>
              <h2>My Leaves</h2>
              <p>Track your submitted leave requests and approval status.</p>
            </div>

            <button
              type="button"
              className="student-leave-primary-btn leave-apply-btn"
              onClick={() => navigate("/student/apply-leave")}
            >
              <LeaveIcon name="plus" />
              <span>Apply Leave</span>
            </button>
          </div>

          {loading ? (
            <div
              className="leave-skeleton-wrap"
              aria-label="Loading leave requests"
            >
              <div className="leave-skeleton-thead" />
              {[1, 2, 3].map((row) => (
                <div key={row} className="leave-skeleton-row">
                  <span />
                  <span />
                  <span />
                  <span />
                  <span />
                  <span className="sk-pill" />
                </div>
              ))}
            </div>
          ) : error && leaves.length === 0 ? (
            <div className="student-leave-empty">
              <div className="leave-empty-icon tone-error">
                <LeaveIcon name="calendar" />
              </div>
              <h3>Unable to Load Leave Requests</h3>
              <p>Please check your connection and try again.</p>
              <button
                type="button"
                className="student-leave-primary-btn"
                onClick={fetchLeaves}
              >
                Retry
              </button>
            </div>
          ) : leaves.length === 0 ? (
            <div className="student-leave-empty">
              <div className="leave-empty-icon">
                <LeaveIcon name="calendar" />
              </div>
              <h3>No Leave Requests Found</h3>
              <p>You have not submitted any hostel leave requests yet.</p>
            </div>
          ) : (
            <div className="leave-table-wrapper">
              <table className="leave-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>From Date</th>
                    <th>To Date</th>
                    <th>Reason</th>
                    <th>Submitted On</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {leaves.map((item) => {
                    const statusLabel = item.status || "Pending";

                    return (
                      <tr key={item.id}>
                        <td className="leave-request-id">
                          LV-{String(item.id).padStart(3, "0")}
                        </td>
                        <td className="leave-nowrap">
                          {formatLeaveDateIndia(item.from_date)}
                        </td>
                        <td className="leave-nowrap">
                          {formatLeaveDateIndia(item.to_date)}
                        </td>
                        <td className="leave-reason-cell">
                          {item.reason || "—"}
                        </td>
                        <td className="leave-nowrap">
                          {formatLeaveDateIndia(item.created_at)}
                        </td>
                        <td className="leave-nowrap">
                          <span
                            className={`student-leave-status ${getLeaveStatusClass(
                              statusLabel
                            )}`}
                          >
                            {statusLabel}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="student-leave-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default MyLeave;
