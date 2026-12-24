import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SecurityVisitorShell from "./SecurityVisitorShell";
import VisitorAvatar from "../../components/VisitorAvatar";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";

const API_URL = API_ORIGIN;

const VisitorsInside = () => {
  const navigate = useNavigate();
  const [visitors, setVisitors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchInside = useCallback(async (showSpinner = false) => {
    const token = localStorage.getItem("securityToken");
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    try {
      if (showSpinner) setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/security/visitors/inside`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        localStorage.removeItem("securityToken");
        localStorage.removeItem("security");
        navigate("/security/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to fetch visitors inside hostel.");
      }

      setVisitors(Array.isArray(data.visitors) ? data.visitors : []);
    } catch (err) {
      setError(err.message || "Unable to load visitors inside hostel.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      fetchInside(true);
    }, 0);
    const interval = window.setInterval(() => {
      fetchInside(false);
    }, 10000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [fetchInside]);

  return (
    <SecurityVisitorShell>
      <header className="sv-header">
        <div>
          <span className="sv-eyebrow">LIVE HOSTEL GATE MONITOR</span>
          <h1>Visitors Currently Inside</h1>
          <p>Active visitors who have checked in and have not yet recorded their exit.</p>
        </div>
        <button
          type="button"
          className="sv-btn-primary"
          onClick={() => navigate("/security/visitor-scanner")}
        >
          🪪 Scan Exit QR
        </button>
      </header>

      {error && (
        <div className="sv-state-banner err" role="alert">
          {error}
        </div>
      )}

      <section className="sv-panel">
        <div className="sv-table-head">
          <div>
            <span className="sv-eyebrow">LIVE PRESENCE ({visitors.length})</span>
            <h2>Inside Hostel Register</h2>
            <p>Visitors exceeding scheduled exit time are flagged as Overdue.</p>
          </div>
          <button
            type="button"
            className="sv-btn-secondary"
            onClick={() => fetchInside(true)}
          >
            ↻ Refresh
          </button>
        </div>

        {loading ? (
          <div className="vp-skeleton-wrap">
            <div className="vp-skeleton-row" />
            <div className="vp-skeleton-row" />
          </div>
        ) : visitors.length === 0 ? (
          <div className="vp-empty">
            <h3>No Visitors Inside Hostel</h3>
            <p>All checked-in visitors have currently exited the hostel premises.</p>
          </div>
        ) : (
          <div className="sv-table-wrapper">
            <table className="sv-table">
              <thead>
                <tr>
                  <th>Pass ID</th>
                  <th>Visitor</th>
                  <th>Mobile</th>
                  <th>Visiting Student</th>
                  <th>Room</th>
                  <th>Visit Date</th>
                  <th>Scheduled Exit (IST)</th>
                  <th>Entered At (IST)</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {visitors.map((v) => (
                  <tr key={v.id} className={v.is_overdue ? "overdue-row" : ""}>
                    <td style={{ fontWeight: 700 }}>{v.pass_code}</td>
                    <td>
                      <div className="sv-visitor-cell">
                        <VisitorAvatar
                          src={v.photo_url}
                          name={v.full_name}
                          className="sv-mini-avatar"
                        />
                        <div>
                          <div style={{ fontWeight: 700, color: "#0f172a" }}>
                            {v.full_name}
                          </div>
                          <small style={{ color: "#64748b" }}>{v.relationship}</small>
                        </div>
                      </div>
                    </td>
                    <td>{v.phone}</td>
                    <td>{v.student_name}</td>
                    <td>
                      {v.room_no || "N/A"}
                      {v.block ? ` (${v.block})` : ""}
                    </td>
                    <td>{v.visit_date_display}</td>
                    <td>{v.scheduled_exit_display}</td>
                    <td>{v.actual_entry_time_ist}</td>
                    <td>
                      <span
                        className={getVisitorBadgeClass(
                          v.is_overdue ? "Overdue" : v.visit_status
                        )}
                      >
                        {v.is_overdue
                          ? `Overdue (${v.overdue_text})`
                          : "Inside Hostel"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </SecurityVisitorShell>
  );
};

export default VisitorsInside;
