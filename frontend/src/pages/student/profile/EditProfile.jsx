import { API_ORIGIN } from "../../../services/environment.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import PasswordInput from "../../components/common/PasswordInput";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "./EditProfile.css";

const API_URL = API_ORIGIN;

function EditIcon({ name }) {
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
    case "bell":
      return (
        <svg {...props}>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      );
    case "chevron-down":
      return (
        <svg {...props}>
          <path d="m6 9 6 6 6-6" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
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

const EditProfile = () => {
  const navigate = useNavigate();
  const dropdownRef = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [student, setStudent] = useState(() => getStoredStudent());
  const [unreadCount, setUnreadCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);
  const [photoError, setPhotoError] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: ""
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const [passwordForm, setPasswordForm] = useState({
    current_password: "",
    new_password: "",
    confirm_password: ""
  });
  const [passwordErrors, setPasswordErrors] = useState({});

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    const handleOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [dropdownOpen]);

  const fetchProfileAndAlerts = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setLoadError("");

      const [profileRes, notifRes, annRes] = await Promise.all([
        fetch(`${API_URL}/api/student/profile`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${API_URL}/api/student/notifications/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        }),
        fetch(`${API_URL}/api/student/announcements/unread-count`, {
          headers: { Authorization: `Bearer ${token}` }
        })
      ]);

      if (profileRes.status === 401 || profileRes.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const profileData = await profileRes.json();
      if (!profileRes.ok || !profileData.success) {
        throw new Error(profileData.message || "Failed to fetch profile.");
      }

      const loaded = profileData.student;
      setStudent(loaded);
      setPhotoError(false);
      setFormData({
        name: loaded.name || "",
        email: loaded.email || "",
        mobile: loaded.mobile || ""
      });
      localStorage.setItem("student", JSON.stringify(loaded));
      window.dispatchEvent(new Event("student-profile-updated"));

      let totalUnread = 0;
      if (notifRes.ok) {
        const notifData = await notifRes.json();
        totalUnread += Number(notifData?.unreadCount || 0);
      }
      if (annRes.ok) {
        const annData = await annRes.json();
        totalUnread += Number(annData?.unreadCount || 0);
      }
      setUnreadCount(totalUnread);
    } catch (err) {
      console.error("Edit Profile Load Error:", err);
      setLoadError(err.message || "Unable to load student profile.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProfileAndAlerts();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchProfileAndAlerts]);

  const handleFieldChange = (event) => {
    const { name, value } = event.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value
    }));
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({
        ...prev,
        [name]: ""
      }));
    }
  };

  const validateForm = () => {
    const errors = {};
    const trimmedName = formData.name.replace(/\s+/g, " ").trim();
    const trimmedEmail = formData.email.trim();
    const trimmedMobile = formData.mobile.trim();

    if (!trimmedName) {
      errors.name = "Full name is required.";
    } else if (trimmedName.length < 2 || trimmedName.length > 100) {
      errors.name = "Full name must be between 2 and 100 characters.";
    }

    if (!trimmedEmail) {
      errors.email = "Email address is required.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmedEmail)) {
      errors.email = "Please enter a valid email address.";
    }

    if (!trimmedMobile) {
      errors.mobile = "Mobile number is required.";
    } else if (!/^\d{10}$/.test(trimmedMobile)) {
      errors.mobile = "Mobile number must be exactly 10 numeric digits.";
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!validateForm()) {
      showToast("error", "Please fix the highlighted validation errors.");
      return;
    }

    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setSaving(true);

      const response = await fetch(`${API_URL}/api/student/profile`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          name: formData.name.replace(/\s+/g, " ").trim(),
          email: formData.email.trim().toLowerCase(),
          mobile: formData.mobile.trim()
        })
      });

      if (response.status === 401) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to update profile.");
      }

      const updatedStudent = data.student;
      setStudent(updatedStudent);
      localStorage.setItem("student", JSON.stringify(updatedStudent));
      window.dispatchEvent(new Event("student-profile-updated"));

      navigate("/student/profile", {
        replace: true,
        state: {
          profileUpdated: data.message || "Profile updated successfully."
        }
      });
    } catch (err) {
      console.error("Update Profile Error:", err);
      showToast("error", err.message || "Unable to update student profile.");
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordChangeSubmit = async (event) => {
    event.preventDefault();
    const errs = {};
    if (!passwordForm.current_password) errs.current_password = "Current password is required.";
    if (!passwordForm.new_password || passwordForm.new_password.length < 6) {
      errs.new_password = "New password must be at least 6 characters.";
    }
    if (passwordForm.new_password !== passwordForm.confirm_password) {
      errs.confirm_password = "New password and confirm password do not match.";
    }
    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      return;
    }

    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setChangingPassword(true);
      setPasswordErrors({});
      const res = await fetch(`${API_URL}/api/student/change-password`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(passwordForm)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to update password.");
      }
      if (data.token) {
        localStorage.setItem("studentToken", data.token);
      }
      setPasswordForm({ current_password: "", new_password: "", confirm_password: "" });
      showToast("success", data.message || "Password updated successfully.");
    } catch (err) {
      showToast("error", err.message || "Unable to change password.");
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogout = () => {
    setDropdownOpen(false);
    clearStudentSession();
    navigate("/student/login", { replace: true });
  };

  const savedPhotoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";

  return (
    <div className="editprofile-page">
      <StudentSidebar
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="editprofile-main">
        <StudentMobileHeader
          mobileOpen={menuOpen}
          onMenuClick={() => setMenuOpen((prev) => !prev)}
          student={student}
        />

        {toast && (
          <div className={`editprofile-toast tone-${toast.type}`} role="status">
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}

        <header className="editprofile-header">
          <div className="editprofile-header-text">
            <span className="editprofile-eyebrow">STUDENT PORTAL</span>
            <h1>Edit Profile</h1>
            <p>Update your personal contact details or account password.</p>
          </div>

          <div className="editprofile-header-actions">
            <button
              type="button"
              className="editprofile-bell-btn"
              onClick={() => navigate("/student/notifications")}
              aria-label="Open notifications"
            >
              <EditIcon name="bell" />
              {unreadCount > 0 && (
                <span className="editprofile-bell-badge">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>

            <div className="editprofile-dropdown-wrap" ref={dropdownRef}>
              <button
                type="button"
                className="editprofile-profile-trigger"
                onClick={() => setDropdownOpen((prev) => !prev)}
                aria-expanded={dropdownOpen}
                aria-haspopup="menu"
              >
                <span className="editprofile-trigger-avatar">
                  {savedPhotoUrl ? (
                    <img
                      src={savedPhotoUrl}
                      alt={student?.name || "Student"}
                      onError={() => setPhotoError(true)}
                    />
                  ) : (
                    <span>{getStudentInitials(student?.name || formData.name)}</span>
                  )}
                </span>
                <span className="editprofile-trigger-meta">
                  <strong>{student?.name || "Student"}</strong>
                  <small>{student?.id ? `STU-${student.id}` : "Student"}</small>
                </span>
                <span className="editprofile-trigger-chevron">
                  <EditIcon name="chevron-down" />
                </span>
              </button>

              {dropdownOpen && (
                <div className="editprofile-dropdown-menu" role="menu">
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
                  <div className="editprofile-dropdown-divider" />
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
        </header>

        {loadError && (
          <div className="editprofile-error-banner" role="alert">
            <div>
              <strong>Unable to load student profile</strong>
              <span>{loadError}</span>
            </div>
            <button type="button" onClick={fetchProfileAndAlerts}>
              Retry
            </button>
          </div>
        )}

        {loading && !student ? (
          <div className="editprofile-skeleton-wrap" aria-label="Loading edit profile form">
            <div className="editprofile-skeleton-form-card" />
          </div>
        ) : (
          <div className="editprofile-form-stack">
            <form className="editprofile-card" onSubmit={handleSubmit} noValidate>
              <div className="editprofile-card-head">
                <span className="editprofile-section-eyebrow">PERSONAL INFORMATION</span>
                <h2>Basic Details</h2>
              </div>

              <div className="editprofile-inputs-grid">
                <div className="editprofile-field">
                  <label htmlFor="editprofile-name">
                    Full Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="editprofile-name"
                    name="name"
                    type="text"
                    maxLength={100}
                    placeholder="Enter your full name"
                    value={formData.name}
                    onChange={handleFieldChange}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.name)}
                  />
                  {fieldErrors.name && (
                    <span className="editprofile-inline-error">{fieldErrors.name}</span>
                  )}
                </div>

                <div className="editprofile-field">
                  <label htmlFor="editprofile-email">
                    Email Address <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="editprofile-email"
                    name="email"
                    type="email"
                    placeholder="Enter your registered email"
                    value={formData.email}
                    onChange={handleFieldChange}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.email)}
                  />
                  {fieldErrors.email && (
                    <span className="editprofile-inline-error">{fieldErrors.email}</span>
                  )}
                </div>

                <div className="editprofile-field editprofile-field-full">
                  <label htmlFor="editprofile-mobile">
                    Mobile Number <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="editprofile-mobile"
                    name="mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="Enter 10-digit mobile number"
                    value={formData.mobile}
                    onChange={handleFieldChange}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.mobile)}
                  />
                  {fieldErrors.mobile && (
                    <span className="editprofile-inline-error">{fieldErrors.mobile}</span>
                  )}
                </div>
              </div>

              <div className="editprofile-form-actions">
                <button
                  type="button"
                  className="editprofile-btn editprofile-btn-cancel"
                  onClick={() => navigate("/student/profile")}
                  disabled={saving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="editprofile-btn editprofile-btn-save"
                  disabled={saving}
                >
                  <EditIcon name="check" />
                  <span>{saving ? "Saving..." : "Save Changes"}</span>
                </button>
              </div>
            </form>

            <form
              id="change-password"
              className="editprofile-card"
              onSubmit={handlePasswordChangeSubmit}
              noValidate
            >
              <div className="editprofile-card-head">
                <span className="editprofile-section-eyebrow">ACCOUNT SECURITY</span>
                <h2>Change Password</h2>
              </div>

              <div className="editprofile-inputs-grid">
                <div className="editprofile-field editprofile-field-full">
                  <label htmlFor="cp-current">
                    Current Password <span aria-hidden="true">*</span>
                  </label>
                  <PasswordInput
                    id="cp-current"
                    name="current_password"
                    value={passwordForm.current_password}
                    onChange={(e) => {
                      setPasswordForm((prev) => ({ ...prev, current_password: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, current_password: "" }));
                    }}
                    placeholder="Enter current password"
                    autoComplete="current-password"
                  />
                  {passwordErrors.current_password && (
                    <span className="editprofile-inline-error">{passwordErrors.current_password}</span>
                  )}
                </div>

                <div className="editprofile-field">
                  <label htmlFor="cp-new">
                    New Password <span aria-hidden="true">*</span>
                  </label>
                  <PasswordInput
                    id="cp-new"
                    name="new_password"
                    value={passwordForm.new_password}
                    onChange={(e) => {
                      setPasswordForm((prev) => ({ ...prev, new_password: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, new_password: "" }));
                    }}
                    placeholder="Enter new password (min 6 chars)"
                    autoComplete="new-password"
                  />
                  {passwordErrors.new_password && (
                    <span className="editprofile-inline-error">{passwordErrors.new_password}</span>
                  )}
                </div>

                <div className="editprofile-field">
                  <label htmlFor="cp-confirm">
                    Confirm New Password <span aria-hidden="true">*</span>
                  </label>
                  <PasswordInput
                    id="cp-confirm"
                    name="confirm_password"
                    value={passwordForm.confirm_password}
                    onChange={(e) => {
                      setPasswordForm((prev) => ({ ...prev, confirm_password: e.target.value }));
                      setPasswordErrors((prev) => ({ ...prev, confirm_password: "" }));
                    }}
                    placeholder="Confirm new password"
                    autoComplete="new-password"
                  />
                  {passwordErrors.confirm_password && (
                    <span className="editprofile-inline-error">{passwordErrors.confirm_password}</span>
                  )}
                </div>
              </div>

              <div className="editprofile-form-actions">
                <button
                  type="submit"
                  className="editprofile-btn editprofile-btn-save"
                  disabled={changingPassword}
                >
                  <EditIcon name="check" />
                  <span>{changingPassword ? "Updating Password..." : "Update Password"}</span>
                </button>
              </div>
            </form>
          </div>
        )}

        <footer className="editprofile-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default EditProfile;
