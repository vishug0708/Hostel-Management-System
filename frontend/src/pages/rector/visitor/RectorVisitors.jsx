import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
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

const RectorVisitors = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchVisitors = useCallback(async (showSpinner = false) => {
    const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
    if (!token) {
      navigate("/rector/login", { replace: true });
      return;
    }

    try {
      if (showSpinner) setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/rector/visitors`, {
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
        throw new Error(data.message || "Failed to load visitor requests.");
      }

      setRequests(Array.isArray(data.requests) ? data.requests : []);
    } catch (err) {
      setError(err.message || "Unable to fetch visitor requests.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const initialTimer = window.setTimeout(() => {
      fetchVisitors(true);
    }, 0);
    const interval = window.setInterval(() => {
      fetchVisitors(false);
    }, 15000);
    return () => {
      window.clearTimeout(initialTimer);
      window.clearInterval(interval);
    };
  }, [fetchVisitors]);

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
            <span className="rv-eyebrow">RECTOR OPERATIONS</span>
            <h1>Parent / Visitor Requests</h1>
            <p>Review, approve, or reject student parent and visitor passes.</p>
          </div>
        </header>

        {error && (
          <div className="rv-error-banner" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => fetchVisitors(true)}>
              Retry
            </button>
          </div>
        )}

        <section className="rv-panel">
          <div className="rv-card-head">
            <div>
              <span className="rv-eyebrow">VISITOR MANAGEMENT</span>
              <h2>Hostel Visitor Requests</h2>
              <p>Approving a request generates individual QR passes and notifies visitors by email.</p>
            </div>
          </div>

          {loading ? (
            <div className="vp-skeleton-wrap">
              <div className="vp-skeleton-row" />
              <div className="vp-skeleton-row" />
              <div className="vp-skeleton-row" />
            </div>
          ) : requests.length === 0 ? (
            <div className="vp-empty">
              <h3>No Visitor Requests Found</h3>
              <p>There are no parent or visitor requests submitted yet.</p>
            </div>
          ) : (
            <div className="rv-table-wrapper">
              <table className="rv-table">
                <thead>
                  <tr>
                    <th>Request ID</th>
                    <th>Student Name</th>
                    <th>Room</th>
                    <th>Visitor Names</th>
                    <th>Total Visitors</th>
                    <th>Visit Date</th>
                    <th>Entry – Exit Time</th>
                    <th>Rector Status</th>
                    <th>Visit Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontWeight: 700, color: "#0f172a" }}>
                        {item.request_code}
                      </td>
                      <td>{item.student_name || "—"}</td>
                      <td>
                        {item.room_no || "N/A"}
                        {item.block ? ` (${item.block})` : ""}
                      </td>
                      <td className="rv-names-cell">{item.visitor_names_display || "—"}</td>
                      <td>{item.total_visitors}</td>
                      <td>{item.visit_date_display}</td>
                      <td>
                        {item.scheduled_entry_display} – {item.scheduled_exit_display}
                      </td>
                      <td>
                        <span className={getVisitorBadgeClass(item.rector_status)}>
                          {item.rector_status}
                        </span>
                      </td>
                      <td>
                        <span className={getVisitorBadgeClass(item.visit_status)}>
                          {item.visit_status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="rv-btn-view"
                          onClick={() => navigate(`/rector/parent-visitor/view/${item.id}`)}
                        >
                          👁 View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="rv-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Rector Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default RectorVisitors;
