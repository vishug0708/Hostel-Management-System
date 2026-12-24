import { API_ORIGIN } from "../../../services/environment.js"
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

const API_URL = API_ORIGIN;
const INDIA_TZ = "Asia/Kolkata";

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
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
        </svg>
      );
  }
}

function getIndiaDateYmd(value) {
  if (!value) return "";

  const trimmed = String(value).trim();
  const ymdOnly = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (ymdOnly) return ymdOnly[1];

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(parsed);

  const values = {};
  for (const part of parts) {
    if (part.type !== "literal") values[part.type] = part.value;
  }
  return `${values.year}-${values.month}-${values.day}`;
}

function formatGatePassDate(value) {
  const ymd = getIndiaDateYmd(value);
  if (!ymd) {
    return value ? String(value) : "—";
  }

  const istMidnight = new Date(`${ymd}T00:00:00+05:30`);
  if (Number.isNaN(istMidnight.getTime())) return ymd;

  return istMidnight.toLocaleDateString("en-GB", {
    timeZone: INDIA_TZ,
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
  const otpVerified = String(gatePass.otp_verified || "No").trim() === "Yes";

  const parentApproved = parentRaw === "approved";
  const parentRejected = parentRaw === "rejected";
  const rectorApproved = rectorRaw === "approved" || rectorRaw === "approve";
  const rectorRejected = rectorRaw.includes("reject");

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

  let overallKey = gatePass.gate_pass_status_key || "";

  if (!overallKey) {
    const legacyStatus = String(gatePass.status || "").trim().toLowerCase();
    const isCancelled =
      legacyStatus.includes("cancel") ||
      legacyStatus.includes("withdraw") ||
      parentRaw.includes("cancel") ||
      rectorRaw.includes("cancel");

    const hasExited =
      String(gatePass.security_exit || "").trim().toLowerCase() === "yes";
    const hasEntered =
      String(gatePass.security_entry || "").trim().toLowerCase() === "yes";

    const now = new Date();
    const nowMin = Math.floor(now.getTime() / 60000);
    const todayYmd = getIndiaDateYmd(now);
    const outYmd = getIndiaDateYmd(gatePass.out_date);
    const retYmd = getIndiaDateYmd(gatePass.return_date);
    const retTime = gatePass.return_time
      ? String(gatePass.return_time).trim().slice(0, 8)
      : "23:59:59";
    const retDeadline = retYmd ? new Date(`${retYmd}T${retTime}+05:30`) : null;
    const retMin =
      retDeadline && !Number.isNaN(retDeadline.getTime())
        ? Math.floor(retDeadline.getTime() / 60000)
        : null;

    const isPastExitWindow = Boolean(outYmd && !hasExited && todayYmd > outYmd);
    const isPastReturnDeadline = Boolean(retMin !== null && nowMin > retMin);

    if (isCancelled) {
      overallKey = "cancelled";
    } else if (parentRejected || rectorRejected) {
      overallKey = "rejected";
    } else if (!parentApproved || !rectorApproved || !otpVerified) {
      overallKey = "pending_approval";
    } else if (hasExited && hasEntered) {
      overallKey = "completed";
    } else if (hasExited) {
      overallKey = isPastReturnDeadline ? "overdue_entry_allowed" : "exited";
    } else if (isPastExitWindow || isPastReturnDeadline) {
      overallKey = "expired_exit_not_allowed";
    } else {
      overallKey = "valid";
    }
  }

  let overallBadge;
  switch (overallKey) {
    case "cancelled":
      overallBadge = { label: "Cancelled", tone: "expired" };
      break;
    case "rejected":
      overallBadge = { label: "Rejected", tone: "rejected" };
      break;
    case "pending_approval":
      overallBadge = { label: "Pending", tone: "pending" };
      break;
    case "completed":
    case "completed_late":
    case "exited":
    case "overdue_entry_allowed":
      overallBadge = { label: "Used", tone: "used" };
      break;
    case "expired_exit_not_allowed":
      overallBadge = { label: "Expired", tone: "expired" };
      break;
    case "valid":
    default:
      overallBadge = { label: "Valid", tone: "valid" };
      break;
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
          ) : error && sortedGatePasses.length === 0 ? (
            <div className="mygatepass-state-box">
              <div className="mygatepass-state-icon tone-error">
                <GatePassIcon name="ticket" />
              </div>
              <h3>Could Not Load Gate Passes</h3>
              <p>
                Please check your connection and try loading your requests again.
              </p>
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
            <div className="mygatepass-table-wrapper">
              <table className="mygatepass-table">
                <thead>
                  <tr>
                    <th>Exit Date</th>
                    <th>Exit Time</th>
                    <th>Return Date</th>
                    <th>Return Time</th>
                    <th>Parent Approval</th>
                    <th>Rector Approval</th>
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
                            <span>View Details</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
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
