import { API_ORIGIN } from "../../../services/environment.js"
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import "./Leave.css";

const API_URL = API_ORIGIN;

const ApplyLeave = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    if (!fromDate || !toDate) {
      setError("Please select both From Date and To Date.");
      return;
    }

    if (fromDate > toDate) {
      setError("To Date cannot be earlier than From Date.");
      return;
    }

    if (reason.trim().length < 5) {
      setError("Please enter a valid leave reason (at least 5 characters).");
      return;
    }

    try {
      setSubmitting(true);
      setError("");

      const res = await fetch(`${API_URL}/api/student/leaves`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          from_date: fromDate,
          to_date: toDate,
          reason: reason.trim()
        })
      });

      if (res.status === 401 || res.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to submit leave request.");
      }

      navigate("/student/leaves", { replace: true });
    } catch (err) {
      setError(err.message || "Unable to submit leave request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="student-leave-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="student-leave-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        <header className="student-leave-topbar">
          <div>
            <span className="student-leave-eyebrow">HOSTEL SERVICES</span>
            <h1>Apply Leave</h1>
            <p>Submit a hostel leave request for review.</p>
          </div>

          <button
            type="button"
            className="student-leave-secondary-btn"
            onClick={() => navigate("/student/leaves")}
          >
            Back to My Leave
          </button>
        </header>

        <section className="student-leave-panel student-leave-form-panel">
          {error && (
            <div className="student-leave-error" role="alert">
              <span>{error}</span>
            </div>
          )}

          <form className="student-leave-form" onSubmit={handleSubmit}>
            <div className="student-leave-form-grid">
              <div className="student-leave-field">
                <label htmlFor="leave-from-date">From Date *</label>
                <input
                  id="leave-from-date"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  required
                />
              </div>

              <div className="student-leave-field">
                <label htmlFor="leave-to-date">To Date *</label>
                <input
                  id="leave-to-date"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(e) => setToDate(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="student-leave-field">
              <label htmlFor="leave-reason">Reason for Leave *</label>
              <textarea
                id="leave-reason"
                rows={4}
                placeholder="Describe the reason for your hostel leave..."
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div className="student-leave-form-actions">
              <button
                type="button"
                className="student-leave-secondary-btn"
                onClick={() => navigate("/student/leaves")}
                disabled={submitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="student-leave-primary-btn"
                disabled={submitting}
              >
                {submitting ? "Submitting..." : "Submit Leave Request"}
              </button>
            </div>
          </form>
        </section>

        <footer className="student-leave-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default ApplyLeave;
