import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "./EditProfile.css";

const API_URL = API_ORIGIN;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const GENDER_OPTIONS = ["Male", "Female", "Other", "Prefer not to say"];
const RELATIONSHIP_OPTIONS = [
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Uncle",
  "Aunt",
  "Grandfather",
  "Grandmother",
  "Guardian",
  "Other"
];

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
    case "camera":
      return (
        <svg {...props}>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <polyline points="20 6 9 17 4 12" />
        </svg>
      );
    case "upload":
      return (
        <svg {...props}>
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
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
  const fileInputRef = useRef(null);
  const dropdownRef = useRef(null);
  const objectUrlRef = useRef("");

  const [menuOpen, setMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [student, setStudent] = useState(() => getStoredStudent());
  const [unreadCount, setUnreadCount] = useState(0);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState(null);
  const [photoPreview, setPhotoPreview] = useState("");
  const [photoError, setPhotoError] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    mobile: "",
    date_of_birth: "",
    gender: "",
    permanent_address: "",
    guardian_name: "",
    guardian_mobile: "",
    guardian_relationship: "",
    photo: null
  });
  const [fieldErrors, setFieldErrors] = useState({});

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    return () => {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
      }
    };
  }, []);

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
        mobile: loaded.mobile || "",
        date_of_birth: loaded.date_of_birth ? String(loaded.date_of_birth).slice(0, 10) : "",
        gender: loaded.gender || "",
        permanent_address: loaded.permanent_address ?? loaded.address ?? "",
        guardian_name: loaded.guardian_name ?? loaded.parent_name ?? "",
        guardian_mobile: loaded.guardian_mobile ?? loaded.parent_mobile ?? "",
        guardian_relationship: loaded.guardian_relationship || "",
        photo: null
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

  const handlePhotoChange = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      const msg = "Unsupported format. Please choose a JPG, JPEG, PNG or WEBP image.";
      setFieldErrors((prev) => ({ ...prev, photo: msg }));
      showToast("error", msg);
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      const msg = "Selected file exceeds the 5 MB size limit.";
      setFieldErrors((prev) => ({ ...prev, photo: msg }));
      showToast("error", msg);
      return;
    }

    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
    }
    const nextPreview = URL.createObjectURL(file);
    objectUrlRef.current = nextPreview;

    setPhotoError(false);
    setPhotoPreview(nextPreview);
    setFormData((prev) => ({
      ...prev,
      photo: file
    }));
    setFieldErrors((prev) => ({ ...prev, photo: "" }));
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

    if (formData.date_of_birth) {
      const todayIso = new Date().toISOString().slice(0, 10);
      if (formData.date_of_birth > todayIso) {
        errors.date_of_birth = "Date of birth cannot be in the future.";
      }
    }

    if (formData.guardian_mobile.trim() && !/^\d{10}$/.test(formData.guardian_mobile.trim())) {
      errors.guardian_mobile = "Guardian mobile number must be exactly 10 digits.";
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

      const body = new FormData();
      body.append("name", formData.name.replace(/\s+/g, " ").trim());
      body.append("email", formData.email.trim().toLowerCase());
      body.append("mobile", formData.mobile.trim());
      body.append("date_of_birth", formData.date_of_birth);
      body.append("gender", formData.gender);
      body.append("permanent_address", formData.permanent_address.trim());
      body.append("guardian_name", formData.guardian_name.trim());
      body.append("guardian_mobile", formData.guardian_mobile.trim());
      body.append("guardian_relationship", formData.guardian_relationship);
      if (formData.photo) {
        body.append("photo", formData.photo);
      }

      const response = await fetch(`${API_URL}/api/student/profile`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
        body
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

  const handleLogout = () => {
    setDropdownOpen(false);
    clearStudentSession();
    navigate("/student/login", { replace: true });
  };

  const savedPhotoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";
  const displayedPhotoUrl = photoPreview || savedPhotoUrl;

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

        {/* PAGE HEADER */}
        <header className="editprofile-header">
          <div className="editprofile-header-text">
            <span className="editprofile-eyebrow">STUDENT PORTAL</span>
            <h1>Edit Profile</h1>
            <p>Update your personal information and profile photo.</p>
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
            <div className="editprofile-skeleton-photo-card" />
            <div className="editprofile-skeleton-form-card" />
          </div>
        ) : (
          <form className="editprofile-form-stack" onSubmit={handleSubmit} noValidate>
            {/* FULL-WIDTH PROFILE PHOTO CARD */}
            <section className="editprofile-card editprofile-photo-card">
              <div className="editprofile-photo-stage">
                <div className="editprofile-photo-circle">
                  {displayedPhotoUrl ? (
                    <img
                      src={displayedPhotoUrl}
                      alt={formData.name || "Student profile preview"}
                      onError={() => setPhotoError(true)}
                    />
                  ) : (
                    <span>{getStudentInitials(formData.name || student?.name)}</span>
                  )}
                </div>

                <button
                  type="button"
                  className="editprofile-photo-camera-btn"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Choose new profile photo"
                  title="Choose new profile photo"
                >
                  <EditIcon name="camera" />
                </button>
              </div>

              <div className="editprofile-photo-divider" aria-hidden="true" />

              <div className="editprofile-photo-info">
                <span className="editprofile-section-eyebrow">PROFILE PHOTO</span>
                <h2>Update Your Photo</h2>
                <p className="editprofile-photo-note">
                  Maximum file size: 5 MB · Supported formats: JPG, JPEG, PNG and WEBP
                </p>

                <div className="editprofile-photo-controls">
                  <button
                    type="button"
                    className="editprofile-choose-btn"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving}
                  >
                    <EditIcon name="upload" />
                    <span>Choose Photo</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    id="editprofile-photo-input"
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handlePhotoChange}
                    hidden
                  />

                  {formData.photo && (
                    <span className="editprofile-selected-file">
                      Selected: {formData.photo.name}
                    </span>
                  )}
                </div>

                {fieldErrors.photo && (
                  <p className="editprofile-inline-error">{fieldErrors.photo}</p>
                )}
              </div>
            </section>

            {/* PERSONAL INFORMATION CARD */}
            <section className="editprofile-card">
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
                  <label htmlFor="editprofile-dob">Date of Birth</label>
                  <input
                    id="editprofile-dob"
                    name="date_of_birth"
                    type="date"
                    max={new Date().toISOString().slice(0, 10)}
                    value={formData.date_of_birth}
                    onChange={handleFieldChange}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.date_of_birth)}
                  />
                  {fieldErrors.date_of_birth && (
                    <span className="editprofile-inline-error">{fieldErrors.date_of_birth}</span>
                  )}
                </div>

                <div className="editprofile-field">
                  <label htmlFor="editprofile-gender">Gender</label>
                  <select
                    id="editprofile-gender"
                    name="gender"
                    value={formData.gender}
                    onChange={handleFieldChange}
                    disabled={saving}
                    style={{
                      width: "100%",
                      height: 44,
                      padding: "0 12px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      background: "#fff",
                      fontSize: 14
                    }}
                  >
                    <option value="">Select gender</option>
                    {GENDER_OPTIONS.map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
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

                <div className="editprofile-field">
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

                <div className="editprofile-field editprofile-field-full">
                  <label htmlFor="editprofile-address">Permanent Address</label>
                  <textarea
                    id="editprofile-address"
                    name="permanent_address"
                    rows={3}
                    placeholder="Enter your permanent address"
                    value={formData.permanent_address}
                    onChange={handleFieldChange}
                    disabled={saving}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      fontFamily: "inherit",
                      fontSize: 14,
                      resize: "vertical"
                    }}
                  />
                </div>

                <div className="editprofile-field">
                  <label htmlFor="editprofile-guardian-name">Parent / Guardian Name</label>
                  <input
                    id="editprofile-guardian-name"
                    name="guardian_name"
                    type="text"
                    placeholder="Enter parent or guardian name"
                    value={formData.guardian_name}
                    onChange={handleFieldChange}
                    disabled={saving}
                  />
                </div>

                <div className="editprofile-field">
                  <label htmlFor="editprofile-guardian-mobile">Guardian Mobile Number</label>
                  <input
                    id="editprofile-guardian-mobile"
                    name="guardian_mobile"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10-digit guardian mobile"
                    value={formData.guardian_mobile}
                    onChange={handleFieldChange}
                    disabled={saving}
                    aria-invalid={Boolean(fieldErrors.guardian_mobile)}
                  />
                  {fieldErrors.guardian_mobile && (
                    <span className="editprofile-inline-error">{fieldErrors.guardian_mobile}</span>
                  )}
                </div>

                <div className="editprofile-field editprofile-field-full">
                  <label htmlFor="editprofile-relationship">Guardian Relationship</label>
                  <select
                    id="editprofile-relationship"
                    name="guardian_relationship"
                    value={formData.guardian_relationship}
                    onChange={handleFieldChange}
                    disabled={saving}
                    style={{
                      width: "100%",
                      height: 44,
                      padding: "0 12px",
                      borderRadius: 10,
                      border: "1px solid #cbd5e1",
                      background: "#fff",
                      fontSize: 14
                    }}
                  >
                    <option value="">Select relationship</option>
                    {RELATIONSHIP_OPTIONS.map((rel) => (
                      <option key={rel} value={rel}>{rel}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div
                style={{
                  marginTop: 22,
                  padding: "16px 18px",
                  borderRadius: 12,
                  background: "#F8FAFC",
                  border: "1px solid #E2E8F0"
                }}
              >
                <span className="editprofile-section-eyebrow">ACADEMIC &amp; HOSTEL (READ-ONLY)</span>
                <div className="editprofile-inputs-grid" style={{ marginTop: 10 }}>
                  <div className="editprofile-field">
                    <label>Student ID</label>
                    <input type="text" readOnly value={student?.id ? `STU-${student.id}` : "Not Assigned"} disabled />
                  </div>
                  <div className="editprofile-field">
                    <label>College</label>
                    <input type="text" readOnly value={student?.college || "Not Provided"} disabled />
                  </div>
                  <div className="editprofile-field">
                    <label>Course</label>
                    <input type="text" readOnly value={student?.course || "Not Provided"} disabled />
                  </div>
                  <div className="editprofile-field">
                    <label>Admission Year / Semester</label>
                    <input
                      type="text"
                      readOnly
                      value={`${student?.admission_year || "Not Provided"} · ${student?.current_semester || "Not Assigned"}`}
                      disabled
                    />
                  </div>
                  <div className="editprofile-field">
                    <label>Hostel / Room / Bed</label>
                    <input
                      type="text"
                      readOnly
                      value={`${student?.hostel || "Not Assigned"}${student?.room_no ? ` · Room ${student.room_no}` : ""}${student?.bed_no ? ` · Bed ${student.bed_no}` : ""}`}
                      disabled
                    />
                  </div>
                  <div className="editprofile-field">
                    <label>Guardian Email (Admin-Controlled)</label>
                    <input type="text" readOnly value={student?.parent_email || "Not Provided"} disabled />
                  </div>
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
            </section>
          </form>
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
