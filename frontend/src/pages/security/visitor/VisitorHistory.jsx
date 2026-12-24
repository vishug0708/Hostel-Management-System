import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import SecurityVisitorShell from "./SecurityVisitorShell";
import VisitorAvatar from "../../components/VisitorAvatar";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";

const API_URL = API_ORIGIN;

const VisitorHistory = () => {
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchHistory = useCallback(async () => {
    const token = localStorage.getItem("securityToken");
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/security/visitors/history`, {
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
        throw new Error(data.message || "Failed to load visitor entry/exit history.");
      }

      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch (err) {
      setError(err.message || "Unable to fetch visitor history.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchHistory();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchHistory]);

  return (
    <SecurityVisitorShell>
      <header className="sv-header">
        <div>
          <span className="sv-eyebrow">SECURITY AUDIT LOGS</span>
          <h1>Visitor Entry &amp; Exit History</h1>
          <p>Completed check-ins, late exits, and expired visitor passes recorded by gate security.</p>
        </div>
        <button
          type="button"
          className="sv-btn-secondary"
          onClick={fetchHistory}
        >
          ↻ Refresh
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
            <span className="sv-eyebrow">VISITOR LOGS ({history.length})</span>
            <h2>Gate Movement History</h2>
            <p>All entry and exit timestamps are recorded and displayed in IST.</p>
          </div>
        </div>

        {loading ? (
          <div className="vp-skeleton-wrap">
            <div className="vp-skeleton-row" />
            <div className="vp-skeleton-row" />
          </div>
        ) : history.length === 0 ? (
          <div className="vp-empty">
            <h3>No Visitor History Records Found</h3>
            <p>Visitor check-in and check-out records will appear here once passes are scanned.</p>
          </div>
        ) : (
          <div className="sv-table-wrapper">
            <table className="sv-table">
              <thead>
                <tr>
                  <th>Pass ID</th>
                  <th>Visitor</th>
                  <th>Student &amp; Room</th>
                  <th>Visit Date</th>
                  <th>Scheduled Window</th>
                  <th>Actual Entry (IST)</th>
                  <th>Actual Exit (IST)</th>
                  <th>Late Exit</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {history.map((v) => {
                  const statusLabel = v.effective_member_status || v.visit_status;
                  return (
                    <tr key={v.id}>
                      <td style={{ fontWeight: 700 }}>{v.pass_code || v.request_code}</td>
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
                      <td>
                        {v.student_name} · Room {v.room_no || "N/A"}
                      </td>
                      <td>{v.visit_date_display}</td>
                      <td>
                        {v.scheduled_entry_display} – {v.scheduled_exit_display}
                      </td>
                      <td>{v.actual_entry_time_ist || "—"}</td>
                      <td>{v.actual_exit_time_ist || "—"}</td>
                      <td>{v.late_exit_text || "—"}</td>
                      <td>
                        <span className={getVisitorBadgeClass(statusLabel)}>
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
    </SecurityVisitorShell>
  );
};

export default VisitorHistory;
