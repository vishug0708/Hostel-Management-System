import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  getStoredStudent,
  getStudentInitials,
  isStudentPortalRestrictedLocal,
  resolveStudentPhotoUrl
} from "./studentPortalUtils";
import "./StudentMobileHeader.css";

const StudentMobileHeader = ({
  onMenuClick = () => {},
  mobileOpen = false,
  student: studentProp = null
}) => {
  const navigate = useNavigate();
  const [storedStudent, setStoredStudent] = useState(() => getStoredStudent());
  const [photoError, setPhotoError] = useState(false);

  const student = studentProp || storedStudent;

  useEffect(() => {
    const syncStudent = () => {
      setStoredStudent(getStoredStudent());
      setPhotoError(false);
    };

    window.addEventListener("storage", syncStudent);
    window.addEventListener("student-profile-updated", syncStudent);
    return () => {
      window.removeEventListener("storage", syncStudent);
      window.removeEventListener("student-profile-updated", syncStudent);
    };
  }, []);

  const photoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";

  return (
    <>
      <header className="student-mobile-header">
        <button
          type="button"
          className="student-mobile-menu-btn"
          onClick={onMenuClick}
          aria-label={mobileOpen ? "Close student menu" : "Open student menu"}
          aria-expanded={mobileOpen}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <line x1="4" y1="6" x2="20" y2="6" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="18" x2="20" y2="18" />
          </svg>
        </button>

        <button
          type="button"
          className="student-mobile-brand"
          onClick={() =>
            navigate(
              isStudentPortalRestrictedLocal()
                ? "/student/hostel-cancellation"
                : "/student/dashboard"
            )
          }
          aria-label="Go to student dashboard"
        >
          <span className="student-mobile-brand-icon" aria-hidden="true">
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
          </span>
          <span className="student-mobile-brand-text">
            <strong>Hostel</strong>
            <span>Student Portal</span>
          </span>
        </button>

        <button
          type="button"
          className="student-mobile-avatar-btn"
          onClick={() =>
            navigate(
              isStudentPortalRestrictedLocal()
                ? "/student/hostel-cancellation"
                : "/student/profile"
            )
          }
          aria-label="Open student profile"
        >
          {photoUrl ? (
            <img
              src={photoUrl}
              alt="Student profile"
              onError={() => setPhotoError(true)}
            />
          ) : (
            <span>{getStudentInitials(student?.name)}</span>
          )}
        </button>
      </header>
      <div className="student-mobile-header-spacer" aria-hidden="true" />
    </>
  );
};

export default StudentMobileHeader;
