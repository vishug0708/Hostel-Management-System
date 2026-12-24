import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import { getIndiaTodayYmd } from "../../components/visitorPortalUtils";
import "./Visitor.css";

const API_URL = API_ORIGIN;

const RELATIONSHIP_OPTIONS = [
  "Father",
  "Mother",
  "Parent",
  "Guardian",
  "Brother",
  "Sister",
  "Sibling",
  "Relative",
  "Spouse",
  "Other"
];

const MAX_EXIT_TIME = "23:30";
const MAX_EXIT_LABEL = "11:30 PM";
const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const emptyMember = () => ({
  full_name: "",
  relationship: "Father",
  phone: "",
  email: "",
  photoFile: null,
  photoPreview: ""
});

const ApplyVisitor = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());

  const [loadingEligibility, setLoadingEligibility] = useState(true);
  const [eligibility, setEligibility] = useState(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [totalVisitors, setTotalVisitors] = useState(1);
  const [visitors, setVisitors] = useState([emptyMember(), emptyMember()]);
  const previewUrlsRef = useRef([]);
  const [visitDate, setVisitDate] = useState(() => getIndiaTodayYmd());
  const [exitDate, setExitDate] = useState(() => getIndiaTodayYmd());
  const [entryTime, setEntryTime] = useState("");
  const [exitTime, setExitTime] = useState("");
  const [exitTimeError, setExitTimeError] = useState("");
  const [purpose, setPurpose] = useState("");

  const loadEligibility = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoadingEligibility(true);
      setError("");

      const res = await fetch(`${API_URL}/api/student/visitors/eligibility`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Unable to verify visitor eligibility.");
      }

      setEligibility(data);
    } catch (err) {
      setError(err.message || "Unable to load eligibility details.");
    } finally {
      setLoadingEligibility(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadEligibility();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadEligibility]);

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const updateMemberField = (idx, field, value) => {
    setVisitors((prev) =>
      prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m))
    );
  };

  const handlePhotoChange = (idx, file) => {
    if (!file) {
      setVisitors((prev) =>
        prev.map((m, i) => {
          if (i !== idx) return m;
          if (m.photoPreview) URL.revokeObjectURL(m.photoPreview);
          return { ...m, photoFile: null, photoPreview: "" };
        })
      );
      return;
    }

    const mime = String(file.type || "").toLowerCase();
    if (!ALLOWED_TYPES.has(mime)) {
      setError(`Visitor ${idx + 1}: Only JPG, PNG, or WEBP photo files are allowed.`);
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError(`Visitor ${idx + 1}: Photo must be 2 MB or smaller.`);
      return;
    }

    setError("");
    const previewUrl = URL.createObjectURL(file);
    previewUrlsRef.current.push(previewUrl);
    setVisitors((prev) =>
      prev.map((m, i) => {
        if (i !== idx) return m;
        if (m.photoPreview) URL.revokeObjectURL(m.photoPreview);
        return { ...m, photoFile: file, photoPreview: previewUrl };
      })
    );
  };

  const handleEntryDateChange = (nextDate) => {
    setVisitDate(nextDate);
    setExitDate(nextDate);
  };

  const handleExitTimeChange = (nextExit) => {
    setExitTime(nextExit);
    const maxCap = eligibility?.visiting_hours?.max_exit_time || MAX_EXIT_TIME;
    if (nextExit && nextExit > maxCap) {
      setExitTimeError("Visitor exit time cannot be later than 11:30 PM.");
    } else if (nextExit && entryTime && nextExit <= entryTime) {
      setExitTimeError("Scheduled exit time must be strictly after scheduled entry time.");
    } else {
      setExitTimeError("");
    }
  };

  const handleEntryTimeChange = (nextEntry) => {
    setEntryTime(nextEntry);
    const maxCap = eligibility?.visiting_hours?.max_exit_time || MAX_EXIT_TIME;
    if (exitTime && exitTime > maxCap) {
      setExitTimeError("Visitor exit time cannot be later than 11:30 PM.");
    } else if (exitTime && nextEntry && exitTime <= nextEntry) {
      setExitTimeError("Scheduled exit time must be strictly after scheduled entry time.");
    } else {
      setExitTimeError("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    if (!eligibility?.eligible) {
      setError(eligibility?.reason || "You cannot submit a visitor request right now.");
      return;
    }

    const todayIst = getIndiaTodayYmd();
    if (!visitDate || visitDate < todayIst) {
      setError("Please select today or a future date in IST.");
      return;
    }

    if (exitDate !== visitDate) {
      setError("Entry date and exit date must be identical. Overnight visitor stays are not allowed.");
      return;
    }

    if (!entryTime || !exitTime) {
      setError("Please select scheduled entry and exit times.");
      return;
    }

    const hours = eligibility?.visiting_hours;
    const maxAllowedExit = hours?.max_exit_time || hours?.end || MAX_EXIT_TIME;
    const maxDisplay = hours?.max_exit_display || MAX_EXIT_LABEL;

    if (exitTime > maxAllowedExit) {
      const msg = `Visitor exit time cannot be later than ${maxDisplay}.`;
      setExitTimeError(msg);
      setError(msg);
      return;
    }

    if (exitTime <= entryTime) {
      const msg = "Scheduled exit time must be strictly after scheduled entry time.";
      setExitTimeError(msg);
      setError(msg);
      return;
    }

    if (hours?.start && hours.start > "00:00" && entryTime < hours.start) {
      setError(`Scheduled entry time cannot be earlier than ${hours.start_display} IST.`);
      return;
    }

    if (visitDate === todayIst) {
      const entryDateObj = new Date(`${visitDate}T${entryTime}:00+05:30`);
      if (!Number.isNaN(entryDateObj.getTime()) && entryDateObj.getTime() < Date.now()) {
        setError("Scheduled entry time cannot be in the past for today's visit.");
        return;
      }
    }

    if (purpose.trim().length < 3) {
      setError("Please enter a valid purpose of visit (at least 3 characters).");
      return;
    }

    const activeVisitors = visitors.slice(0, totalVisitors);
    for (let i = 0; i < activeVisitors.length; i += 1) {
      const m = activeVisitors[i];
      if (m.full_name.trim().length < 2) {
        setError(`Visitor ${i + 1}: Full name is required.`);
        return;
      }
      if (!/^\d{10}$/.test(m.phone.replace(/\D/g, "").slice(-10))) {
        setError(`Visitor ${i + 1}: Enter a valid 10-digit mobile number.`);
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m.email.trim())) {
        setError(`Visitor ${i + 1}: Enter a valid email address.`);
        return;
      }
      if (!m.photoFile) {
        setError(`Visitor ${i + 1}: Uploading a clear visitor photo (max 2 MB) is mandatory.`);
        return;
      }
    }

    if (totalVisitors === 2) {
      if (
        activeVisitors[0].email.trim().toLowerCase() ===
        activeVisitors[1].email.trim().toLowerCase()
      ) {
        setError(
          "Visitor 1 and Visitor 2 must have different email addresses so each receives their individual QR pass."
        );
        return;
      }
      if (
        activeVisitors[0].phone.replace(/\D/g, "") ===
        activeVisitors[1].phone.replace(/\D/g, "")
      ) {
        setError("Visitor 1 and Visitor 2 must have distinct phone numbers.");
        return;
      }
    }

    try {
      setSubmitting(true);
      setError("");

      const formData = new FormData();
      formData.append("total_visitors", String(totalVisitors));
      formData.append("visit_date", visitDate);
      formData.append("entry_date", visitDate);
      formData.append("exit_date", exitDate);
      formData.append("scheduled_entry_time", entryTime);
      formData.append("scheduled_exit_time", exitTime);
      formData.append("purpose", purpose.trim());
      formData.append(
        "visitors",
        JSON.stringify(
          activeVisitors.map((m) => ({
            full_name: m.full_name.trim(),
            relationship: m.relationship,
            phone: m.phone.trim(),
            email: m.email.trim().toLowerCase()
          }))
        )
      );

      activeVisitors.forEach((m, idx) => {
        formData.append(`visitor_photo_${idx}`, m.photoFile);
      });

      const res = await fetch(`${API_URL}/api/student/visitors`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData
      });

      if (res.status === 401) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || "Failed to submit visitor request.");
      }

      navigate(`/student/parent-visitor/view/${data.request.id}`, { replace: true });
    } catch (err) {
      setError(err.message || "Failed to submit visitor request.");
    } finally {
      setSubmitting(false);
    }
  };

  const studentCtx = eligibility?.student;
  const hours = eligibility?.visiting_hours;
  const todayIst = getIndiaTodayYmd();

  return (
    <div className="vp-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="vp-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        <header className="vp-topbar">
          <div className="vp-heading">
            <span className="vp-eyebrow">HOSTEL SERVICES</span>
            <h1>Apply Visitor Pass</h1>
            <p>Submit parent or visitor details for Rector approval and QR pass generation.</p>
          </div>
          <div className="vp-header-right">
            <button
              type="button"
              className="vp-secondary-btn"
              onClick={() => navigate("/student/parent-visitor")}
            >
              ← Back to My Requests
            </button>
            <StudentHeaderActions student={student} />
          </div>
        </header>

        {error && (
          <div className="vp-error-banner" role="alert">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              Dismiss
            </button>
          </div>
        )}

        {loadingEligibility ? (
          <section className="vp-section-card">
            <div className="vp-skeleton-row" />
            <div className="vp-skeleton-row" />
          </section>
        ) : (
          <>
            {eligibility && !eligibility.eligible && (
              <div className="vp-info-banner" role="status">
                <div>
                  <strong>New Request Blocked:</strong> {eligibility.reason}
                </div>
                {eligibility.active_request && (
                  <button
                    type="button"
                    className="vp-primary-btn"
                    onClick={() =>
                      navigate(`/student/parent-visitor/view/${eligibility.active_request.id}`)
                    }
                  >
                    View {eligibility.active_request.request_code} →
                  </button>
                )}
              </div>
            )}

            <form className="vp-form-wrap" onSubmit={handleSubmit}>
              {/* 1. READ-ONLY STUDENT DETAILS */}
              <section className="vp-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="vp-card-eyebrow">RESIDENT DETAILS (READ-ONLY)</span>
                    <h2>Student &amp; Hostel Information</h2>
                  </div>
                </div>
                <div className="vp-readonly-grid">
                  <div className="vp-readonly-item">
                    <span>Full Name</span>
                    <strong>{studentCtx?.name || student?.name || "—"}</strong>
                  </div>
                  <div className="vp-readonly-item">
                    <span>Student ID</span>
                    <strong>{studentCtx?.student_id || "—"}</strong>
                  </div>
                  <div className="vp-readonly-item">
                    <span>Hostel Name</span>
                    <strong>{studentCtx?.hostel_name || "Not Assigned"}</strong>
                  </div>
                  <div className="vp-readonly-item">
                    <span>Room &amp; Block</span>
                    <strong>
                      {studentCtx?.room_no || "Not Allocated"}
                      {studentCtx?.block && studentCtx.block !== "—"
                        ? ` (Block ${studentCtx.block})`
                        : ""}
                    </strong>
                  </div>
                  <div className="vp-readonly-item">
                    <span>Phone Number</span>
                    <strong>{studentCtx?.mobile || "—"}</strong>
                  </div>
                  <div className="vp-readonly-item">
                    <span>Email Address</span>
                    <strong>{studentCtx?.email || "—"}</strong>
                  </div>
                </div>
              </section>

              {/* 2. VISITOR DETAILS (1 OR 2 VISITORS) */}
              <section className="vp-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="vp-card-eyebrow">VISITOR DETAILS</span>
                    <h2>Number of Visitors &amp; Individual Profiles</h2>
                  </div>
                  <div className="vp-count-toggle" role="group" aria-label="Select total visitors">
                    <button
                      type="button"
                      className={`vp-count-pill ${totalVisitors === 1 ? "active" : ""}`}
                      onClick={() => setTotalVisitors(1)}
                      disabled={!eligibility?.eligible}
                    >
                      1 Visitor
                    </button>
                    <button
                      type="button"
                      className={`vp-count-pill ${totalVisitors === 2 ? "active" : ""}`}
                      onClick={() => setTotalVisitors(2)}
                      disabled={!eligibility?.eligible}
                    >
                      2 Visitors
                    </button>
                  </div>
                </div>

                <div className="vp-visitors-form-grid">
                  {Array.from({ length: totalVisitors }).map((_, idx) => {
                    const member = visitors[idx];
                    return (
                      <div key={idx} className="vp-visitor-subcard">
                        <h3>Visitor {idx + 1} Details</h3>

                        <div className="vp-form-grid">
                          <div className="vp-field">
                            <label htmlFor={`vp-name-${idx}`}>Full Name *</label>
                            <input
                              id={`vp-name-${idx}`}
                              type="text"
                              value={member.full_name}
                              onChange={(e) =>
                                updateMemberField(idx, "full_name", e.target.value)
                              }
                              placeholder="Enter visitor full name"
                              required
                              disabled={!eligibility?.eligible}
                            />
                          </div>

                          <div className="vp-field">
                            <label htmlFor={`vp-rel-${idx}`}>Relationship *</label>
                            <select
                              id={`vp-rel-${idx}`}
                              value={member.relationship}
                              onChange={(e) =>
                                updateMemberField(idx, "relationship", e.target.value)
                              }
                              disabled={!eligibility?.eligible}
                            >
                              {RELATIONSHIP_OPTIONS.map((rel) => (
                                <option key={rel} value={rel}>
                                  {rel}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="vp-field">
                            <label htmlFor={`vp-phone-${idx}`}>Phone Number *</label>
                            <input
                              id={`vp-phone-${idx}`}
                              type="tel"
                              value={member.phone}
                              onChange={(e) =>
                                updateMemberField(idx, "phone", e.target.value)
                              }
                              placeholder="10-digit mobile number"
                              required
                              disabled={!eligibility?.eligible}
                            />
                          </div>

                          <div className="vp-field">
                            <label htmlFor={`vp-email-${idx}`}>Email Address *</label>
                            <input
                              id={`vp-email-${idx}`}
                              type="email"
                              value={member.email}
                              onChange={(e) =>
                                updateMemberField(idx, "email", e.target.value)
                              }
                              placeholder="Visitor email for QR pass"
                              required
                              disabled={!eligibility?.eligible}
                            />
                          </div>

                          <div className="vp-field full">
                            <label htmlFor={`vp-photo-${idx}`}>
                              Visitor Photo * (JPG/PNG/WEBP, max 2 MB)
                            </label>
                            <div className="vp-photo-upload-box">
                              <div className="vp-photo-preview">
                                {member.photoPreview ? (
                                  <img
                                    src={member.photoPreview}
                                    alt={`Visitor ${idx + 1} preview`}
                                  />
                                ) : (
                                  <span>Photo</span>
                                )}
                              </div>
                              <div className="vp-photo-meta">
                                <input
                                  id={`vp-photo-${idx}`}
                                  type="file"
                                  accept="image/jpeg,image/jpg,image/png,image/webp"
                                  onChange={(e) =>
                                    handlePhotoChange(idx, e.target.files?.[0] || null)
                                  }
                                  disabled={!eligibility?.eligible}
                                />
                                <small>
                                  Clear front photo for gate security verification (max 2 MB).
                                </small>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* 3. SINGLE-DAY SCHEDULE & PURPOSE */}
              <section className="vp-section-card">
                <div className="vp-section-title">
                  <div>
                    <span className="vp-card-eyebrow">VISIT SCHEDULE (IST · SINGLE DAY)</span>
                    <h2>Date, Visiting Hours &amp; Purpose</h2>
                  </div>
                  <span className="vp-badge vp-badge-blue">
                    Maximum Exit Time: {hours?.max_exit_display || MAX_EXIT_LABEL} IST (Same Day Only)
                  </span>
                </div>

                <div className="vp-form-grid">
                  <div className="vp-field">
                    <label htmlFor="vp-visit-date">Entry Date (IST) *</label>
                    <input
                      id="vp-visit-date"
                      type="date"
                      min={todayIst}
                      value={visitDate}
                      onChange={(e) => handleEntryDateChange(e.target.value)}
                      required
                      disabled={!eligibility?.eligible}
                    />
                  </div>

                  <div className="vp-field">
                    <label htmlFor="vp-entry-time">Scheduled Entry Time (IST) *</label>
                    <input
                      id="vp-entry-time"
                      type="time"
                      value={entryTime}
                      min={hours?.start && hours.start > "00:00" ? hours.start : undefined}
                      max={hours?.max_exit_time || MAX_EXIT_TIME}
                      onChange={(e) => handleEntryTimeChange(e.target.value)}
                      required
                      disabled={!eligibility?.eligible}
                    />
                  </div>

                  <div className="vp-field">
                    <label htmlFor="vp-exit-date">Exit Date (Synced to Entry Date)</label>
                    <input
                      id="vp-exit-date"
                      type="date"
                      value={exitDate}
                      min={visitDate}
                      max={visitDate}
                      readOnly
                      aria-readonly="true"
                    />
                    <span className="vp-field-hint">
                      One calendar day only — automatically matched to Entry Date.
                    </span>
                  </div>

                  <div className="vp-field">
                    <label htmlFor="vp-exit-time">Scheduled Exit Time (IST) *</label>
                    <input
                      id="vp-exit-time"
                      type="time"
                      value={exitTime}
                      min={entryTime || undefined}
                      max={hours?.max_exit_time || MAX_EXIT_TIME}
                      onChange={(e) => handleExitTimeChange(e.target.value)}
                      required
                      disabled={!eligibility?.eligible}
                    />
                    <span className="vp-field-hint">
                      Visitors must leave the hostel by 11:30 PM on the same day.
                    </span>
                    {exitTimeError && (
                      <span className="vp-field-error" role="alert">
                        {exitTimeError}
                      </span>
                    )}
                  </div>

                  <div className="vp-field full">
                    <label htmlFor="vp-purpose">Purpose of Visit *</label>
                    <textarea
                      id="vp-purpose"
                      rows={3}
                      value={purpose}
                      onChange={(e) => setPurpose(e.target.value)}
                      placeholder="Explain reason for visit (e.g., Family meeting, delivering personal items)"
                      maxLength={300}
                      required
                      disabled={!eligibility?.eligible}
                    />
                  </div>
                </div>

                <div className="vp-form-actions" style={{ marginTop: "18px" }}>
                  <button
                    type="button"
                    className="vp-secondary-btn"
                    onClick={() => navigate("/student/parent-visitor")}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="vp-primary-btn"
                    disabled={submitting || !eligibility?.eligible}
                  >
                    {submitting ? "Submitting Request..." : "Submit Visitor Request"}
                  </button>
                </div>
              </section>
            </form>
          </>
        )}

        <footer className="vp-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default ApplyVisitor;
