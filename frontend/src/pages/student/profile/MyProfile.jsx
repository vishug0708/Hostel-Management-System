import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  formatPortalDate,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "./MyProfile.css";

const API_URL = API_ORIGIN;
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

function ProfileIcon({ name }) {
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
    case "user":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
        </svg>
      );
    case "id":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <circle cx="8.5" cy="11.5" r="2" />
          <path d="M13.5 10h4.5" />
          <path d="M13.5 14h4.5" />
        </svg>
      );
    case "mail":
      return (
        <svg {...props}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
    case "phone":
      return (
        <svg {...props}>
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
        </svg>
      );
    case "map":
      return (
        <svg {...props}>
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case "graduation":
      return (
        <svg {...props}>
          <path d="m22 10-10-5-10 5 10 5 10-5Z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
      );
    case "book":
      return (
        <svg {...props}>
          <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
          <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
        </svg>
      );
    case "home":
      return (
        <svg {...props}>
          <path d="M3 10.5 12 3l9 7.5" />
          <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
        </svg>
      );
    case "bed":
      return (
        <svg {...props}>
          <path d="M3 7v11" />
          <path d="M21 18v-5a3 3 0 0 0-3-3H8v8" />
          <path d="M3 15h18" />
          <circle cx="6" cy="11.5" r="1.5" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
        </svg>
      );
    case "camera":
      return (
        <svg {...props}>
          <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z" />
          <circle cx="12" cy="13" r="4" />
        </svg>
      );
    case "edit":
      return (
        <svg {...props}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      );
    case "arrow-left":
      return (
        <svg {...props}>
          <path d="m15 18-6-6 6-6" />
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

function InfoField({ icon, label, value }) {
  return (
    <div className="myprofile-field">
      <div className="myprofile-field-icon">
        <ProfileIcon name={icon} />
      </div>
      <div className="myprofile-field-body">
        <span className="myprofile-field-label">{label}</span>
        <strong className="myprofile-field-value">{value || "Not Provided"}</strong>
      </div>
    </div>
  );
}

const MyProfile = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const photoInputRef = useRef(null);

  const [menuOpen, setMenuOpen] = useState(false);
  const [student, setStudent] = useState(() => getStoredStudent());
  const [loading, setLoading] = useState(true);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState(() =>
    location.state?.profileUpdated
      ? { type: "success", message: location.state.profileUpdated }
      : null
  );

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const fetchProfile = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/student/profile`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (response.status === 401 || response.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load profile.");
      }

      setStudent(data.student);
      setPhotoError(false);
      localStorage.setItem("student", JSON.stringify(data.student));
      window.dispatchEvent(new Event("student-profile-updated"));
    } catch (err) {
      console.error("Student Profile Error:", err);
      setError(err.message || "Unable to fetch profile details.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProfile();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchProfile]);

  const handleQuickPhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast("error", "Unsupported file format. Please select JPG, JPEG, PNG or WEBP.");
      return;
    }

    if (file.size > MAX_PHOTO_BYTES) {
      showToast("error", "Photo size exceeds 5 MB. Please choose a smaller image.");
      return;
    }

    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setPhotoUploading(true);
      const body = new FormData();
      body.append("photo", file);

      const response = await fetch(`${API_URL}/api/student/profile`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${token}` },
        body
      });

      if (response.status === 401 || response.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to update profile photo.");
      }

      setStudent(data.student);
      setPhotoError(false);
      localStorage.setItem("student", JSON.stringify(data.student));
      window.dispatchEvent(new Event("student-profile-updated"));
      showToast("success", data.message || "Profile photo updated successfully.");
    } catch (err) {
      showToast("error", err.message || "Unable to upload profile photo.");
    } finally {
      setPhotoUploading(false);
    }
  };

  const photoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";
  const formattedStudentId = student?.id ? `STU-${student.id}` : "—";

  return (
    <div className="myprofile-page">
      <StudentSidebar
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="myprofile-main">
        <StudentMobileHeader
          mobileOpen={menuOpen}
          onMenuClick={() => setMenuOpen((prev) => !prev)}
          student={student}
        />

        {toast && (
          <div className={`myprofile-toast tone-${toast.type}`} role="status">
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
        <header className="myprofile-header">
          <div className="myprofile-header-text">
            <span className="myprofile-eyebrow">STUDENT PROFILE</span>
            <h1>My Profile</h1>
            <p>View and manage your personal, academic and hostel information.</p>
          </div>

          <div className="myprofile-header-actions">
            <button
              type="button"
              className="myprofile-btn myprofile-btn-outline"
              onClick={() => navigate("/student/dashboard")}
            >
              <ProfileIcon name="arrow-left" />
              <span>Back to Dashboard</span>
            </button>

            <button
              type="button"
              className="myprofile-btn myprofile-btn-primary"
              onClick={() => navigate("/student/profile/edit")}
            >
              <ProfileIcon name="edit" />
              <span>Edit Profile</span>
            </button>
          </div>
        </header>

        {error && (
          <div className="myprofile-error-banner" role="alert">
            <div>
              <strong>Unable to load profile</strong>
              <span>{error}</span>
            </div>
            <button type="button" onClick={fetchProfile}>
              Retry
            </button>
          </div>
        )}

        {loading && !student ? (
          <div className="myprofile-skeleton-wrap" aria-label="Loading student profile">
            <div className="myprofile-skeleton-banner" />
            <div className="myprofile-cards-grid">
              {[1, 2, 3, 4].map((item) => (
                <div key={item} className="myprofile-skeleton-card" />
              ))}
            </div>
            <div className="myprofile-skeleton-card myprofile-skeleton-wide" />
          </div>
        ) : (
          <>
            {/* STUDENT PROFILE BANNER */}
            <section className="myprofile-banner">
              <div className="myprofile-banner-identity">
                <div className="myprofile-avatar-wrap">
                  <div className="myprofile-avatar">
                    {photoUrl ? (
                      <img
                        src={photoUrl}
                        alt={student?.name || "Student"}
                        onError={() => setPhotoError(true)}
                      />
                    ) : (
                      <span>{getStudentInitials(student?.name)}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="myprofile-camera-badge"
                    onClick={() => photoInputRef.current?.click()}
                    disabled={photoUploading}
                    aria-label="Change profile photo"
                    title="Change profile photo"
                  >
                    <ProfileIcon name="camera" />
                  </button>
                </div>

                <div className="myprofile-banner-meta">
                  <div className="myprofile-banner-badges">
                    <span className="myprofile-status-pill">
                      <span className="myprofile-status-dot" aria-hidden="true" />
                      {student?.status || "Active"}
                    </span>
                    <span className="myprofile-resident-pill">Hostel Resident</span>
                  </div>

                  <h2>{student?.name || "Student"}</h2>
                  <p>
                    Student ID: <strong>{formattedStudentId}</strong>
                  </p>
                </div>
              </div>

              <div className="myprofile-banner-actions">
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png,image/webp"
                  onChange={handleQuickPhotoUpload}
                  hidden
                />
                <button
                  type="button"
                  className="myprofile-change-photo-btn"
                  onClick={() => photoInputRef.current?.click()}
                  disabled={photoUploading}
                >
                  <ProfileIcon name="camera" />
                  <span>{photoUploading ? "Uploading..." : "Change Photo"}</span>
                </button>
                <small>JPG, JPEG, PNG or WEBP · Max 5 MB</small>
              </div>
            </section>

            {/* TWO-COLUMN PROFILE CARDS */}
            <div className="myprofile-cards-grid">
              {/* PERSONAL INFORMATION */}
              <section className="myprofile-card">
                <div className="myprofile-card-head">
                  <span className="myprofile-card-eyebrow">PERSONAL INFORMATION</span>
                  <h3>Basic Details</h3>
                </div>
                <div className="myprofile-fields-grid">
                  <InfoField
                    icon="user"
                    label="Full Name"
                    value={student?.name}
                  />
                  <InfoField
                    icon="calendar"
                    label="Date of Birth"
                    value={
                      student?.date_of_birth
                        ? formatPortalDate(student.date_of_birth)
                        : "Not Provided"
                    }
                  />
                  <InfoField
                    icon="user"
                    label="Gender"
                    value={student?.gender || "Not Provided"}
                  />
                  <InfoField
                    icon="id"
                    label="Student ID"
                    value={formattedStudentId}
                  />
                </div>
              </section>

              {/* CONTACT INFORMATION */}
              <section className="myprofile-card">
                <div className="myprofile-card-head">
                  <span className="myprofile-card-eyebrow">CONTACT INFORMATION</span>
                  <h3>Contact Details</h3>
                </div>
                <div className="myprofile-fields-grid">
                  <InfoField
                    icon="mail"
                    label="Email Address"
                    value={student?.email}
                  />
                  <InfoField
                    icon="phone"
                    label="Mobile Number"
                    value={student?.mobile}
                  />
                  <InfoField
                    icon="map"
                    label="Permanent Address"
                    value={student?.permanent_address || "Not Provided"}
                  />
                </div>
              </section>

              {/* ACADEMIC INFORMATION */}
              <section className="myprofile-card">
                <div className="myprofile-card-head">
                  <span className="myprofile-card-eyebrow">ACADEMIC INFORMATION</span>
                  <h3>College Details</h3>
                </div>
                <div className="myprofile-fields-grid">
                  <InfoField
                    icon="graduation"
                    label="College Name"
                    value={student?.college || "Not Provided"}
                  />
                  <InfoField
                    icon="book"
                    label="Course"
                    value={student?.course || "Not Provided"}
                  />
                  <InfoField
                    icon="calendar"
                    label="Admission Year"
                    value={student?.admission_year || "Not Provided"}
                  />
                  <InfoField
                    icon="book"
                    label="Current Semester"
                    value={student?.current_semester || "Not Assigned"}
                  />
                </div>
              </section>

              {/* HOSTEL INFORMATION */}
              <section className="myprofile-card">
                <div className="myprofile-card-head">
                  <span className="myprofile-card-eyebrow">HOSTEL INFORMATION</span>
                  <h3>Residence Details</h3>
                </div>
                <div className="myprofile-fields-grid">
                  <InfoField
                    icon="home"
                    label="Room Number"
                    value={student?.room_no || "Not Assigned"}
                  />
                  <InfoField
                    icon="home"
                    label="Block"
                    value={student?.block || "Not Assigned"}
                  />
                  <InfoField
                    icon="bed"
                    label="Bed Number"
                    value={student?.bed_no ? `Bed ${student.bed_no}` : "Not Assigned"}
                  />
                  <InfoField
                    icon="home"
                    label="Hostel Name"
                    value={student?.hostel || "Not Assigned"}
                  />
                  <InfoField
                    icon="bed"
                    label="Room Type"
                    value={student?.room_type || "Not Assigned"}
                  />
                  <InfoField
                    icon="calendar"
                    label="Allocation Date"
                    value={
                      student?.allocation_date
                        ? formatPortalDate(student.allocation_date)
                        : "Not Assigned"
                    }
                  />
                </div>
              </section>
            </div>

            {/* FULL-WIDTH EMERGENCY CONTACT CARD */}
            <section className="myprofile-card myprofile-emergency-card">
              <div className="myprofile-card-head">
                <span className="myprofile-card-eyebrow">EMERGENCY CONTACT</span>
                <h3>Parent / Guardian Information</h3>
              </div>
              <div className="myprofile-emergency-grid">
                <InfoField
                  icon="shield"
                  label="Parent / Guardian Name"
                  value={student?.guardian_name || "Not Provided"}
                />
                <InfoField
                  icon="phone"
                  label="Guardian Mobile Number"
                  value={student?.guardian_mobile || "Not Provided"}
                />
                <InfoField
                  icon="mail"
                  label="Guardian Email Address"
                  value={student?.parent_email || "Not Provided"}
                />
                <InfoField
                  icon="user"
                  label="Relationship"
                  value={student?.guardian_relationship || "Parent / Guardian"}
                />
              </div>
            </section>
          </>
        )}

        <footer className="myprofile-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default MyProfile;
