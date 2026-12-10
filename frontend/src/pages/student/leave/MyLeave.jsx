import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  formatPortalDate,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import "./Leave.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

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

  const approvedCount = leaves.filter((l) => l.status === "Approved").length;
  const pendingCount = leaves.filter((l) => l.status === "Pending").length;
  const rejectedCount = leaves.filter((l) => l.status === "Rejected").length;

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

        <header className="student-leave-topbar">
          <div>
            <span className="student-leave-eyebrow">HOSTEL SERVICES</span>
            <h1>My Leave</h1>
            <p>View your submitted leave requests and apply for new leave.</p>
          </div>

          <button
            type="button"
            className="student-leave-primary-btn"
            onClick={() => navigate("/student/apply-leave")}
          >
            + Apply Leave
          </button>
        </header>

        {error && (
          <div className="student-leave-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchLeaves}>
              Retry
            </button>
          </div>
        )}

        <section className="student-leave-stats">
          <div className="student-leave-stat-card">
            <span>TOTAL REQUESTS</span>
            <strong>{error ? "—" : leaves.length}</strong>
          </div>
          <div className="student-leave-stat-card">
            <span>APPROVED</span>
            <strong>{error ? "—" : approvedCount}</strong>
          </div>
          <div className="student-leave-stat-card">
            <span>PENDING</span>
            <strong>{error ? "—" : pendingCount}</strong>
          </div>
          <div className="student-leave-stat-card">
            <span>REJECTED</span>
            <strong>{error ? "—" : rejectedCount}</strong>
          </div>
        </section>

        <section className="student-leave-panel">
          {loading ? (
            <div className="student-leave-empty">Loading leave requests...</div>
          ) : leaves.length === 0 ? (
            <div className="student-leave-empty">
              <h3>No Leave Requests Found</h3>
              <p>You have not submitted any hostel leave requests yet.</p>
              <button
                type="button"
                className="student-leave-primary-btn"
                onClick={() => navigate("/student/apply-leave")}
              >
                Apply for Leave
              </button>
            </div>
          ) : (
            <div className="student-leave-table-wrap">
              <table className="student-leave-table">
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
                  {leaves.map((item) => (
                    <tr key={item.id}>
                      <td>LV-{String(item.id).padStart(3, "0")}</td>
                      <td>{formatPortalDate(item.from_date)}</td>
                      <td>{formatPortalDate(item.to_date)}</td>
                      <td>{item.reason || "—"}</td>
                      <td>{formatPortalDate(item.created_at)}</td>
                      <td>
                        <span
                          className={`student-leave-status status-${String(
                            item.status || "Pending"
                          ).toLowerCase()}`}
                        >
                          {item.status || "Pending"}
                        </span>
                      </td>
                    </tr>
                  ))}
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
