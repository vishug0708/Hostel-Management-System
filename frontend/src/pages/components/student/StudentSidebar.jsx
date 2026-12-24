import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  clearStudentSession,
  getStudentToken,
  isStudentPortalRestrictedLocal,
  syncStudentPortalFlags,
  triggerStudentDeactivatedLogout
} from "./studentPortalUtils";
import "./StudentSidebar.css";

const API_URL = API_ORIGIN;

function SidebarIcon({ name }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case "profile":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "announcements":
      return (
        <svg {...props}>
          <path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2Z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19.5 6a8.5 8.5 0 0 1 0 12" />
        </svg>
      );
    case "room":
      return (
        <svg {...props}>
          <path d="M3 7v11" />
          <path d="M21 18v-5a3 3 0 0 0-3-3H8v8" />
          <path d="M3 15h18" />
          <circle cx="6" cy="11.5" r="1.5" />
        </svg>
      );
    case "fees":
      return (
        <svg {...props}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 10h19" />
          <path d="M7 15h4" />
        </svg>
      );
    case "leave":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
          <path d="M8 15h5" />
        </svg>
      );
    case "gatepass":
      return (
        <svg {...props}>
          <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9Z" />
          <path d="M13 7v10" />
        </svg>
      );
    case "complaints":
      return (
        <svg {...props}>
          <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v10Z" />
          <path d="M12 8v4" />
          <path d="M12 15h.01" />
        </svg>
      );
    case "parent-visitor":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <circle cx="17" cy="9.5" r="2.5" />
          <path d="M16.5 15.5a4.5 4.5 0 0 1 5 4.5" />
        </svg>
      );
    case "cricket-box":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 5.5c2 3.5 2 9.5 0 13" />
          <path d="M15.5 5.5c-2 3.5-2 9.5 0 13" />
        </svg>
      );
    case "notifications":
      return (
        <svg {...props}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "hostel-cancellation":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <circle cx="16" cy="12" r="5" />
          <path d="m14 10 4 4" />
          <path d="m18 10-4 4" />
        </svg>
      );
    case "logout":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

const MENU_SECTIONS = [
  {
    key: "general",
    title: "GENERAL",
    items: [
      {
        key: "dashboard",
        label: "Dashboard",
        icon: "dashboard",
        path: "/student/dashboard",
        matchPaths: ["/student/dashboard", "/student"]
      },
      {
        key: "profile",
        label: "My Profile",
        icon: "profile",
        path: "/student/profile",
        matchPrefixes: ["/student/profile"]
      },
      {
        key: "announcements",
        label: "Announcements",
        icon: "announcements",
        path: "/student/announcements",
        matchPrefixes: ["/student/announcements"],
        badgeKey: "announcements"
      }
    ]
  },
  {
    key: "services",
    title: "HOSTEL SERVICES",
    items: [
      {
        key: "room",
        label: "My Room",
        icon: "room",
        path: "/student/room",
        matchPrefixes: ["/student/room"]
      },
      {
        key: "fees",
        label: "My Fees",
        icon: "fees",
        path: "/student/fees",
        matchPrefixes: ["/student/fees"]
      },
      {
        key: "leave",
        label: "My Leave",
        icon: "leave",
        path: "/student/leaves",
        matchPrefixes: [
          "/student/leaves",
          "/student/leave",
          "/student/apply-leave"
        ]
      },
      {
        key: "gatepass",
        label: "Gate Pass",
        icon: "gatepass",
        path: "/student/gatepass",
        matchPrefixes: ["/student/gatepass"]
      },
      {
        key: "complaints",
        label: "Complaints",
        icon: "complaints",
        path: "/student/complaints",
        matchPrefixes: ["/student/complaints"]
      },
      {
        key: "parent-visitor",
        label: "Parent / Visitor",
        icon: "parent-visitor",
        path: "/student/parent-visitor",
        matchPrefixes: ["/student/parent-visitor"]
      },
      {
        key: "cricket-box",
        label: "Cricket Box",
        icon: "cricket-box",
        path: "/student/cricket-box/bookings",
        matchPrefixes: ["/student/cricket-box", "/student/cricketbox"]
      }
    ]
  },
  {
    key: "other",
    title: "OTHER SERVICES",
    items: [
      {
        key: "notifications",
        label: "Notifications",
        icon: "notifications",
        path: "/student/notifications",
        matchPrefixes: ["/student/notifications"],
        badgeKey: "notifications"
      },
      {
        key: "hostel-cancellation",
        label: "Hostel Cancellation",
        icon: "hostel-cancellation",
        path: "/student/hostel-cancellation",
        matchPrefixes: ["/student/hostel-cancellation"]
      }
    ]
  }
];

const StudentSidebar = ({
  mobileOpen = false,
  onClose = () => {},
  onLogout
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [portalRestricted, setPortalRestricted] = useState(() => isStudentPortalRestrictedLocal());
  const unreadInFlightRef = useRef(false);

  const fetchUnreadCounts = useCallback(async () => {
    const token = getStudentToken();
    if (!token || unreadInFlightRef.current) return;
    unreadInFlightRef.current = true;
    try {
      const stateRes = await fetch(`${API_URL}/api/student/hostel-cancellation/portal-state`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const stateData = await stateRes.json().catch(() => ({}));

      if (stateRes.status === 401 || stateData?.code === "ACCOUNT_DEACTIVATED") {
        triggerStudentDeactivatedLogout(navigate, stateData?.message);
        return;
      }

      if (stateRes.ok && stateData?.success) {
        const isRest = Boolean(stateData.portal_restricted);
        setPortalRestricted(isRest);
        syncStudentPortalFlags({
          portal_restricted: isRest,
          admission_status: stateData.admission_status,
          status: stateData.status
        });
        if (isRest) {
          return;
        }
      }

      if (isStudentPortalRestrictedLocal()) {
        setPortalRestricted(true);
        return;
      }

      const [annRes, notifRes] = await Promise.all([
        fetch(`${API_URL}/api/student/announcements/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${API_URL}/api/student/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      if (annRes.ok) {
        const annData = await annRes.json();
        if (annData?.success) {
          setUnreadAnnouncements(Number(annData.unreadCount || 0));
        }
      }

      if (notifRes.ok) {
        const notifData = await notifRes.json();
        if (notifData?.success) {
          setUnreadNotifications(Number(notifData.unreadCount || 0));
        }
      }
    } catch {
      // Keep sidebar non-blocking when network is offline
    } finally {
      unreadInFlightRef.current = false;
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUnreadCounts();
    }, 0);

    const handleRefresh = () => {
      if (document.visibilityState === "visible") {
        fetchUnreadCounts();
      }
    };

    window.addEventListener("announcements-unread-updated", fetchUnreadCounts);
    window.addEventListener("notifications-unread-updated", fetchUnreadCounts);
    window.addEventListener("student-portal-state-updated", handleRefresh);
    window.addEventListener("focus", handleRefresh);
    document.addEventListener("visibilitychange", handleRefresh);

    return () => {
      clearTimeout(timer);
      window.removeEventListener(
        "announcements-unread-updated",
        fetchUnreadCounts
      );
      window.removeEventListener(
        "notifications-unread-updated",
        fetchUnreadCounts
      );
      window.removeEventListener("student-portal-state-updated", handleRefresh);
      window.removeEventListener("focus", handleRefresh);
      document.removeEventListener("visibilitychange", handleRefresh);
    };
  }, [fetchUnreadCounts, location.pathname]);

  // Prevent background page scroll and support Escape key when mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return undefined;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileOpen, onClose]);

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

    clearStudentSession();
    navigate("/student/login", { replace: true });
  };

  const isItemActive = (item) => {
    const currentPath = location.pathname;

    if (item.matchPaths) {
      return item.matchPaths.includes(currentPath);
    }

    const prefixes = item.matchPrefixes || [item.path];
    return prefixes.some(
      (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`)
    );
  };

  const getBadgeCount = (badgeKey) => {
    if (badgeKey === "announcements") return unreadAnnouncements;
    if (badgeKey === "notifications") return unreadNotifications;
    return 0;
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
        aria-label="Student portal navigation"
      >
        <div className="student-sidebar-brand">
          <div className="student-sidebar-brand-icon" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
              <path d="M9.5 21v-6h5v6" />
            </svg>
          </div>
          <div className="student-sidebar-brand-text">
            <strong>Hostel</strong>
            <span>Student Portal</span>
          </div>
        </div>

        <nav className="student-sidebar-nav">
          {(portalRestricted
            ? [
                {
                  key: "other",
                  title: "RESTRICTED ACCESS",
                  items: [
                    {
                      key: "hostel-cancellation",
                      label: "Hostel Cancellation",
                      icon: "hostel-cancellation",
                      path: "/student/hostel-cancellation",
                      matchPrefixes: ["/student/hostel-cancellation"]
                    }
                  ]
                }
              ]
            : MENU_SECTIONS
          ).map((section, sectionIndex) => (
            <div key={section.key} className="student-sidebar-section">
              {sectionIndex > 0 && (
                <div className="student-sidebar-divider" aria-hidden="true" />
              )}
              <div className="student-sidebar-section-label">
                {section.title}
              </div>
              <div className="student-sidebar-section-items">
                {section.items.map((item) => {
                  const active = isItemActive(item);
                  const badgeCount = getBadgeCount(item.badgeKey);

                  return (
                    <button
                      key={item.key}
                      type="button"
                      className={`student-sidebar-nav-item ${
                        active ? "active" : ""
                      }`}
                      onClick={() => navigateTo(item.path)}
                    >
                      <span className="student-sidebar-nav-icon">
                        <SidebarIcon name={item.icon} />
                      </span>
                      <span className="student-sidebar-nav-label">
                        {item.label}
                      </span>
                      {badgeCount > 0 && (
                        <span className="student-sidebar-badge">
                          {badgeCount > 99 ? "99+" : badgeCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="student-sidebar-footer">
          <div
            className="student-sidebar-divider student-sidebar-divider-bottom"
            aria-hidden="true"
          />
          <button
            type="button"
            className="student-sidebar-logout"
            onClick={handleLogout}
          >
            <span className="student-sidebar-nav-icon">
              <SidebarIcon name="logout" />
            </span>
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  );
};

export default StudentSidebar;
