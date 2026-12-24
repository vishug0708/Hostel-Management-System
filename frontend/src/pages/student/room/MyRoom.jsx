import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import StudentHeaderActions from "../../components/student/StudentHeaderActions";
import {
  clearStudentSession,
  formatPortalDate,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "./MyRoom.css";

const API_URL = API_ORIGIN;

const GENERAL_GUIDELINES = [
  "Maintain cleanliness and hygiene in the room.",
  "Follow hostel rules and quiet hours.",
  "Keep belongings in the allotted space.",
  "Report room-related issues to the hostel authority.",
  "Do not change rooms or beds without approval."
];

function RoomIcon({ name }) {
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
    case "bed-double":
      return (
        <svg {...props}>
          <path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" />
          <path d="M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4" />
          <path d="M12 4v6" />
          <path d="M2 18h20" />
        </svg>
      );
    case "building":
      return (
        <svg {...props}>
          <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
          <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
          <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
          <path d="M10 6h4" />
          <path d="M10 10h4" />
          <path d="M10 14h4" />
          <path d="M10 18h4" />
        </svg>
      );
    case "door":
      return (
        <svg {...props}>
          <path d="M13 4h3a2 2 0 0 1 2 2v14" />
          <path d="M2 20h3" />
          <path d="M13 20h9" />
          <path d="M10 12v.01" />
          <path d="M13 4.562v16.157a1 1 0 0 1-1.242.97L5 20V5.562a2 2 0 0 1 1.515-1.94l4-1A2 2 0 0 1 13 4.561Z" />
        </svg>
      );
    case "layers":
      return (
        <svg {...props}>
          <polygon points="12 2 2 7 12 12 22 7 12 2" />
          <polyline points="2 17 12 22 22 17" />
          <polyline points="2 12 12 17 22 12" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "mail":
      return (
        <svg {...props}>
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      );
    case "phone":
      return (
        <svg {...props}>
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92Z" />
        </svg>
      );
    case "id-card":
      return (
        <svg {...props}>
          <path d="M16 10h2" />
          <path d="M16 14h2" />
          <path d="M6.17 15a3 3 0 0 1 5.66 0" />
          <circle cx="9" cy="11" r="2" />
          <rect x="2" y="5" width="20" height="14" rx="2" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...props}>
          <rect x="3" y="4" width="18" height="18" rx="2" />
          <path d="M8 2v4" />
          <path d="M16 2v4" />
          <path d="M3 10h18" />
        </svg>
      );
    case "clipboard":
      return (
        <svg {...props}>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="M12 11h4" />
          <path d="M12 16h4" />
          <path d="M8 11h.01" />
          <path d="M8 16h.01" />
        </svg>
      );
    case "check-circle":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="10" />
          <path d="m9 12 2 2 4-4" />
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

function HostelIllustration() {
  return (
    <svg
      className="myroom-banner-illustration"
      viewBox="0 0 180 120"
      fill="none"
      aria-hidden="true"
    >
      <rect x="22" y="22" width="76" height="84" rx="8" fill="rgba(255,255,255,0.1)" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
      <rect x="98" y="42" width="58" height="64" rx="8" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.2)" strokeWidth="2" />
      <rect x="36" y="36" width="16" height="14" rx="3" fill="rgba(255,255,255,0.22)" />
      <rect x="66" y="36" width="16" height="14" rx="3" fill="rgba(255,255,255,0.22)" />
      <rect x="36" y="60" width="16" height="14" rx="3" fill="rgba(255,255,255,0.22)" />
      <rect x="66" y="60" width="16" height="14" rx="3" fill="rgba(255,255,255,0.22)" />
      <rect x="50" y="84" width="20" height="22" rx="3" fill="rgba(255,255,255,0.26)" />
      <rect x="110" y="56" width="14" height="12" rx="3" fill="rgba(255,255,255,0.2)" />
      <rect x="132" y="56" width="14" height="12" rx="3" fill="rgba(255,255,255,0.2)" />
      <rect x="110" y="78" width="14" height="12" rx="3" fill="rgba(255,255,255,0.2)" />
      <rect x="132" y="78" width="14" height="12" rx="3" fill="rgba(255,255,255,0.2)" />
      <line x1="10" y1="106" x2="170" y2="106" stroke="rgba(255,255,255,0.28)" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

function RoommateCard({ mate }) {
  const [imgError, setImgError] = useState(false);
  const photoUrl = !imgError ? resolveStudentPhotoUrl(mate.photo) : "";

  return (
    <article className="myroom-mate-card">
      <div className="myroom-mate-top">
        <div className="myroom-mate-avatar">
          {photoUrl ? (
            <img
              src={photoUrl}
              alt={mate.name || "Roommate"}
              onError={() => setImgError(true)}
            />
          ) : (
            <span>{getStudentInitials(mate.name)}</span>
          )}
        </div>

        <div className="myroom-mate-head">
          <h3>{mate.name || "Student"}</h3>
          {mate.bed_no && (
            <span className="myroom-mate-bed-pill">Bed {mate.bed_no}</span>
          )}
        </div>
      </div>

      <div className="myroom-mate-info">
        <div className="myroom-mate-row">
          <RoomIcon name="id-card" />
          <span>{mate.id ? `STU-${mate.id}` : "Not Available"}</span>
        </div>

        {mate.email && (
          <div className="myroom-mate-row">
            <RoomIcon name="mail" />
            <span className="myroom-mate-email">{mate.email}</span>
          </div>
        )}

        {mate.mobile && (
          <div className="myroom-mate-row">
            <RoomIcon name="phone" />
            <span>{mate.mobile}</span>
          </div>
        )}
      </div>
    </article>
  );
}

const MyRoom = () => {
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [student] = useState(() => getStoredStudent());
  const [room, setRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRoom = useCallback(async () => {
    const token = getStudentToken();
    if (!token) {
      clearStudentSession();
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await fetch(`${API_URL}/api/student/room`, {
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
        throw new Error(data.message || "Failed to fetch room details.");
      }

      setRoom(data.room || null);
    } catch (err) {
      console.error("My Room Error:", err);
      setRoom(null);
      setError(err.message || "Unable to load room details.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRoom();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRoom]);

  const roommates = Array.isArray(room?.roommates) ? room.roommates : [];
  const totalBeds = Number(room?.total_beds || 0);
  const occupiedBeds =
    room?.occupied_beds !== undefined
      ? Number(room.occupied_beds)
      : room
        ? roommates.length + 1
        : 0;

  return (
    <div className="myroom-page">
      <StudentSidebar
        mobileOpen={menuOpen}
        onClose={() => setMenuOpen(false)}
      />

      <main className="myroom-main">
        <StudentMobileHeader
          mobileOpen={menuOpen}
          onMenuClick={() => setMenuOpen((prev) => !prev)}
          student={student}
        />

        {/* PAGE HEADER */}
        <header className="myroom-header">
          <div className="myroom-header-left">
            <span className="myroom-eyebrow">ROOM INFORMATION</span>
            <h1>My Room</h1>
            <p>View your room details, roommates and room-related information.</p>
          </div>

          <StudentHeaderActions student={student} />
        </header>

        {/* ERROR BANNER */}
        {error && (
          <div className="myroom-error-banner" role="alert">
            <div className="myroom-error-text">
              <strong>Unable to load room details</strong>
              <span>{error}</span>
            </div>
            <button
              type="button"
              className="myroom-retry-btn"
              onClick={fetchRoom}
            >
              Retry
            </button>
          </div>
        )}

        {/* LOADING SKELETON */}
        {loading ? (
          <div className="myroom-skeleton-wrap" aria-label="Loading room details">
            <div className="myroom-skeleton-banner" />
            <div className="myroom-stats-grid">
              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="myroom-skeleton-stat" />
              ))}
            </div>
            <div className="myroom-content-grid">
              <div className="myroom-skeleton-panel myroom-skeleton-tall" />
              <div className="myroom-skeleton-aside">
                <div className="myroom-skeleton-panel" />
                <div className="myroom-skeleton-panel" />
              </div>
            </div>
          </div>
        ) : error && !room ? (
          <section className="myroom-empty-card">
            <div className="myroom-empty-icon">
              <RoomIcon name="bed-double" />
            </div>
            <h2>Room Information Unavailable</h2>
            <p>We could not retrieve your active room allocation right now.</p>
            <button
              type="button"
              className="myroom-primary-btn"
              onClick={fetchRoom}
            >
              Try Again
            </button>
          </section>
        ) : !room ? (
          <section className="myroom-empty-card">
            <div className="myroom-empty-icon">
              <RoomIcon name="bed-double" />
            </div>
            <h2>No Room Allocated</h2>
            <p>
              You do not have an active room allocation yet. Your room details and
              roommates will appear here once assigned by hostel administration.
            </p>
          </section>
        ) : (
          <>
            {/* ROOM OVERVIEW BANNER */}
            <section className="myroom-banner">
              <div className="myroom-banner-content">
                <div className="myroom-banner-icon">
                  <RoomIcon name="bed-double" />
                </div>

                <div className="myroom-banner-info">
                  <span className="myroom-banner-eyebrow">MY ROOM</span>
                  <h2>Room {room.room_no || "—"}</h2>
                  <p className="myroom-banner-hostel">
                    {room.hostel || student?.hostel || "Hostel Residence"}
                  </p>

                  <div className="myroom-banner-tags">
                    <span className="myroom-status-pill">
                      <span className="myroom-status-dot" aria-hidden="true" />
                      <span>{room.status || "Allocated"}</span>
                    </span>

                    {room.allocation_date && (
                      <span className="myroom-date-pill">
                        <RoomIcon name="calendar" />
                        <span>
                          Allocated on {formatPortalDate(room.allocation_date)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <HostelIllustration />
            </section>

            {/* FIVE COMPACT SUMMARY CARDS */}
            <section className="myroom-stats-grid">
              <div className="myroom-stat-card">
                <span className="myroom-stat-icon tone-teal">
                  <RoomIcon name="door" />
                </span>
                <div className="myroom-stat-body">
                  <span>ROOM NUMBER</span>
                  <strong>{room.room_no || "—"}</strong>
                </div>
              </div>

              <div className="myroom-stat-card">
                <span className="myroom-stat-icon tone-blue">
                  <RoomIcon name="building" />
                </span>
                <div className="myroom-stat-body">
                  <span>BLOCK</span>
                  <strong>{room.block ? `Block ${room.block}` : "—"}</strong>
                </div>
              </div>

              <div className="myroom-stat-card">
                <span className="myroom-stat-icon tone-indigo">
                  <RoomIcon name="bed-double" />
                </span>
                <div className="myroom-stat-body">
                  <span>MY BED</span>
                  <strong>{room.bed_no ? `Bed ${room.bed_no}` : "—"}</strong>
                </div>
              </div>

              <div className="myroom-stat-card">
                <span className="myroom-stat-icon tone-emerald">
                  <RoomIcon name="layers" />
                </span>
                <div className="myroom-stat-body">
                  <span>TOTAL BEDS</span>
                  <strong>{totalBeds > 0 ? totalBeds : "—"}</strong>
                </div>
              </div>

              <div className="myroom-stat-card">
                <span className="myroom-stat-icon tone-amber">
                  <RoomIcon name="users" />
                </span>
                <div className="myroom-stat-body">
                  <span>OCCUPANCY</span>
                  <strong>
                    {totalBeds > 0 ? `${occupiedBeds}/${totalBeds}` : occupiedBeds}
                  </strong>
                </div>
              </div>
            </section>

            {/* MAIN TWO-COLUMN CONTENT LAYOUT (65% / 35%) */}
            <div className="myroom-content-grid">
              {/* LEFT: MY ROOMMATES */}
              <section className="myroom-panel">
                <div className="myroom-panel-head">
                  <div>
                    <span className="myroom-panel-eyebrow">ROOM OCCUPANTS</span>
                    <h2>My Roommates</h2>
                    <p>Students currently staying in your room.</p>
                  </div>
                  <span className="myroom-count-badge">
                    {roommates.length}{" "}
                    {roommates.length === 1 ? "Roommate" : "Roommates"}
                  </span>
                </div>

                {roommates.length === 0 ? (
                  <div className="myroom-empty-inline">
                    <div className="myroom-empty-inline-icon">
                      <RoomIcon name="users" />
                    </div>
                    <h3>No Roommates Currently Assigned</h3>
                    <p>
                      No other students currently have an active allocation in Room{" "}
                      {room.room_no || "—"}.
                    </p>
                  </div>
                ) : (
                  <div className="myroom-roommates-grid">
                    {roommates.map((mate) => (
                      <RoommateCard key={mate.id} mate={mate} />
                    ))}
                  </div>
                )}
              </section>

              {/* RIGHT: ROOM DETAILS + ROOM GUIDELINES */}
              <aside className="myroom-side-column">
                <section className="myroom-panel">
                  <div className="myroom-side-head">
                    <span className="myroom-side-head-icon">
                      <RoomIcon name="clipboard" />
                    </span>
                    <h2>Room Details</h2>
                  </div>

                  <div className="myroom-details-list">
                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="layers" />
                        <span>Room Type</span>
                      </span>
                      <strong>{room.room_type || "Standard Room"}</strong>
                    </div>

                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="calendar" />
                        <span>Allocated On</span>
                      </span>
                      <strong>
                        {room.allocation_date
                          ? formatPortalDate(room.allocation_date)
                          : "—"}
                      </strong>
                    </div>

                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="building" />
                        <span>Hostel Name</span>
                      </span>
                      <strong>{room.hostel || student?.hostel || "—"}</strong>
                    </div>

                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="door" />
                        <span>Room Number</span>
                      </span>
                      <strong>{room.room_no || "—"}</strong>
                    </div>

                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="building" />
                        <span>Block</span>
                      </span>
                      <strong>{room.block || "—"}</strong>
                    </div>

                    <div className="myroom-detail-row">
                      <span className="myroom-detail-label">
                        <RoomIcon name="bed-double" />
                        <span>Bed Number</span>
                      </span>
                      <strong>{room.bed_no ? `Bed ${room.bed_no}` : "—"}</strong>
                    </div>
                  </div>
                </section>

                <section className="myroom-panel">
                  <div className="myroom-side-head">
                    <span className="myroom-side-head-icon tone-success">
                      <RoomIcon name="check-circle" />
                    </span>
                    <div>
                      <h2>Room Guidelines</h2>
                      <small className="myroom-guidelines-sub">
                        General hostel residence guidelines
                      </small>
                    </div>
                  </div>

                  <ul className="myroom-guidelines-list">
                    {GENERAL_GUIDELINES.map((rule) => (
                      <li key={rule}>
                        <span className="myroom-rule-icon">
                          <RoomIcon name="check-circle" />
                        </span>
                        <span>{rule}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              </aside>
            </div>
          </>
        )}

        <footer className="myroom-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default MyRoom;
