import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { QRCodeSVG } from "qrcode.react";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
  clearStudentSession,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "./ViewGatePass.css";

const API_URL = API_ORIGIN;
const INDIA_TZ = "Asia/Kolkata";
const POLL_INTERVAL_MS = 8000;

function ViewIcon({ name }) {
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
    case "arrow-left":
      return (
        <svg {...props}>
          <path d="m12 19-7-7 7-7" />
          <path d="M19 12H5" />
        </svg>
      );
    case "ticket":
      return (
        <svg {...props}>
          <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9Z" />
          <path d="M13 7v10" />
        </svg>
      );
    case "user":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "map-pin":
      return (
        <svg {...props}>
          <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
          <circle cx="12" cy="10" r="3" />
        </svg>
      );
    case "shield-check":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "qr":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path d="M14 14h3v3h-3z" />
          <path d="M18 18h3v3h-3z" />
          <path d="M14 21h2" />
          <path d="M21 14v2" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15.5 13.8" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      );
    case "log-out":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
      );
    case "log-in":
      return (
        <svg {...props}>
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
          <polyline points="10 17 15 12 10 7" />
          <line x1="15" y1="12" x2="3" y2="12" />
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

function getIndiaDateYmd(dateValue) {
  if (!dateValue) return "";
  const trimmed = String(dateValue).trim();
  const ymdMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})$/);
  if (ymdMatch) return ymdMatch[1];

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(parsed);

  const map = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }
  return `${map.year}-${map.month}-${map.day}`;
}

function formatScheduledDateIndia(dateValue) {
  const ymd = getIndiaDateYmd(dateValue);
  if (!ymd) return dateValue ? String(dateValue) : "—";

  const parsed = new Date(`${ymd}T00:00:00+05:30`);
  if (Number.isNaN(parsed.getTime())) return ymd;

  return parsed.toLocaleDateString("en-GB", {
    timeZone: INDIA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatScheduledTimeIndia(timeValue) {
  if (!timeValue) return "—";
  const parts = String(timeValue).trim().split(":");
  if (parts.length < 2) return String(timeValue);

  let hour = Number(parts[0]);
  const minute = String(parts[1]).slice(0, 2).padStart(2, "0");
  if (Number.isNaN(hour)) return String(timeValue);

  const period = hour >= 12 ? "PM" : "AM";
  hour = hour % 12 || 12;
  return `${String(hour).padStart(2, "0")}:${minute} ${period}`;
}

function formatActualDateIndia(isoValue, emptyLabel = "Pending") {
  if (!isoValue) return emptyLabel;
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return emptyLabel;

  return parsed.toLocaleDateString("en-GB", {
    timeZone: INDIA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric"
  });
}

function formatActualTimeIndia(isoValue, emptyLabel = "Pending") {
  if (!isoValue) return emptyLabel;
  const parsed = new Date(isoValue);
  if (Number.isNaN(parsed.getTime())) return emptyLabel;

  return parsed
    .toLocaleTimeString("en-IN", {
      timeZone: INDIA_TZ,
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    })
    .toUpperCase();
}

function formatValidUntilFullIndia(gatePass) {
  if (gatePass?.valid_until) {
    const parsed = new Date(gatePass.valid_until);
    if (!Number.isNaN(parsed.getTime())) {
      const dateStr = parsed.toLocaleDateString("en-GB", {
        timeZone: INDIA_TZ,
        day: "2-digit",
        month: "long",
        year: "numeric"
      });
      const timeStr = parsed
        .toLocaleTimeString("en-IN", {
          timeZone: INDIA_TZ,
          hour: "2-digit",
          minute: "2-digit",
          hour12: true
        })
        .toUpperCase();
      return `${dateStr}, ${timeStr}`;
    }
  }

  const retDateYmd = getIndiaDateYmd(gatePass?.return_date);
  if (!retDateYmd) return "—";
  const parsed = new Date(`${retDateYmd}T00:00:00+05:30`);
  const dateStr = Number.isNaN(parsed.getTime())
    ? retDateYmd
    : parsed.toLocaleDateString("en-GB", {
        timeZone: INDIA_TZ,
        day: "2-digit",
        month: "long",
        year: "numeric"
      });
  const timeStr = gatePass?.return_time
    ? formatScheduledTimeIndia(gatePass.return_time)
    : "11:59 PM";
  return `${dateStr}, ${timeStr}`;
}

function formatDurationMinutes(minutes) {
  const safe = Math.max(0, Math.floor(Number(minutes || 0)));
  if (safe <= 0) return "";
  const days = Math.floor(safe / 1440);
  const hours = Math.floor((safe % 1440) / 60);
  const mins = safe % 60;
  const parts = [];
  if (days > 0) parts.push(`${days} ${days === 1 ? "Day" : "Days"}`);
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "Hour" : "Hours"}`);
  if (mins > 0) parts.push(`${mins} ${mins === 1 ? "Minute" : "Minutes"}`);
  return parts.join(" ");
}

function deriveGatePassViewModel(gatePass) {
  if (!gatePass) return null;

  const parentRaw = String(gatePass.parent_decision || "Pending")
    .trim()
    .toLowerCase();
  const rectorRaw = String(gatePass.rector || "Pending")
    .trim()
    .toLowerCase();
  const otpVerified = String(gatePass.otp_verified || "No").trim() === "Yes";

  const parentApproved = parentRaw === "approved";
  const parentRejected = parentRaw === "rejected";
  const rectorApproved = rectorRaw === "approved";
  const rectorRejected = rectorRaw === "rejected";
  const isApprovedByAll = parentApproved && otpVerified && rectorApproved;

  const hasExited =
    String(gatePass.security_exit || "").trim().toLowerCase() === "yes";
  const hasEntered =
    String(gatePass.security_entry || "").trim().toLowerCase() === "yes";

  const actualExitIso =
    gatePass.exit_datetime || gatePass.security_exit_time || null;
  const actualEntryIso =
    gatePass.entry_datetime || gatePass.security_entry_time || null;

  const validUntilDate = gatePass.valid_until
    ? new Date(gatePass.valid_until)
    : (() => {
        const ymd = getIndiaDateYmd(gatePass.return_date);
        if (!ymd) return null;
        const t = gatePass.return_time
          ? String(gatePass.return_time).slice(0, 8)
          : "23:59:59";
        const d = new Date(`${ymd}T${t}+05:30`);
        return Number.isNaN(d.getTime()) ? null : d;
      })();

  const now = new Date();
  const nowMin = Math.floor(now.getTime() / 60000);
  const validUntilMin = validUntilDate
    ? Math.floor(validUntilDate.getTime() / 60000)
    : null;
  const actualEntryDate = actualEntryIso ? new Date(actualEntryIso) : null;
  const actualEntryMin =
    actualEntryDate && !Number.isNaN(actualEntryDate.getTime())
      ? Math.floor(actualEntryDate.getTime() / 60000)
      : null;

  let isLateReturn = Boolean(gatePass.is_late_return);
  let lateMinutes = Number(gatePass.late_duration_minutes || 0);
  if (
    hasEntered &&
    actualEntryMin !== null &&
    validUntilMin !== null &&
    actualEntryMin > validUntilMin
  ) {
    isLateReturn = true;
    lateMinutes = Math.max(lateMinutes, actualEntryMin - validUntilMin);
  }
  const lateDurationText =
    gatePass.late_duration_text || formatDurationMinutes(lateMinutes);

  const todayYmd = getIndiaDateYmd(now);
  const outDateYmd = getIndiaDateYmd(gatePass.out_date);
  const isPastExitWindow = Boolean(
    outDateYmd && !hasExited && todayYmd > outDateYmd
  );
  const isPastDeadline = Boolean(
    validUntilMin !== null && nowMin > validUntilMin
  );

  const overdueMinutes =
    hasExited && !hasEntered && validUntilMin !== null && isPastDeadline
      ? Math.max(0, nowMin - validUntilMin)
      : 0;
  const overdueDurationText =
    gatePass.overdue_duration_text || formatDurationMinutes(overdueMinutes);

  let statusLabel = gatePass.gate_pass_status || "";
  let statusKey = gatePass.gate_pass_status_key || "";

  if (!statusLabel || !statusKey) {
    if (parentRejected || rectorRejected) {
      statusLabel = "Rejected";
      statusKey = "rejected";
    } else if (!isApprovedByAll) {
      statusLabel = "Pending Approval";
      statusKey = "pending_approval";
    } else if (hasExited && hasEntered) {
      statusLabel = isLateReturn ? "Completed — Late Return" : "Completed";
      statusKey = isLateReturn ? "completed_late" : "completed";
    } else if (hasExited && !hasEntered) {
      statusLabel = isPastDeadline ? "Overdue — Entry Allowed" : "Exited";
      statusKey = isPastDeadline ? "overdue_entry_allowed" : "exited";
    } else if (isPastDeadline || isPastExitWindow) {
      statusLabel = "Expired — Exit Not Allowed";
      statusKey = "expired_exit_not_allowed";
    } else {
      statusLabel = "Valid Gate Pass";
      statusKey = "valid";
    }
  }

  const exitStatus = gatePass.exit_status || (hasExited ? "Exited" : "Pending");
  const entryStatus =
    gatePass.entry_status ||
    (hasEntered ? (isLateReturn ? "Late Return" : "Entered") : "Pending");

  return {
    parentApproved,
    parentRejected,
    rectorApproved,
    rectorRejected,
    isApprovedByAll,
    hasExited,
    hasEntered,
    actualExitIso,
    actualEntryIso,
    isLateReturn,
    lateMinutes,
    lateDurationText,
    overdueMinutes,
    overdueDurationText,
    statusLabel,
    statusKey,
    exitStatus,
    entryStatus,
    validUntilDisplay: formatValidUntilFullIndia(gatePass)
  };
}

function getStatusBadgeTone(statusKey) {
  switch (statusKey) {
    case "valid":
    case "completed":
      return "success";
    case "exited":
      return "info";
    case "overdue_entry_allowed":
    case "completed_late":
    case "pending_approval":
      return "warning";
    case "rejected":
    case "expired_exit_not_allowed":
      return "danger";
    case "cancelled":
    default:
      return "neutral";
  }
}

const FINAL_STATUS_KEYS = new Set([
  "completed",
  "completed_late",
  "rejected",
  "cancelled"
]);

const ViewGatePass = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { gatePassId } = useParams();

  const [menuOpen, setMenuOpen] = useState(false);
  const [student, setStudent] = useState(
    () => location.state?.student || getStoredStudent()
  );
  const [gatePass, setGatePass] = useState(
    () => location.state?.gatePass || null
  );
  const [loading, setLoading] = useState(!location.state?.gatePass);
  const [error, setError] = useState("");
  const [bannerPhotoError, setBannerPhotoError] = useState(false);

  const inFlightRef = useRef(false);
  const hasLoadedPassRef = useRef(Boolean(location.state?.gatePass));

  const fetchGatePass = useCallback(
    async ({ silent = false } = {}) => {
      const savedStudent = getStoredStudent();
      const token = getStudentToken();

      if (!savedStudent?.id) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      if (inFlightRef.current) return;
      inFlightRef.current = true;

      try {
        if (!silent) {
          setLoading(!hasLoadedPassRef.current);
          setError("");
        }

        const headers = token ? { Authorization: `Bearer ${token}` } : {};

        const gpResponse = await fetch(
          `${API_URL}/api/student/gatepass/${savedStudent.id}/${gatePassId}`,
          { headers }
        );

        if (gpResponse.status === 401 || gpResponse.status === 403) {
          clearStudentSession();
          navigate("/student/login", { replace: true });
          return;
        }

        const contentType = gpResponse.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
          throw new Error(
            `Unexpected server response (HTTP ${gpResponse.status}).`
          );
        }

        const gpData = await gpResponse.json();
        if (!gpResponse.ok || !gpData.success) {
          throw new Error(gpData.message || "Failed to load gate pass.");
        }

        const fetchedPass = gpData.data || gpData.gatePass || null;
        if (fetchedPass) {
          hasLoadedPassRef.current = true;
          setGatePass(fetchedPass);
          setError("");
        }

        if (!silent && token) {
          try {
            const profRes = await fetch(
              `${API_URL}/api/student/profile/${savedStudent.id}`,
              { headers }
            );
            if (profRes.ok) {
              const profData = await profRes.json();
              if (profData?.success && profData?.student) {
                const merged = { ...savedStudent, ...profData.student };
                setStudent(merged);
                localStorage.setItem("student", JSON.stringify(merged));
                window.dispatchEvent(new Event("student-profile-updated"));
              }
            }
          } catch {
            // Non-blocking profile sync
          }
        }
      } catch (err) {
        console.error("View Gate Pass Error:", err);
        if (!silent) {
          setError(err.message || "Unable to load gate pass.");
        }
      } finally {
        inFlightRef.current = false;
        setLoading(false);
      }
    },
    [gatePassId, navigate]
  );

  const vm = useMemo(() => deriveGatePassViewModel(gatePass), [gatePass]);
  const isFinalState = vm ? FINAL_STATUS_KEYS.has(vm.statusKey) : false;

  useEffect(() => {
    const initialTimer = setTimeout(() => {
      fetchGatePass({ silent: Boolean(location.state?.gatePass) });
    }, 0);

    let pollId = null;
    const startPolling = () => {
      if (pollId || isFinalState) return;
      pollId = setInterval(() => {
        if (document.visibilityState === "visible") {
          fetchGatePass({ silent: true });
        }
      }, POLL_INTERVAL_MS);
    };

    const stopPolling = () => {
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchGatePass({ silent: true });
        startPolling();
      } else {
        stopPolling();
      }
    };

    const onFocus = () => {
      if (document.visibilityState === "visible") {
        fetchGatePass({ silent: true });
      }
    };

    if (document.visibilityState === "visible" && !isFinalState) {
      startPolling();
    }

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onFocus);

    return () => {
      clearTimeout(initialTimer);
      stopPolling();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onFocus);
    };
  }, [fetchGatePass, isFinalState, location.state]);

  const rawPhoto = student?.photo || gatePass?.photo;
  const photoUrl = !bannerPhotoError ? resolveStudentPhotoUrl(rawPhoto) : "";
  const studentDisplayName =
    gatePass?.student_name || student?.name || "Student";
  const hostelDisplayName =
    gatePass?.hostel || student?.hostel || "Hostel Residence";
  const gatePassNumber = gatePass
    ? gatePass.gate_pass_no ||
      `GP-${String(gatePass.id || gatePassId).padStart(5, "0")}`
    : `GP-${String(gatePassId || "").padStart(5, "0")}`;

  const roomNo = gatePass?.room_no || student?.room_no;
  const block = gatePass?.block || student?.block;
  const roomDisplay = roomNo
    ? block
      ? `${block} - ${roomNo}`
      : String(roomNo)
    : "Not Assigned";

  const qrValue =
    vm?.isApprovedByAll && gatePass?.qr_code ? String(gatePass.qr_code) : "";
  const showActiveQr =
    Boolean(qrValue) &&
    vm &&
    ["valid", "exited", "overdue_entry_allowed"].includes(vm.statusKey);

  const statusTone = vm ? getStatusBadgeTone(vm.statusKey) : "neutral";

  return (
    <div className="viewgatepass-page">
      <StudentSidebar
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="viewgatepass-main">
        <StudentMobileHeader
          mobileOpen={menuOpen}
          onMenuClick={() => setMenuOpen((prev) => !prev)}
          student={student}
        />

        {/* PAGE HEADER */}
        <header className="viewgatepass-topbar">
          <div className="viewgatepass-heading">
            <span className="viewgatepass-eyebrow">STUDENT PORTAL</span>
            <h1>Gate Pass Details</h1>
            <p>View verified pass approvals, QR token and live security tracking.</p>
          </div>

          <div className="viewgatepass-header-controls">
            <button
              type="button"
              className="viewgatepass-back-btn"
              onClick={() => navigate("/student/gatepass")}
            >
              <ViewIcon name="arrow-left" />
              <span>My Gate Passes</span>
            </button>

            <StudentHeaderActions student={student} />
          </div>
        </header>

        {/* ERROR BANNER */}
        {error && (
          <div className="viewgatepass-error-banner" role="alert">
            <div className="viewgatepass-error-text">
              <strong>Unable to load gate pass details</strong>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="viewgatepass-retry-btn"
              onClick={() => fetchGatePass({ silent: false })}
            >
              Retry
            </button>
          </div>
        )}

        {loading && !gatePass ? (
          <div
            className="viewgatepass-skeleton-wrap"
            aria-label="Loading gate pass details"
          >
            <div className="viewgatepass-skeleton-banner" />
            <div className="viewgatepass-content-grid">
              <div className="viewgatepass-skeleton-col">
                <div className="viewgatepass-skeleton-card" />
                <div className="viewgatepass-skeleton-card" />
              </div>
              <div className="viewgatepass-skeleton-col">
                <div className="viewgatepass-skeleton-card tall" />
              </div>
            </div>
          </div>
        ) : !gatePass ? (
          <section className="viewgatepass-not-found">
            <div className="viewgatepass-not-found-icon">
              <ViewIcon name="ticket" />
            </div>
            <h2>Gate Pass Not Found</h2>
            <p>
              {error ||
                "This gate pass record could not be loaded. Return to My Gate Passes and try again."}
            </p>
            <button
              type="button"
              className="viewgatepass-primary-btn"
              onClick={() => navigate("/student/gatepass")}
            >
              Back to My Gate Passes
            </button>
          </section>
        ) : (
          <>
            {/* NAVY-TO-TEAL GATE PASS HEADER BANNER */}
            <section className="viewgatepass-hero">
              <div className="viewgatepass-hero-left">
                <div className="viewgatepass-hero-photo">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={studentDisplayName}
                      onError={() => setBannerPhotoError(true)}
                    />
                  ) : (
                    <span>{getStudentInitials(studentDisplayName)}</span>
                  )}
                </div>

                <div className="viewgatepass-hero-meta">
                  <span className="viewgatepass-hero-system">
                    Hostel Management System
                  </span>
                  <h2>{hostelDisplayName}</h2>
                  <div className="viewgatepass-hero-pills">
                    <span className="viewgatepass-gp-no">
                      <ViewIcon name="ticket" />
                      <span>{gatePassNumber}</span>
                    </span>
                    <span
                      className={`viewgatepass-status-pill tone-${statusTone}`}
                    >
                      {vm.statusLabel}
                    </span>
                  </div>
                </div>
              </div>

              <div className="viewgatepass-hero-right">
                <span className="viewgatepass-hero-valid-label">
                  VALID UNTIL (IST)
                </span>
                <strong>{vm.validUntilDisplay}</strong>
                {vm.isLateReturn && vm.lateDurationText && (
                  <small className="viewgatepass-hero-late">
                    Late Return: {vm.lateDurationText}
                  </small>
                )}
                {!vm.hasEntered && vm.overdueDurationText && (
                  <small className="viewgatepass-hero-late">
                    Overdue by {vm.overdueDurationText}
                  </small>
                )}
              </div>
            </section>

            {/* COMPACT TWO-COLUMN LAYOUT */}
            <div className="viewgatepass-content-grid">
              {/* LEFT COLUMN: STUDENT, OUTING, APPROVAL */}
              <div className="viewgatepass-col">
                {/* STUDENT INFORMATION */}
                <section className="viewgatepass-panel">
                  <div className="viewgatepass-panel-head">
                    <span className="viewgatepass-panel-icon tone-teal">
                      <ViewIcon name="user" />
                    </span>
                    <div>
                      <span className="viewgatepass-panel-eyebrow">
                        PASS HOLDER
                      </span>
                      <h3>Student Information</h3>
                    </div>
                  </div>

                  <div className="viewgatepass-fields-grid">
                    <div className="viewgatepass-field">
                      <span>Full Name</span>
                      <strong>{studentDisplayName}</strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Student ID</span>
                      <strong>
                        {gatePass.student_id
                          ? `STU-${gatePass.student_id}`
                          : "—"}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Mobile Number</span>
                      <strong>
                        {gatePass.student_mobile || student?.mobile || "—"}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Parent Email</span>
                      <strong>
                        {gatePass.parent_email || student?.parent_email || "—"}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>College</span>
                      <strong>
                        {gatePass.college || student?.college || "—"}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Room Number</span>
                      <strong>{roomDisplay}</strong>
                    </div>
                  </div>
                </section>

                {/* OUTING DETAILS (SCHEDULED ONLY) */}
                <section className="viewgatepass-panel">
                  <div className="viewgatepass-panel-head">
                    <span className="viewgatepass-panel-icon tone-blue">
                      <ViewIcon name="map-pin" />
                    </span>
                    <div>
                      <span className="viewgatepass-panel-eyebrow">
                        SCHEDULED TRAVEL
                      </span>
                      <h3>Outing Details</h3>
                    </div>
                  </div>

                  <div className="viewgatepass-fields-grid">
                    <div className="viewgatepass-field">
                      <span>Destination</span>
                      <strong>{gatePass.destination || "—"}</strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Purpose</span>
                      <strong>{gatePass.purpose || "—"}</strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Scheduled Exit Date</span>
                      <strong>
                        {formatScheduledDateIndia(gatePass.out_date)}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Scheduled Exit Time</span>
                      <strong>
                        {formatScheduledTimeIndia(gatePass.out_time)}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Scheduled Return Date</span>
                      <strong>
                        {formatScheduledDateIndia(gatePass.return_date)}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Scheduled Return Time</span>
                      <strong>
                        {formatScheduledTimeIndia(gatePass.return_time)}
                      </strong>
                    </div>
                  </div>
                </section>

                {/* APPROVAL DETAILS */}
                <section className="viewgatepass-panel">
                  <div className="viewgatepass-panel-head">
                    <span className="viewgatepass-panel-icon tone-emerald">
                      <ViewIcon name="shield-check" />
                    </span>
                    <div>
                      <span className="viewgatepass-panel-eyebrow">
                        AUTHORIZATION
                      </span>
                      <h3>Approval Details</h3>
                    </div>
                  </div>

                  <div className="viewgatepass-approval-badges">
                    <div className="viewgatepass-approval-box">
                      <span>Parent Verification</span>
                      <strong
                        className={`viewgatepass-inline-badge tone-${
                          vm.parentApproved
                            ? "success"
                            : vm.parentRejected
                              ? "danger"
                              : "warning"
                        }`}
                      >
                        {vm.parentApproved
                          ? "Approved"
                          : vm.parentRejected
                            ? "Rejected"
                            : "Pending"}
                      </strong>
                    </div>

                    <div className="viewgatepass-approval-box">
                      <span>Rector Approval</span>
                      <strong
                        className={`viewgatepass-inline-badge tone-${
                          vm.rectorApproved
                            ? "success"
                            : vm.rectorRejected
                              ? "danger"
                              : "warning"
                        }`}
                      >
                        {vm.rectorApproved
                          ? "Approved"
                          : vm.rectorRejected
                            ? "Rejected"
                            : "Pending"}
                      </strong>
                    </div>
                  </div>

                  <div className="viewgatepass-fields-grid viewgatepass-fields-three">
                    <div className="viewgatepass-field">
                      <span>Approved By</span>
                      <strong>
                        {gatePass.rector_name ||
                          (vm.rectorApproved
                            ? "Hostel Rector"
                            : vm.rectorRejected
                              ? "Rejected"
                              : "Pending")}
                      </strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Rector Mobile Number</span>
                      <strong>{gatePass.rector_mobile || "—"}</strong>
                    </div>

                    <div className="viewgatepass-field">
                      <span>Hostel Name</span>
                      <strong>{hostelDisplayName}</strong>
                    </div>
                  </div>
                </section>
              </div>

              {/* RIGHT COLUMN: DIGITAL QR + SECURITY VERIFICATION */}
              <div className="viewgatepass-col">
                {/* QR CODE & VALIDITY */}
                <section className="viewgatepass-panel viewgatepass-qr-panel">
                  <div className="viewgatepass-panel-head">
                    <span className="viewgatepass-panel-icon tone-teal">
                      <ViewIcon name="qr" />
                    </span>
                    <div>
                      <span className="viewgatepass-panel-eyebrow">
                        GATE SCAN PASS
                      </span>
                      <h3>QR Code & Validity</h3>
                    </div>
                  </div>

                  {showActiveQr ? (
                    <div className="viewgatepass-qr-stage">
                      <div className="viewgatepass-qr-frame">
                        <QRCodeSVG
                          value={qrValue}
                          size={204}
                          level="H"
                          includeMargin
                        />
                      </div>
                      <p className="viewgatepass-qr-caption">
                        {vm.statusKey === "valid"
                          ? "Present this QR code to hostel security at exit."
                          : "Present this same QR code to hostel security upon return."}
                      </p>
                    </div>
                  ) : (
                    <div className="viewgatepass-qr-inactive">
                      <ViewIcon name="qr" />
                      <strong>
                        {vm.statusKey === "pending_approval"
                          ? "QR Code Pending Approval"
                          : vm.statusKey === "expired_exit_not_allowed"
                            ? "Gate Pass Expired"
                            : vm.statusKey === "completed" ||
                                vm.statusKey === "completed_late"
                              ? "Gate Pass Completed"
                              : vm.statusKey === "rejected"
                                ? "Gate Pass Rejected"
                                : "QR Unavailable"}
                      </strong>
                      <small>
                        {vm.statusKey === "pending_approval"
                          ? "QR will appear once parent OTP and rector approvals are completed."
                          : vm.statusKey === "expired_exit_not_allowed"
                            ? "Scheduled exit window has passed without exit."
                            : vm.statusKey === "completed" ||
                                vm.statusKey === "completed_late"
                              ? "Exit and return entry are completed. Pass cannot be reused."
                              : "This gate pass cannot be used at the hostel gate."}
                      </small>
                    </div>
                  )}

                  <div className={`viewgatepass-validity-box tone-${statusTone}`}>
                    <div className="viewgatepass-validity-top">
                      <ViewIcon
                        name={
                          statusTone === "danger" || statusTone === "warning"
                            ? "alert"
                            : "clock"
                        }
                      />
                      <strong>{vm.statusLabel}</strong>
                    </div>

                    <span>Valid Until: {vm.validUntilDisplay}</span>

                    {vm.statusKey === "overdue_entry_allowed" && (
                      <small>
                        Exit authorization expired, but return-only entry remains
                        allowed using your pass QR (marked as Late Return).
                      </small>
                    )}

                    {vm.statusKey === "expired_exit_not_allowed" && (
                      <small>
                        New hostel exit is not allowed after the scheduled window.
                      </small>
                    )}

                    {vm.statusKey === "completed_late" && vm.lateDurationText && (
                      <small>
                        Recorded as Late Return ({vm.lateDurationText} after
                        scheduled return).
                      </small>
                    )}
                  </div>
                </section>

                {/* DEDICATED SECURITY VERIFICATION & LIVE TRACKING */}
                <section className="viewgatepass-panel">
                  <div className="viewgatepass-panel-head">
                    <span className="viewgatepass-panel-icon tone-indigo">
                      <ViewIcon name="shield-check" />
                    </span>
                    <div>
                      <span className="viewgatepass-panel-eyebrow">
                        REAL-TIME TRACKING
                      </span>
                      <h3>Security Verification</h3>
                    </div>
                  </div>

                  <div className="viewgatepass-security-stack">
                    {/* SECURITY EXIT */}
                    <div className="viewgatepass-sec-block">
                      <div className="viewgatepass-sec-head">
                        <span className="viewgatepass-sec-title">
                          <ViewIcon name="log-out" />
                          <span>Security Exit</span>
                        </span>
                        <span
                          className={`viewgatepass-inline-badge tone-${
                            vm.hasExited ? "info" : "warning"
                          }`}
                        >
                          {vm.exitStatus}
                        </span>
                      </div>

                      <div className="viewgatepass-sec-metrics">
                        <div>
                          <span>Actual Exit Date</span>
                          <strong>
                            {vm.hasExited
                              ? formatActualDateIndia(vm.actualExitIso)
                              : "Pending"}
                          </strong>
                        </div>
                        <div>
                          <span>Actual Exit Time</span>
                          <strong>
                            {vm.hasExited
                              ? formatActualTimeIndia(vm.actualExitIso)
                              : "Pending"}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* SECURITY ENTRY */}
                    <div className="viewgatepass-sec-block">
                      <div className="viewgatepass-sec-head">
                        <span className="viewgatepass-sec-title">
                          <ViewIcon name="log-in" />
                          <span>Security Entry</span>
                        </span>
                        <span
                          className={`viewgatepass-inline-badge tone-${
                            vm.entryStatus === "Late Return"
                              ? "warning"
                              : vm.hasEntered
                                ? "success"
                                : "warning"
                          }`}
                        >
                          {vm.entryStatus}
                        </span>
                      </div>

                      <div className="viewgatepass-sec-metrics">
                        <div>
                          <span>Actual Entry Date</span>
                          <strong>
                            {vm.hasEntered
                              ? formatActualDateIndia(vm.actualEntryIso)
                              : "Pending"}
                          </strong>
                        </div>
                        <div>
                          <span>Actual Entry Time</span>
                          <strong>
                            {vm.hasEntered
                              ? formatActualTimeIndia(vm.actualEntryIso)
                              : "Pending"}
                          </strong>
                        </div>
                      </div>

                      {(vm.entryStatus === "Late Return" ||
                        (vm.hasExited &&
                          !vm.hasEntered &&
                          vm.overdueDurationText)) && (
                        <div className="viewgatepass-late-banner">
                          <ViewIcon name="clock" />
                          <div>
                            <span>
                              {vm.hasEntered
                                ? "Late Duration"
                                : "Current Overdue Duration (Entry Allowed)"}
                            </span>
                            <strong>
                              {vm.hasEntered
                                ? vm.lateDurationText || "Late Return"
                                : vm.overdueDurationText}
                            </strong>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </>
        )}

        <footer className="viewgatepass-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default ViewGatePass;
