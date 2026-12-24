import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "./studentPortalUtils";
import "./StudentHeaderActions.css";

const API_URL = API_ORIGIN;

function HeaderIcon({ name }) {
  const props = {
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "1.9",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true"
  };

  if (name === "bell") {
    return (
      <svg {...props}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    );
  }

  return (
    <svg {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

const StudentHeaderActions = ({ student: studentProp = null }) => {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [storedStudent, setStoredStudent] = useState(() => getStoredStudent());
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const student = studentProp || storedStudent;

  const fetchUnreadCounts = useCallback(async () => {
    const token = getStudentToken();
    if (!token) return;
    try {
      const [notifRes, annRes] = await Promise.all([
        fetch(`${API_URL}/api/student/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${API_URL}/api/student/announcements/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      let total = 0;
      if (notifRes.ok) {
        const notifData = await notifRes.json();
        total += Number(notifData?.unreadCount || 0);
      }
      if (annRes.ok) {
        const annData = await annRes.json();
        total += Number(annData?.unreadCount || 0);
      }
      setUnreadCount(total);
    } catch {
      // Keep header non-blocking on transient network issues
    }
  }, []);

  useEffect(() => {
    const syncStudent = () => {
      setStoredStudent(getStoredStudent());
      setPhotoError(false);
    };

    const timer = setTimeout(() => {
      fetchUnreadCounts();
    }, 0);

    window.addEventListener("storage", syncStudent);
    window.addEventListener("student-profile-updated", syncStudent);
    window.addEventListener("notifications-unread-updated", fetchUnreadCounts);
    window.addEventListener("announcements-unread-updated", fetchUnreadCounts);

    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", syncStudent);
      window.removeEventListener("student-profile-updated", syncStudent);
      window.removeEventListener("notifications-unread-updated", fetchUnreadCounts);
      window.removeEventListener("announcements-unread-updated", fetchUnreadCounts);
    };
  }, [fetchUnreadCounts]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [dropdownOpen]);

  const handleLogout = () => {
    setDropdownOpen(false);
    clearStudentSession();
    navigate("/student/login", { replace: true });
  };

  const photoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";

  return (
    <div className="student-header-actions">
      <button
        type="button"
        className="student-header-bell-btn"
        onClick={() => navigate("/student/notifications")}
        aria-label="Open notifications"
      >
        <HeaderIcon name="bell" />
        {unreadCount > 0 && (
          <span className="student-header-bell-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      <div className="student-header-dropdown-wrap" ref={dropdownRef}>
        <button
          type="button"
          className="student-header-profile-trigger"
          onClick={() => setDropdownOpen((prev) => !prev)}
          aria-expanded={dropdownOpen}
          aria-haspopup="menu"
        >
          <span className="student-header-avatar">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={student?.name || "Student"}
                onError={() => setPhotoError(true)}
              />
            ) : (
              <span>{getStudentInitials(student?.name)}</span>
            )}
          </span>
          <span className="student-header-meta">
            <strong>{student?.name || "Student"}</strong>
            <small>{student?.id ? `ID: STU-${student.id}` : "Student Account"}</small>
          </span>
          <span className="student-header-chevron">
            <HeaderIcon name="chevron" />
          </span>
        </button>

        {dropdownOpen && (
          <div className="student-header-dropdown-menu" role="menu">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setDropdownOpen(false);
                navigate("/student/profile");
              }}
            >
              My Profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setDropdownOpen(false);
                navigate("/student/profile/edit");
              }}
            >
              Edit Profile
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setDropdownOpen(false);
                navigate("/student/dashboard");
              }}
            >
              Dashboard
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setDropdownOpen(false);
                navigate("/student/notifications");
              }}
            >
              Notifications
            </button>
            <div className="student-header-dropdown-divider" />
            <button
              type="button"
              role="menuitem"
              className="danger"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default StudentHeaderActions;
