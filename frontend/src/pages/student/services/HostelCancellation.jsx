import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import { getStoredStudent } from "../../components/student/studentPortalUtils";
import "./StudentServicePlaceholder.css";

const HostelCancellation = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());

  return (
    <div className="student-service-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="student-service-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        <header className="student-service-topbar">
          <span className="student-service-eyebrow">OTHER SERVICES</span>
          <h1>Hostel Cancellation</h1>
          <p>Formal hostel checkout, clearance, and admission cancellation.</p>
        </header>

        <section className="student-service-card">
          <span className="student-service-badge">Service Unavailable</span>
          <h2>Online Hostel Cancellation Is Not Yet Available</h2>
          <p>
            Self-service hostel admission cancellation, room surrender, and
            clearance settlement workflows are not active online yet. No automatic
            room deallocation or fee invoice changes happen from this page. Please
            approach the hostel administration office for formal clearance.
          </p>

          <div className="student-service-actions">
            <button
              type="button"
              className="student-service-primary-btn"
              onClick={() => navigate("/student/room")}
            >
              View My Room
            </button>
            <button
              type="button"
              className="student-service-secondary-btn"
              onClick={() => navigate("/student/dashboard")}
            >
              Back to Dashboard
            </button>
          </div>
        </section>

        <footer className="student-service-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default HostelCancellation;
