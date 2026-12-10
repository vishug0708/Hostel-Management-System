import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentToken
} from "../../components/student/studentPortalUtils";
import "./MyGatePass.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function GatePassIcon({ name }) {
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
    case "eye":
      return (
        <svg {...props}>
          <path d="M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12Z" />
          <circle cx="12" cy="12" r="2.8" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      );
    case "ticket":
      return (
        <svg {...props}>
          <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9Z" />
          <path d="M13 7v10" />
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
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 13.8" />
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

function parseGatePassDateParts(value) {
  if (!value) return null;

  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnlyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dateOnlyMatch) {
      return {
        year: Number(dateOnlyMatch[1]),
        month: Number(dateOnlyMatch[2]),
        day: Number(dateOnlyMatch[3])
      };
    }
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;

  return {
    year: parsed.getFullYear(),
    month: parsed.getMonth() + 1,
    day: parsed.getDate()
  };
}

function toYmd(parts) {
  if (!parts) return "";
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(
    parts.day
  ).padStart(2, "0")}`;
}

function formatGatePassDate(value) {
  const parts = parseGatePassDateParts(value);
  if (!parts) {
    return value ? String(value) : "—";
  }

  const localDate = new Date(parts.year, parts.month - 1, parts.day);
  return localDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatGatePassTime(value) {
  if (!value) return "—";
  const parts = String(value).trim().split(":");
  if (parts.length < 2) return String(value);

  let hour = Number(parts[0]);
  const minute = String(parts[1]).slice(0, 2).padStart(2, "0");
  if (Number.isNaN(hour)) return String(value);

  const period = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;

  return `${String(hour).padStart(2, "0")}:${minute} ${period}`;
}

function resolveGatePassStatuses(gatePass) {
  const parentRaw = String(gatePass.parent_decision || "Pending")
    .trim()
    .toLowerCase();
  const rectorRaw = String(gatePass.rector || "Pending")
    .trim()
    .toLowerCase();
  const legacyStatus = String(gatePass.status || "")
    .trim()
    .toLowerCase();

  const parentApproved = parentRaw === "approved";
  const parentRejected = parentRaw === "rejected";
  const rectorApproved = rectorRaw === "approved" || rectorRaw === "approve";
  const rectorRejected = rectorRaw.includes("reject");

  const isCancelled =
    legacyStatus.includes("cancel") ||
    legacyStatus.includes("withdraw") ||
    parentRaw.includes("cancel") ||
    rectorRaw.includes("cancel");

  const parentBadge = parentApproved
    ? { label: "Approved", tone: "approved" }
    : parentRejected
      ? { label: "Rejected", tone: "rejected" }
      : { label: "Pending", tone: "pending" };

  const rectorBadge = rectorApproved
    ? { label: "Approved", tone: "approved" }
    : rectorRejected
      ? { label: "Rejected", tone: "rejected" }
      : { label: "Pending", tone: "pending" };

  const hasExited =
    String(gatePass.security_exit || "").trim().toLowerCase() === "yes";
  const hasEntered =
    String(gatePass.security_entry || "").trim().toLowerCase() === "yes";

  const now = new Date();
  const todayYmd = toYmd({
    year: now.getFullYear(),
    month: now.getMonth() + 1,
    day: now.getDate()
  });

  const outDateParts = parseGatePassDateParts(gatePass.out_date);
  const outYmd = toYmd(outDateParts);

  const returnDateParts = parseGatePassDateParts(gatePass.return_date);
  const returnDeadline = returnDateParts
    ? new Date(
        returnDateParts.year,
        returnDateParts.month - 1,
        returnDateParts.day,
        23,
        59,
        59,
        999
      )
    : null;

  const isPastExitWindow = Boolean(outYmd && !hasExited && todayYmd > outYmd);
  const isPastReturnDeadline = Boolean(
    returnDeadline && now > returnDeadline && !hasEntered
  );

  let overallBadge;

  if (isCancelled) {
    overallBadge = { label: "Cancelled", tone: "cancelled" };
  } else if (parentRejected || rectorRejected) {
    overallBadge = { label: "Rejected", tone: "rejected" };
  } else if (!parentApproved || !rectorApproved) {
    overallBadge = { label: "Pending", tone: "pending" };
  } else if (hasExited && hasEntered) {
    overallBadge = { label: "Used", tone: "used" };
  } else if (hasExited) {
    overallBadge = isPastReturnDeadline
      ? { label: "Expired", tone: "expired" }
      : { label: "Used", tone: "used" };
  } else if (isPastReturnDeadline || isPastExitWindow) {
    overallBadge = { label: "Expired", tone: "expired" };
  } else {
    overallBadge = { label: "Approved", tone: "approved" };
  }

  return {
    parent: parentBadge,
    rector: rectorBadge,
    overall: overallBadge
  };
}

const MyGatePass = () => {
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [student, setStudent] = useState(() => getStoredStudent());
  const [gatePasses, setGatePasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchGatePasses = useCallback(async () => {
    const savedStudent = getStoredStudent();
    const token = getStudentToken();

    if (!savedStudent?.id) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      let activeStudent = savedStudent;

      if (token) {
        try {
          const profileRes = await fetch(
            `${API_URL}/api/student/profile/${savedStudent.id}`,
            {
              headers: {
                Authorization: `Bearer ${token}`
              }
            }
          );

          if (profileRes.status === 401 || profileRes.status === 403) {
            clearStudentSession();
            navigate("/student/login", { replace: true });
            return;
          }

          if (profileRes.ok) {
            const profileData = await profileRes.json();
            if (profileData?.success && profileData?.student) {
              activeStudent = { ...savedStudent, ...profileData.student };
              localStorage.setItem("student", JSON.stringify(activeStudent));
              window.dispatchEvent(new Event("student-profile-updated"));
            }
          }
        } catch (profileErr) {
          console.warn("Student profile refresh skipped:", profileErr);
        }
      }

      setStudent(activeStudent);

      const response = await fetch(
        `${API_URL}/api/student/gatepass/my/${activeStudent.id}`,
        {
          method: "GET",
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        }
      );

      if (response.status === 401 || response.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error(`Unexpected server response (HTTP ${response.status}).`);
      }

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to fetch gate passes.");
      }

      const list = Array.isArray(data.gatePasses) ? data.gatePasses : [];
      setGatePasses(list);
    } catch (err) {
      console.error("Gate Pass Fetch Error:", err);
      setError(err.message || "Failed to load gate passes.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchGatePasses();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchGatePasses]);

  const sortedGatePasses = useMemo(() => {
    return [...gatePasses].sort((a, b) => {
      const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return Number(b.id || 0) - Number(a.id || 0);
    });
  }, [gatePasses]);

  const handleViewGatePass = (gatePass) => {
    navigate(`/student/gatepass/view/${gatePass.id}`, {
      state: {
        gatePass,
        student
      }
    });
  };

  return (
    <div className="mygatepass-page">
      <StudentSidebar
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="mygatepass-main">
        <StudentMobileHeader
          mobileOpen={menuOpen}
          onMenuClick={() => setMenuOpen((prev) => !prev)}
          student={student}
        />

        {/* PAGE HEADER */}
        <header className="mygatepass-header">
          <div className="mygatepass-header-left">
            <span className="mygatepass-eyebrow">STUDENT PORTAL</span>
            <h1>My Gatepasses</h1>
            <p>View and manage your hostel gate pass requests.</p>
          </div>

          <StudentHeaderActions student={student} />
        </header>

        {/* ERROR BANNER */}
        {error && (
          <div className="mygatepass-error-banner" role="alert">
            <div className="mygatepass-error-text">
              <strong>Unable to load gate passes</strong>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="mygatepass-retry-btn"
              onClick={fetchGatePasses}
            >
              Retry
            </button>
          </div>
        )}

        {/* GATE PASS RECORDS CARD */}
        <section className="mygatepass-card">
          <div className="mygatepass-card-head">
            <div className="mygatepass-card-heading">
              <span className="mygatepass-card-eyebrow">
                GATE PASS MANAGEMENT
              </span>
              <h2>My Gatepasses</h2>
              <p>View your gate pass requests and approval status.</p>
            </div>

            <button
              type="button"
              className="mygatepass-apply-btn"
              onClick={() => navigate("/student/gatepass/apply")}
            >
              <GatePassIcon name="plus" />
              <span>Apply Gate Pass</span>
            </button>
          </div>

          {loading ? (
            <div
              className="mygatepass-skeleton-wrap"
              aria-label="Loading gate pass requests"
            >
              <div className="mygatepass-skeleton-desktop">
                <div className="mygatepass-skeleton-thead" />
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="mygatepass-skeleton-row">
                    <span className="sk-md" />
                    <span className="sk-sm" />
                    <span className="sk-md" />
                    <span className="sk-sm" />
                    <span className="sk-pill" />
                    <span className="sk-pill" />
                    <span className="sk-pill" />
                    <span className="sk-btn" />
                  </div>
                ))}
              </div>

              <div className="mygatepass-skeleton-mobile">
                {[1, 2, 3].map((card) => (
                  <div key={card} className="mygatepass-skeleton-card" />
                ))}
              </div>
            </div>
          ) : error && sortedGatePasses.length === 0 ? (
            <div className="mygatepass-state-box">
              <div className="mygatepass-state-icon tone-error">
                <GatePassIcon name="ticket" />
              </div>
              <h3>Could Not Load Gate Passes</h3>
              <p>Please check your connection and try loading your requests again.</p>
              <button
                type="button"
                className="mygatepass-primary-action"
                onClick={fetchGatePasses}
              >
                Retry
              </button>
            </div>
          ) : sortedGatePasses.length === 0 ? (
            <div className="mygatepass-state-box">
              <div className="mygatepass-state-icon">
                <GatePassIcon name="ticket" />
              </div>
              <h3>No gate pass requests found</h3>
              <p>
                You have not submitted any gate pass requests yet. Apply for a
                new gate pass when planning to leave the hostel.
              </p>
              <button
                type="button"
                className="mygatepass-primary-action"
                onClick={() => navigate("/student/gatepass/apply")}
              >
                <GatePassIcon name="plus" />
                <span>Apply Gate Pass</span>
              </button>
            </div>
          ) : (
            <>
              {/* DESKTOP & TABLET TABLE */}
              <div className="mygatepass-table-wrap">
                <table className="mygatepass-table">
                  <thead>
                    <tr>
                      <th>Exit Date</th>
                      <th>Exit Time</th>
                      <th>Return Date</th>
                      <th>Return Time</th>
                      <th>Parent</th>
                      <th>Rector</th>
                      <th>Status</th>
                      <th>Action</th>
                    </tr>
                  </thead>

                  <tbody>
                    {sortedGatePasses.map((gatePass) => {
                      const statuses = resolveGatePassStatuses(gatePass);

                      return (
                        <tr key={gatePass.id}>
                          <td className="mygatepass-date-cell">
                            {formatGatePassDate(gatePass.out_date)}
                          </td>
                          <td>{formatGatePassTime(gatePass.out_time)}</td>
                          <td className="mygatepass-date-cell">
                            {formatGatePassDate(gatePass.return_date)}
                          </td>
                          <td>{formatGatePassTime(gatePass.return_time)}</td>
                          <td>
                            <span
                              className={`mygatepass-badge tone-${statuses.parent.tone}`}
                            >
                              {statuses.parent.label}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`mygatepass-badge tone-${statuses.rector.tone}`}
                            >
                              {statuses.rector.label}
                            </span>
                          </td>
                          <td>
                            <span
                              className={`mygatepass-badge tone-${statuses.overall.tone}`}
                            >
                              {statuses.overall.label}
                            </span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className="mygatepass-view-btn"
                              onClick={() => handleViewGatePass(gatePass)}
                            >
                              <GatePassIcon name="eye" />
                              <span>View</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* MOBILE CARDS */}
              <div className="mygatepass-mobile-list">
                {sortedGatePasses.map((gatePass) => {
                  const statuses = resolveGatePassStatuses(gatePass);

                  return (
                    <article key={gatePass.id} className="mygatepass-mobile-card">
                      <div className="mygatepass-mobile-schedule">
                        <div className="mygatepass-mobile-slot">
                          <span className="mygatepass-slot-label">
                            <GatePassIcon name="calendar" />
                            <span>Exit</span>
                          </span>
                          <strong>
                            {formatGatePassDate(gatePass.out_date)} ·{" "}
                            {formatGatePassTime(gatePass.out_time)}
                          </strong>
                        </div>

                        <div className="mygatepass-mobile-slot">
                          <span className="mygatepass-slot-label">
                            <GatePassIcon name="clock" />
                            <span>Return</span>
                          </span>
                          <strong>
                            {formatGatePassDate(gatePass.return_date)} ·{" "}
                            {formatGatePassTime(gatePass.return_time)}
                          </strong>
                        </div>
                      </div>

                      <div className="mygatepass-mobile-statuses">
                        <div className="mygatepass-mobile-status-item">
                          <span>Parent</span>
                          <span
                            className={`mygatepass-badge tone-${statuses.parent.tone}`}
                          >
                            {statuses.parent.label}
                          </span>
                        </div>

                        <div className="mygatepass-mobile-status-item">
                          <span>Rector</span>
                          <span
                            className={`mygatepass-badge tone-${statuses.rector.tone}`}
                          >
                            {statuses.rector.label}
                          </span>
                        </div>

                        <div className="mygatepass-mobile-status-item">
                          <span>Status</span>
                          <span
                            className={`mygatepass-badge tone-${statuses.overall.tone}`}
                          >
                            {statuses.overall.label}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        className="mygatepass-mobile-view-btn"
                        onClick={() => handleViewGatePass(gatePass)}
                      >
                        <GatePassIcon name="eye" />
                        <span>View Details</span>
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>

        <footer className="mygatepass-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default MyGatePass;
