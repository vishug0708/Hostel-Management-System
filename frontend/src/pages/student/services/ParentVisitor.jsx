import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import { getStoredStudent } from "../../components/student/studentPortalUtils";
import "./StudentServicePlaceholder.css";

const ParentVisitor = () => {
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
          <span className="student-service-eyebrow">HOSTEL SERVICES</span>
          <h1>Parent / Visitor</h1>
          <p>Visitor passes and parent visit scheduling for hostel residents.</p>
        </header>

        <section className="student-service-card">
          <span className="student-service-badge">Service Unavailable</span>
          <h2>Parent / Visitor Management Is Not Yet Available</h2>
          <p>
            Online parent and visitor visit requests, security entry passes, and
            warden approval workflows are not enabled yet in this portal. Please
            contact your hostel office or rector directly to register a visitor.
          </p>

          <div className="student-service-actions">
            <button
              type="button"
              className="student-service-primary-btn"
              onClick={() => navigate("/student/gatepass")}
            >
              Go to Gate Pass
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

export default ParentVisitor;
