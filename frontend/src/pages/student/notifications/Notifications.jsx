import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  formatPortalDateTime,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import "./Notifications.css";

const API_URL = API_ORIGIN;

const Notifications = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchNotifications = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const res = await fetch(`${API_URL}/api/student/notifications`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to load notifications.");
      }

      setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    } catch (err) {
      setError(err.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchNotifications();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchNotifications]);

  const markAsRead = async (id) => {
    const token = getStudentToken();
    if (!token) return;

    try {
      const res = await fetch(
        `${API_URL}/api/student/notifications/${id}/read`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` }
        }
      );

      if (res.ok) {
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, status: "Read" } : item
          )
        );
        window.dispatchEvent(new Event("notifications-unread-updated"));
      }
    } catch {
      // Keep UI responsive if update fails transiently
    }
  };

  const markAllRead = async () => {
    const token = getStudentToken();
    if (!token) return;

    try {
      const res = await fetch(`${API_URL}/api/student/notifications/read-all`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.ok) {
        setNotifications((prev) =>
          prev.map((item) => ({ ...item, status: "Read" }))
        );
        window.dispatchEvent(new Event("notifications-unread-updated"));
      }
    } catch {
      // Keep UI responsive
    }
  };

  const unreadCount = notifications.filter((n) => n.status === "Unread").length;
  const visibleItems =
    filter === "unread"
      ? notifications.filter((n) => n.status === "Unread")
      : notifications;

  return (
    <div className="student-notif-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="student-notif-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        <header className="student-notif-topbar">
          <div>
            <span className="student-notif-eyebrow">OTHER SERVICES</span>
            <h1>Notifications</h1>
            <p>Stay informed on fee alerts, room updates, and hostel notices.</p>
          </div>

          <div className="student-notif-actions">
            {unreadCount > 0 && (
              <button
                type="button"
                className="student-notif-primary-btn"
                onClick={markAllRead}
              >
                Mark All Read
              </button>
            )}
            <button
              type="button"
              className="student-notif-secondary-btn"
              onClick={() => navigate("/student/announcements")}
            >
              View Announcements
            </button>
          </div>
        </header>

        {error && (
          <div className="student-notif-error" role="alert">
            <span>{error}</span>
            <button type="button" onClick={fetchNotifications}>
              Retry
            </button>
          </div>
        )}

        <div className="student-notif-tabs">
          <button
            type="button"
            className={filter === "all" ? "active" : ""}
            onClick={() => setFilter("all")}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            className={filter === "unread" ? "active" : ""}
            onClick={() => setFilter("unread")}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <section className="student-notif-panel">
          {loading ? (
            <div className="student-notif-empty">Loading notifications...</div>
          ) : visibleItems.length === 0 ? (
            <div className="student-notif-empty">
              <h3>No Notifications Yet</h3>
              <p>
                {filter === "unread"
                  ? "You have read all of your notifications."
                  : "Account alerts for fees, room allocations, and complaints will appear here."}
              </p>
            </div>
          ) : (
            <div className="student-notif-list">
              {visibleItems.map((item) => (
                <div
                  key={item.id}
                  className={`student-notif-row ${
                    item.status === "Unread" ? "is-unread" : ""
                  }`}
                >
                  <div className="student-notif-row-content">
                    <div className="student-notif-row-head">
                      <span className="student-notif-type">
                        {item.type || "General"}
                      </span>
                      <time>{formatPortalDateTime(item.notification_date)}</time>
                    </div>
                    <strong>{item.title}</strong>
                    <p>{item.message}</p>
                  </div>

                  {item.status === "Unread" && (
                    <button
                      type="button"
                      className="student-notif-mark-btn"
                      onClick={() => markAsRead(item.id)}
                    >
                      Mark Read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="student-notif-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default Notifications;
