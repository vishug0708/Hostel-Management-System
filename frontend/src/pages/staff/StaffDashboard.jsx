import { API_ORIGIN } from "../../services/environment.js"
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { isCricketBoxStaffRole } from "../components/cricketPortalUtils";
import "./StaffDashboard.css";

const API_URL = API_ORIGIN;

function getPhotoUrl(photo) {
  if (!photo) return "";
  const value = String(photo).trim();
  if (
    value.startsWith("data:") ||
    value.startsWith("blob:") ||
    value.startsWith("http://") ||
    value.startsWith("https://")
  )
    return value;
  const normalized = value.replace(/^\/+/, "");
  if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
  return `${API_URL}/uploads/staff/${normalized}`;
}

function StaffDashboard() {
  const navigate = useNavigate();

  // Instant render from session data
  const [staff, setStaff] = useState(() => {
    try {
      const saved = sessionStorage.getItem("staff") || localStorage.getItem("staff");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);
  const [photoError, setPhotoError] = useState(false);

  const isCricketStaff =
    Boolean(staff?.is_cricket_box_staff) || isCricketBoxStaffRole(staff?.role);

  useEffect(() => {
    const token = sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken");

    if (!token) {
      navigate("/staff/login", { replace: true });
      return;
    }

    if (isCricketStaff) {
      navigate("/staff/cricket-box", { replace: true });
      return;
    }

    const savedStaff = sessionStorage.getItem("staff") || localStorage.getItem("staff");
    if (savedStaff) {
      try {
        const parsedStaff = JSON.parse(savedStaff);
        if (isCricketBoxStaffRole(parsedStaff?.role)) {
          navigate("/staff/cricket-box", { replace: true });
          return;
        }
      } catch (error) {
        console.error("Staff data parse error:", error);
      }
    }

    fetchProfile();

    fetch(`${API_URL}/api/staff/announcements/unread-count`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.success) {
          setUnreadAnnouncements(Number(data.unreadCount || 0));
        }
      })
      .catch(() => {});
  }, [navigate]);

  const fetchProfile = async () => {
    const token = sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken");

    if (!token) return;

    try {
      const response = await fetch(`${API_URL}/api/staff/profile`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (response.status === 401) {
        handleLogout();
        return;
      }

      const data = await response.json();

      if (response.ok && data.success) {
        if (isCricketBoxStaffRole(data.staff?.role)) {
          sessionStorage.setItem("staff", JSON.stringify(data.staff));
          localStorage.setItem("staff", JSON.stringify(data.staff));
          navigate("/staff/cricket-box", { replace: true });
          return;
        }
        const saved = JSON.parse(
          sessionStorage.getItem("staff") || localStorage.getItem("staff") || "{}"
        );
        const mergedStaff = {
          ...saved,
          ...data.staff,
          photo:
            data.staff?.photo ||
            saved.photo ||
            sessionStorage.getItem("staffPhoto") ||
            localStorage.getItem("staffPhoto") ||
            "",
        };
        setStaff(mergedStaff);
        sessionStorage.setItem("staff", JSON.stringify(mergedStaff));
        localStorage.setItem("staff", JSON.stringify(mergedStaff));

        if (mergedStaff.photo) {
          const photoUrl = getPhotoUrl(mergedStaff.photo);
          sessionStorage.setItem("staffPhoto", photoUrl);
          localStorage.setItem("staffPhoto", photoUrl);
        }
      }
    } catch (error) {
      console.error("Staff Profile Error:", error);
    }
  };

  const closeMobileMenu = () => setMobileMenuOpen(false);

  const handleLogout = () => {
    ["staffToken", "staff", "staffPhoto", "currentStaffId"].forEach((k) => {
      sessionStorage.removeItem(k);
      localStorage.removeItem(k);
    });
    navigate("/staff/login", { replace: true });
  };

  const profilePhoto =
    !photoError
      ? getPhotoUrl(staff?.photo) ||
        sessionStorage.getItem("staffPhoto") ||
        localStorage.getItem("staffPhoto")
      : "";

  if (isCricketStaff) {
    return null;
  }

  return (
    <div className="staff-dashboard-page">
      <aside
        className={`staff-dashboard-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}
      >
        <div className="staff-dashboard-brand">
          <div className="staff-dashboard-brand-icon">🏠</div>
          <div>
            <strong>Hostel</strong>
            <span>Staff Panel</span>
          </div>
        </div>

        <nav className="staff-dashboard-nav">
          <button
            className="staff-dashboard-nav-item active"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/dashboard");
            }}
          >
            <span>📊</span>Dashboard
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/profile");
            }}
          >
            <span>👤</span>My Profile
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/attendance");
            }}
          >
            <span>📅</span>My Attendance
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/leaves");
            }}
          >
            <span>📝</span>My Leaves
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/salary");
            }}
          >
            <span>💰</span>My Salary
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/complaints");
            }}
          >
            <span>📝</span>Complaints
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/announcements");
            }}
          >
            <span>📢</span>
            <em className="staff-dashboard-nav-label">Announcements</em>
            {unreadAnnouncements > 0 && (
              <strong className="staff-dashboard-nav-badge">{unreadAnnouncements}</strong>
            )}
          </button>
          <button
            className="staff-dashboard-nav-item"
            onClick={() => {
              closeMobileMenu();
              navigate("/staff/change-password");
            }}
          >
            <span>🔐</span>Change Password
          </button>
        </nav>

        <button className="staff-dashboard-logout" onClick={handleLogout}>
          <span>🚪</span>Logout
        </button>
      </aside>

      {mobileMenuOpen && (
        <div className="staff-dashboard-overlay" onClick={closeMobileMenu} />
      )}

      <main className="staff-dashboard-main">
        <div className="staff-dashboard-mobile-header">
          <button
            className="staff-dashboard-hamburger"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open menu"
          >
            ☰
          </button>
          <div className="staff-dashboard-mobile-brand">
            <div className="staff-dashboard-brand-icon">🏠</div>
            <div>
              <strong>Hostel</strong>
              <span>Staff Panel</span>
            </div>
          </div>
          <button
            className="staff-dashboard-mobile-profile"
            onClick={() => navigate("/staff/profile")}
          >
            {profilePhoto ? (
              <img src={profilePhoto} alt="Staff profile" onError={() => setPhotoError(true)} />
            ) : (
              "👤"
            )}
          </button>
        </div>

        <header className="staff-dashboard-header">
          <div>
            <span>STAFF DASHBOARD</span>
            <h1>Welcome, {staff?.name || "Staff"}</h1>
            <p>Manage your hostel responsibilities from one place.</p>
          </div>
          <button
            className="staff-dashboard-header-profile"
            onClick={() => navigate("/staff/profile")}
          >
            {profilePhoto ? (
              <img src={profilePhoto} alt="Staff profile" onError={() => setPhotoError(true)} />
            ) : (
              "👤"
            )}
          </button>
        </header>

        <section className="staff-dashboard-welcome">
          <div>
            <span>STAFF ACCOUNT</span>
            <h2>{staff?.name || "Staff Member"}</h2>
            <p>
              {staff?.role || "Staff"}{" "}
              {staff?.staff_id ? `• ${staff.staff_id}` : ""}
            </p>
          </div>
          <div className="staff-dashboard-status">
            <span className="dot"></span>
            {String(staff?.status || "active").toLowerCase() === "active"
              ? "Active"
              : "Inactive"}
          </div>
        </section>

        <section className="staff-dashboard-cards">
          <button onClick={() => navigate("/staff/profile")}>
            <span>👤</span>
            <strong>My Profile</strong>
            <small>View your account information</small>
          </button>
          <button onClick={() => navigate("/staff/attendance")}>
            <span>📅</span>
            <strong>Attendance</strong>
            <small>Check attendance information</small>
          </button>
          <button onClick={() => navigate("/staff/complaints")}>
            <span>📝</span>
            <strong>Complaints</strong>
            <small>View assigned complaints</small>
          </button>
          <button onClick={() => navigate("/staff/announcements")}>
            <span>📢</span>
            <strong>Announcements</strong>
            <small>View hostel announcements</small>
          </button>
        </section>
      </main>
    </div>
  );
}

export default StaffDashboard;
