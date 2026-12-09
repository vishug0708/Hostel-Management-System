import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./StudentSidebar.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const menuItems = [
  { label: "Dashboard", icon: "📊", path: "/student/dashboard" },
  { label: "My Profile", icon: "👤", path: "/student/profile" },
  { label: "My Room", icon: "🛏️", path: "/student/room" },
  { label: "My Leave", icon: "📝", path: "/student/leaves" },
  { label: "Apply Leave", icon: "➕", path: "/student/apply-leave" },
  { label: "Gate Pass", icon: "🎫", path: "/student/gatepass" },
  { label: "Complaints", icon: "📩", path: "/student/complaints" },
  { label: "My Fees", icon: "💰", path: "/student/fees" },
  { label: "Announcements", icon: "📢", path: "/student/announcements", badgeKey: "announcements" },
  { label: "Notifications", icon: "🔔", path: "/student/notifications" },
  { label: "Cricket Box", icon: "🏏", path: "/student/cricket-box/bookings" }
];

const StudentSidebar = ({
  mobileOpen = false,
  onClose = () => {},
  onLogout
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const unreadInFlightRef = useRef(false);

  const fetchUnreadCount = useCallback(async () => {
    const token = localStorage.getItem("studentToken") || localStorage.getItem("token");
    if (!token || unreadInFlightRef.current) return;
    unreadInFlightRef.current = true;
    try {
      const response = await fetch(`${API_URL}/api/student/announcements/unread-count`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.success) {
        setUnreadAnnouncements(Number(data.unreadCount || 0));
      }
    } catch {
      // Keep sidebar non-blocking
    } finally {
      unreadInFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUnreadCount();
    }, 0);

    const handleRefresh = () => {
      if (document.visibilityState === "visible") {
        fetchUnreadCount();
      }
    };

    window.addEventListener("announcements-unread-updated", fetchUnreadCount);
    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleRefresh);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("announcements-unread-updated", fetchUnreadCount);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleRefresh);
    };
  }, [fetchUnreadCount, location.pathname]);

  const navigateTo = (path) => {
    onClose();
    navigate(path);
  };

  const handleLogout = () => {
    onClose();

    if (onLogout) {
      onLogout();
      return;
    }

    localStorage.removeItem("studentToken");
    localStorage.removeItem("token");
    localStorage.removeItem("student");
    localStorage.removeItem("studentPhoto");

    navigate("/student/login", { replace: true });
  };

  const isActive = (path) => {
    if (path === "/student/dashboard") {
      return location.pathname === path;
    }

    return (
      location.pathname === path ||
      location.pathname.startsWith(`${path}/`)
    );
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="student-sidebar-overlay"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`student-sidebar ${mobileOpen ? "mobile-open" : ""}`}
      >
        <div className="student-sidebar-brand">
          <div className="student-sidebar-brand-icon">🏠</div>
          <div>
            <strong>Hostel</strong>
            <span>Student Portal</span>
          </div>
        </div>

        <nav className="student-sidebar-nav">
          {menuItems.map((item) => (
            <button
              key={item.path}
              type="button"
              className={`student-sidebar-nav-item ${
                isActive(item.path) ? "active" : ""
              }`}
              onClick={() => navigateTo(item.path)}
            >
              <span className="student-sidebar-nav-icon">{item.icon}</span>
              <span className="student-sidebar-nav-label">{item.label}</span>
              {item.badgeKey === "announcements" && unreadAnnouncements > 0 && (
                <span className="student-sidebar-badge">{unreadAnnouncements}</span>
              )}
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="student-sidebar-logout"
          onClick={handleLogout}
        >
          <span>🚪</span>
          <span>Logout</span>
        </button>
      </aside>
    </>
  );
};

export default StudentSidebar;