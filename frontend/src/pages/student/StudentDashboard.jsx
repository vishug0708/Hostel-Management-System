import { API_ORIGIN } from "../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../components/student/StudentSidebar";
import StudentMobileHeader from "../components/student/StudentMobileHeader";
import {
  clearStudentSession,
  formatPortalDate,
  formatPortalDateTime,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../components/student/studentPortalUtils";
import "./StudentDashboard.css";

const API_URL = API_ORIGIN;

function CardIcon({ name }) {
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
    case "room":
      return (
        <svg {...props}>
          <path d="M3 7v11" />
          <path d="M21 18v-5a3 3 0 0 0-3-3H8v8" />
          <path d="M3 15h18" />
          <circle cx="6" cy="11.5" r="1.5" />
        </svg>
      );
    case "leave":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="17" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
          <path d="M8 15h5" />
        </svg>
      );
    case "gatepass":
      return (
        <svg {...props}>
          <path d="M3 9a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v1a2 2 0 0 0 0 4v1a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-1a2 2 0 0 0 0-4V9Z" />
          <path d="M13 7v10" />
        </svg>
      );
    case "fees":
      return (
        <svg {...props}>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M2.5 10h19" />
          <path d="M7 15h4" />
        </svg>
      );
    case "complaint":
      return (
        <svg {...props}>
          <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v10Z" />
          <path d="M12 8v4" />
          <path d="M12 15h.01" />
        </svg>
      );
    case "parent-visitor":
      return (
        <svg {...props}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
          <circle cx="17" cy="9.5" r="2.5" />
          <path d="M16.5 15.5a4.5 4.5 0 0 1 5 4.5" />
        </svg>
      );
    case "hostel-cancellation":
      return (
        <svg {...props}>
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <circle cx="16" cy="12" r="5" />
          <path d="m14 10 4 4" />
          <path d="m18 10-4 4" />
        </svg>
      );
    case "announcement":
      return (
        <svg {...props}>
          <path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2Z" />
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
        </svg>
      );
    case "cricket":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8.5 5.5c2 3.5 2 9.5 0 13" />
          <path d="M15.5 5.5c-2 3.5-2 9.5 0 13" />
        </svg>
      );
    default:
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v4l2.5 2.5" />
        </svg>
      );
  }
}

const getStatusBadgeTone = (status) => {
  const s = String(status || "").toLowerCase();
  if (
    s.includes("approved") ||
    s === "paid" ||
    s === "closed" ||
    s === "confirmed" ||
    s === "success" ||
    s === "issued" ||
    s === "allocated" ||
    s === "verified" ||
    s === "returned" ||
    s === "read"
  ) {
    return "success";
  }
  if (
    s.includes("reject") ||
    s === "overdue" ||
    s === "failed" ||
    s === "cancelled" ||
    s === "urgent"
  ) {
    return "danger";
  }
  if (
    s.includes("progress") ||
    s === "assigned" ||
    s === "partially paid" ||
    s === "exited" ||
    s === "important"
  ) {
    return "info";
  }
  return "warning";
};

const QUICK_ACTIONS = [
  {
    key: "leave",
    label: "Apply Leave",
    sub: "Submit leave dates",
    icon: "leave",
    tone: "teal",
    path: "/student/apply-leave"
  },
  {
    key: "gatepass",
    label: "Gate Pass",
    sub: "Request outpass",
    icon: "gatepass",
    tone: "blue",
    path: "/student/gatepass/apply"
  },
  {
    key: "complaint",
    label: "Raise Complaint",
    sub: "Report an issue",
    icon: "complaint",
    tone: "amber",
    path: "/student/complaints/new"
  },
  {
    key: "fees",
    label: "Pay Fees",
    sub: "Invoices & receipts",
    icon: "fees",
    tone: "emerald",
    path: "/student/fees"
  },
  {
    key: "parent-visitor",
    label: "Parent / Visitor",
    sub: "Visitor services",
    icon: "parent-visitor",
    tone: "indigo",
    path: "/student/parent-visitor"
  },
  {
    key: "hostel-cancellation",
    label: "Hostel Cancellation",
    sub: "Checkout guidance",
    icon: "hostel-cancellation",
    tone: "rose",
    path: "/student/hostel-cancellation"
  }
];

const ACTIVITIES_PER_PAGE = 8;

const StudentDashboard = () => {
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [student, setStudent] = useState(() => getStoredStudent());
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState(false);
  const [showAllActivities, setShowAllActivities] = useState(false);
  const [activityPage, setActivityPage] = useState(1);

  const fetchDashboard = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/student/dashboard`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`
        }
      });

      if (response.status === 401 || response.status === 403) {
        clearStudentSession();
        navigate("/student/login", { replace: true });
        return;
      }

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to load student dashboard.");
      }

      setDashboardData(data);
      if (data.student) {
        setStudent(data.student);
        setPhotoError(false);
        localStorage.setItem("student", JSON.stringify(data.student));
      }
    } catch (err) {
      console.error("Student Dashboard Error:", err);
      setError(err.message || "Unable to load student dashboard.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDashboard();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDashboard]);

  const photoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";
  const room = dashboardData?.room || null;
  const summaries = dashboardData?.summaries || null;
  const announcements = dashboardData?.announcements || [];
  const activities = dashboardData?.activities || [];
  const unreadBellCount = Number(dashboardData?.totalUnreadBellCount || 0);

  const totalActivityPages = Math.max(
    1,
    Math.ceil(activities.length / ACTIVITIES_PER_PAGE)
  );
  const visibleActivities = showAllActivities
    ? activities.slice(
        (activityPage - 1) * ACTIVITIES_PER_PAGE,
        activityPage * ACTIVITIES_PER_PAGE
      )
    : activities.slice(0, 5);

  const hasDataError = Boolean(error) && !dashboardData;

  return (
    <div className="student-dash-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="student-dash-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={student}
        />

        {/* DASHBOARD HEADER */}
        <header className="student-dash-header">
          <div className="student-dash-header-left">
            <span className="student-dash-eyebrow">STUDENT PORTAL</span>
            <h1>Dashboard</h1>
            <p>Welcome back! Here&apos;s your hostel overview.</p>
          </div>

          <div className="student-dash-header-right">
            <button
              type="button"
              className="student-dash-bell-btn"
              onClick={() => navigate("/student/notifications")}
              aria-label="Open notifications"
            >
              <CardIcon name="bell" />
              {unreadBellCount > 0 && (
                <span className="student-dash-bell-badge">
                  {unreadBellCount > 99 ? "99+" : unreadBellCount}
                </span>
              )}
            </button>

            <button
              type="button"
              className="student-dash-user-pill"
              onClick={() => navigate("/student/profile")}
              aria-label="Open student profile"
            >
              <span className="student-dash-user-avatar">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={student?.name || "Student"}
                    onError={() => setPhotoError(true)}
                  />
                ) : (
                  <span>{getStudentInitials(student?.name)}</span>
                )}
              </span>
              <span className="student-dash-user-meta">
                <strong>{student?.name || "Student"}</strong>
                <small>
                  {student?.id ? `ID: STU-${student.id}` : "Student Account"}
                </small>
              </span>
            </button>
          </div>
        </header>

        {/* API ERROR BANNER */}
        {error && (
          <div className="student-dash-error" role="alert">
            <div className="student-dash-error-text">
              <strong>Unable to load latest dashboard data</strong>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="student-dash-retry-btn"
              onClick={fetchDashboard}
            >
              Retry
            </button>
          </div>
        )}

        {/* WELCOME BANNER */}
        <section className="student-dash-welcome">
          <div className="student-dash-welcome-left">
            <div className="student-dash-welcome-avatar">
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

            <div className="student-dash-welcome-copy">
              <span className="student-dash-welcome-eyebrow">GOOD TO SEE YOU</span>
              <h2>Hello, {student?.name || "Student"}!</h2>
              <p>{student?.email || "Student account details"}</p>
            </div>
          </div>

          <div className="student-dash-welcome-status">
            <span className="student-dash-online-dot" aria-hidden="true" />
            <span>{student?.status || "Active Student"}</span>
          </div>
        </section>

        {/* FIVE SUMMARY CARDS */}
        {loading && !dashboardData ? (
          <section className="student-dash-stats" aria-label="Loading dashboard metrics">
            {[1, 2, 3, 4, 5].map((item) => (
              <div key={item} className="student-dash-stat-card student-dash-skeleton-card">
                <div className="student-dash-skeleton-circle" />
                <div className="student-dash-skeleton-lines">
                  <span className="short" />
                  <span className="medium" />
                  <span className="long" />
                </div>
              </div>
            ))}
          </section>
        ) : (
          <section className="student-dash-stats">
            <button
              type="button"
              className="student-dash-stat-card"
              onClick={() => navigate("/student/room")}
            >
              <span className="student-dash-stat-icon tone-teal">
                <CardIcon name="room" />
              </span>
              <span className="student-dash-stat-body">
                <span className="student-dash-stat-label">MY ROOM</span>
                <strong className="student-dash-stat-value">
                  {hasDataError
                    ? "Unavailable"
                    : room?.room_no || "Not Assigned"}
                </strong>
                <small className="student-dash-stat-sub">
                  {hasDataError
                    ? "Tap to view room"
                    : room
                      ? `Block ${room.block || "—"} · Bed ${room.bed_no || "—"}`
                      : "No active allocation"}
                </small>
              </span>
            </button>

            <button
              type="button"
              className="student-dash-stat-card"
              onClick={() => navigate("/student/leaves")}
            >
              <span className="student-dash-stat-icon tone-blue">
                <CardIcon name="leave" />
              </span>
              <span className="student-dash-stat-body">
                <span className="student-dash-stat-label">LEAVE REQUESTS</span>
                <strong className="student-dash-stat-value">
                  {hasDataError ? "—" : summaries?.leave?.total ?? 0}
                </strong>
                <small className="student-dash-stat-sub">
                  {hasDataError
                    ? "Unable to fetch"
                    : `${summaries?.leave?.approved ?? 0} Approved · ${
                        summaries?.leave?.pending ?? 0
                      } Pending`}
                </small>
              </span>
            </button>

            <button
              type="button"
              className="student-dash-stat-card"
              onClick={() => navigate("/student/gatepass")}
            >
              <span className="student-dash-stat-icon tone-indigo">
                <CardIcon name="gatepass" />
              </span>
              <span className="student-dash-stat-body">
                <span className="student-dash-stat-label">GATE PASSES</span>
                <strong className="student-dash-stat-value">
                  {hasDataError ? "—" : summaries?.gatePass?.total ?? 0}
                </strong>
                <small className="student-dash-stat-sub">
                  {hasDataError
                    ? "Unable to fetch"
                    : `${summaries?.gatePass?.approved ?? 0} Approved · ${
                        summaries?.gatePass?.used ?? 0
                      } Used`}
                </small>
              </span>
            </button>

            <button
              type="button"
              className="student-dash-stat-card"
              onClick={() => navigate("/student/fees")}
            >
              <span className="student-dash-stat-icon tone-emerald">
                <CardIcon name="fees" />
              </span>
              <span className="student-dash-stat-body">
                <span className="student-dash-stat-label">FEES STATUS</span>
                <strong className="student-dash-stat-value">
                  {hasDataError ? "—" : summaries?.fees?.status || "No Invoices"}
                </strong>
                <small className="student-dash-stat-sub">
                  {hasDataError
                    ? "Unable to fetch"
                    : summaries?.fees?.periodLabel || "No fee period"}
                </small>
              </span>
            </button>

            <button
              type="button"
              className="student-dash-stat-card"
              onClick={() => navigate("/student/complaints")}
            >
              <span className="student-dash-stat-icon tone-amber">
                <CardIcon name="complaint" />
              </span>
              <span className="student-dash-stat-body">
                <span className="student-dash-stat-label">COMPLAINTS</span>
                <strong className="student-dash-stat-value">
                  {hasDataError ? "—" : summaries?.complaints?.total ?? 0}
                </strong>
                <small className="student-dash-stat-sub">
                  {hasDataError
                    ? "Unable to fetch"
                    : `${summaries?.complaints?.active ?? 0} Unresolved`}
                </small>
              </span>
            </button>
          </section>
        )}

        {/* THREE-COLUMN MIDDLE ROW: MY ROOM, QUICK ACTIONS, LATEST ANNOUNCEMENTS */}
        <section className="student-dash-middle-grid">
          {/* MY ROOM */}
          <article className="student-dash-panel">
            <div className="student-dash-panel-header">
              <div>
                <span className="student-dash-panel-eyebrow">ACCOMMODATION</span>
                <h2>My Room</h2>
              </div>
              <button
                type="button"
                className="student-dash-panel-link"
                onClick={() => navigate("/student/room")}
              >
                View Details
              </button>
            </div>

            {loading && !dashboardData ? (
              <div className="student-dash-skeleton-block" />
            ) : room ? (
              <div className="student-dash-room-box">
                <div className="student-dash-room-badge">
                  <span>ROOM NO.</span>
                  <strong>{room.room_no || "—"}</strong>
                  <small>Block {room.block || "—"}</small>
                </div>

                <dl className="student-dash-room-meta">
                  <div>
                    <dt>Bed Number</dt>
                    <dd>Bed {room.bed_no || "—"}</dd>
                  </div>
                  <div>
                    <dt>Hostel Name</dt>
                    <dd>{room.hostel || student?.hostel || "—"}</dd>
                  </div>
                  {room.room_type && (
                    <div>
                      <dt>Room Type</dt>
                      <dd>{room.room_type}</dd>
                    </div>
                  )}
                  <div>
                    <dt>Allocated On</dt>
                    <dd>{formatPortalDate(room.allocation_date)}</dd>
                  </div>
                </dl>
              </div>
            ) : (
              <div className="student-dash-empty">
                <strong>No Room Allocated</strong>
                <p>
                  Your assigned hostel, block, room number, and bed details will
                  appear here after allocation.
                </p>
              </div>
            )}
          </article>

          {/* QUICK ACTIONS */}
          <article className="student-dash-panel">
            <div className="student-dash-panel-header">
              <div>
                <span className="student-dash-panel-eyebrow">QUICK ACTIONS</span>
                <h2>What would you like to do?</h2>
              </div>
            </div>

            <div className="student-dash-actions-grid">
              {QUICK_ACTIONS.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  className="student-dash-action-tile"
                  onClick={() => navigate(action.path)}
                >
                  <span className={`student-dash-action-icon tone-${action.tone}`}>
                    <CardIcon name={action.icon} />
                  </span>
                  <span className="student-dash-action-text">
                    <strong>{action.label}</strong>
                    <small>{action.sub}</small>
                  </span>
                </button>
              ))}
            </div>
          </article>

          {/* LATEST ANNOUNCEMENTS */}
          <article className="student-dash-panel">
            <div className="student-dash-panel-header">
              <div>
                <span className="student-dash-panel-eyebrow">UPDATES</span>
                <h2>Latest Announcements</h2>
              </div>
              <button
                type="button"
                className="student-dash-panel-link"
                onClick={() => navigate("/student/announcements")}
              >
                View All
              </button>
            </div>

            {loading && !dashboardData ? (
              <div className="student-dash-skeleton-block" />
            ) : announcements.length === 0 ? (
              <div className="student-dash-empty">
                <strong>No Announcements Yet</strong>
                <p>
                  Published hostel notices and important updates sent to your
                  account will appear here.
                </p>
              </div>
            ) : (
              <div className="student-dash-ann-list">
                {announcements.map((ann) => (
                  <button
                    key={ann.id}
                    type="button"
                    className={`student-dash-ann-item ${
                      !ann.is_read ? "is-unread" : ""
                    }`}
                    onClick={() =>
                      navigate(`/student/announcements/view/${ann.id}`)
                    }
                  >
                    <span className="student-dash-ann-icon">
                      <CardIcon name="announcement" />
                    </span>
                    <span className="student-dash-ann-body">
                      <span className="student-dash-ann-title-row">
                        <strong>{ann.title}</strong>
                        {!ann.is_read && (
                          <span
                            className="student-dash-unread-dot"
                            title="Unread announcement"
                          />
                        )}
                      </span>
                      <span className="student-dash-ann-desc">
                        {ann.description || "Open announcement to read details."}
                      </span>
                      <span className="student-dash-ann-meta">
                        <span>{ann.category || "General"}</span>
                        {ann.priority && ann.priority !== "Normal" && (
                          <span
                            className={`student-dash-pill tone-${getStatusBadgeTone(
                              ann.priority
                            )}`}
                          >
                            {ann.priority}
                          </span>
                        )}
                        <time>{formatPortalDate(ann.published_at || ann.created_at)}</time>
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </article>
        </section>

        {/* FULL-WIDTH MY ACTIVITIES SECTION */}
        <section className="student-dash-panel student-dash-activities-panel">
          <div className="student-dash-panel-header">
            <div>
              <span className="student-dash-panel-eyebrow">RECENT ACTIVITY</span>
              <h2>My Activities</h2>
            </div>

            {activities.length > 5 && (
              <button
                type="button"
                className="student-dash-panel-link"
                onClick={() => {
                  setShowAllActivities((prev) => !prev);
                  setActivityPage(1);
                }}
              >
                {showAllActivities
                  ? "Show Latest 5"
                  : `View All Activities (${activities.length})`}
              </button>
            )}
          </div>

          {loading && !dashboardData ? (
            <div className="student-dash-skeleton-block" />
          ) : activities.length === 0 ? (
            <div className="student-dash-empty">
              <strong>No Activity Recorded Yet</strong>
              <p>
                Your room allocations, fee payments, gate passes, leave requests,
                complaints, and bookings will appear here.
              </p>
            </div>
          ) : (
            <>
              <div className="student-dash-activity-list">
                {visibleActivities.map((act) => (
                  <div
                    key={act.id}
                    className={`student-dash-activity-row ${
                      act.path ? "is-clickable" : ""
                    }`}
                    onClick={() => {
                      if (act.path) navigate(act.path);
                    }}
                    role={act.path ? "button" : undefined}
                    tabIndex={act.path ? 0 : undefined}
                    onKeyDown={(e) => {
                      if (act.path && (e.key === "Enter" || e.key === " ")) {
                        e.preventDefault();
                        navigate(act.path);
                      }
                    }}
                  >
                    <span className="student-dash-activity-icon">
                      <CardIcon name={act.category} />
                    </span>

                    <div className="student-dash-activity-content">
                      <strong>{act.title}</strong>
                      <p>{act.description}</p>
                    </div>

                    <div className="student-dash-activity-right">
                      <span
                        className={`student-dash-pill tone-${getStatusBadgeTone(
                          act.status
                        )}`}
                      >
                        {act.status}
                      </span>
                      <time>{formatPortalDateTime(act.timestamp)}</time>
                    </div>
                  </div>
                ))}
              </div>

              {showAllActivities && totalActivityPages > 1 && (
                <div className="student-dash-pagination">
                  <button
                    type="button"
                    disabled={activityPage <= 1}
                    onClick={() => setActivityPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {activityPage} of {totalActivityPages}
                  </span>
                  <button
                    type="button"
                    disabled={activityPage >= totalActivityPages}
                    onClick={() =>
                      setActivityPage((p) =>
                        Math.min(totalActivityPages, p + 1)
                      )
                    }
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        <footer className="student-dash-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default StudentDashboard;
