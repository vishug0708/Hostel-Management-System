import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import "./ViewComplaint.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const POLL_INTERVAL_MS = 15000;

const RATING_LABELS = {
    1: "1 Star — Very Poor",
    2: "2 Stars — Poor",
    3: "3 Stars — Average",
    4: "4 Stars — Good",
    5: "5 Stars — Excellent"
};

function resolveUploadUrl(value, defaultFolder) {
    if (!value) return "";
    const trimmed = String(value).trim();
    if (
        trimmed.startsWith("data:") ||
        trimmed.startsWith("blob:") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://")
    ) {
        return trimmed;
    }
    const normalized = trimmed.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    if (normalized.startsWith(`${defaultFolder}/`)) {
        return `${API_URL}/uploads/${normalized}`;
    }
    return `${API_URL}/uploads/${defaultFolder}/${normalized}`;
}

function getInitials(name, fallback = "S") {
    if (!name) return fallback;
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDateTime(value, emptyLabel = "Pending") {
    if (!value) return emptyLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
}

function formatTimeOnly(isoTimestamp) {
    if (!isoTimestamp) return "";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function getStatusClass(status) {
    return String(status || "Submitted")
        .toLowerCase()
        .replace(/\s+/g, "-");
}

function isImageAttachment(attachment) {
    return /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(attachment || ""));
}

function isPdfAttachment(attachment) {
    return /\.pdf$/i.test(String(attachment || ""));
}

function buildTimelineStages(complaint) {
    if (!complaint) return [];

    const status = complaint.status || "Submitted";
    const statusRank = {
        Submitted: 1,
        Assigned: 2,
        "In Progress": 3,
        "Resolution Pending": 4,
        "OTP Verification": 5,
        Closed: 7
    };
    const rank = statusRank[status] || 1;
    const hasStaff = Boolean(complaint.assigned_staff_id || complaint.assigned_at || rank >= 2);
    const hasWorkStarted = rank >= 3;
    const hasResolution = Boolean(complaint.resolution_marked_at || rank >= 4);
    const otpVerified = complaint.otp_verified === "Yes" || Boolean(complaint.otp_verified_at);
    const isClosed = status === "Closed" && Boolean(complaint.closed_at);
    const isRated = complaint.rating !== null && complaint.rating !== undefined;

    return [
        {
            key: "submitted",
            step: 1,
            title: "Complaint Submitted",
            subtitle: "Registered in the hostel complaint desk",
            timestamp: formatDateTime(complaint.created_at, "Recorded"),
            state: "completed"
        },
        {
            key: "assigned",
            step: 2,
            title: "Staff Assigned",
            subtitle: complaint.assigned_staff_name
                ? `${complaint.assigned_staff_name} (${complaint.assigned_staff_role || "Maintenance"})`
                : "Awaiting staff assignment",
            timestamp: complaint.assigned_at
                ? formatDateTime(complaint.assigned_at, "Pending")
                : hasStaff
                    ? "Assigned"
                    : "Pending",
            state: hasStaff ? "completed" : "current"
        },
        {
            key: "in_progress",
            step: 3,
            title: "Work In Progress",
            subtitle: hasWorkStarted
                ? "Technician inspection and repair active"
                : "Waiting for staff to start work",
            timestamp: hasWorkStarted
                ? status === "In Progress"
                    ? formatDateTime(complaint.updated_at, "Active")
                    : "Completed"
                : "Pending",
            state: rank > 3 ? "completed" : rank === 3 ? "current" : "pending"
        },
        {
            key: "resolution_marked",
            step: 4,
            title: "Resolution Marked",
            subtitle: complaint.resolution_note
                ? complaint.resolution_note
                : "Staff marks repair work completed",
            timestamp: formatDateTime(complaint.resolution_marked_at, "Pending"),
            state: hasResolution
                ? rank === 4 && !otpVerified
                    ? "current"
                    : "completed"
                : "pending"
        },
        {
            key: "awaiting_otp",
            step: 5,
            title: "Awaiting OTP Confirmation",
            subtitle: complaint.otp_email_masked
                ? `OTP sent to ${complaint.otp_recipient_type || "Student"} (${complaint.otp_email_masked})`
                : "Verification code dispatched prior to closure",
            timestamp:
                otpVerified || isClosed
                    ? "Completed"
                    : status === "OTP Verification"
                        ? formatDateTime(complaint.updated_at, "Active")
                        : "Pending",
            state:
                otpVerified || isClosed
                    ? "completed"
                    : status === "OTP Verification"
                        ? "current"
                        : "pending"
        },
        {
            key: "otp_verified",
            step: 6,
            title: "OTP Verified",
            subtitle: otpVerified
                ? "Student or backup OTP confirmed"
                : "Pending student confirmation",
            timestamp: formatDateTime(complaint.otp_verified_at, "Pending"),
            state: otpVerified ? "completed" : "pending"
        },
        {
            key: "closed",
            step: 7,
            title: "Complaint Closed",
            subtitle: isClosed
                ? "Verified and officially closed"
                : "Closes after OTP verification",
            timestamp: formatDateTime(complaint.closed_at, "Pending"),
            state: isClosed ? "completed" : "pending"
        },
        {
            key: "rating",
            step: 8,
            title: "Rating Submitted",
            subtitle: isRated
                ? `${complaint.rating}/5 — ${RATING_LABELS[complaint.rating] || "Rated"}`
                : complaint.can_rate
                    ? "Ready for your service feedback"
                    : "Available after OTP-verified closure",
            timestamp: formatDateTime(complaint.rated_at, complaint.can_rate ? "Action Needed" : "Pending"),
            state: isRated ? "completed" : complaint.can_rate ? "current" : "pending"
        }
    ];
}

function AvatarBadge({ photo, folder, name, fallback = "S", sizeClass = "" }) {
    const [failed, setFailed] = useState(false);
    const src = !failed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className={`viewcomplaint-avatar ${sizeClass}`.trim()}>
            {src ? (
                <img
                    src={src}
                    alt={name || "Avatar"}
                    onError={() => setFailed(true)}
                />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function ViewComplaint() {
    const navigate = useNavigate();
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const shouldFocusRating = searchParams.get("rate") === "1";

    const [student, setStudent] = useState(() => {
        try {
            const saved = localStorage.getItem("student");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [studentPhotoError, setStudentPhotoError] = useState(false);

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [errorStatus, setErrorStatus] = useState(0);
    const [lastUpdated, setLastUpdated] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [attachmentFailed, setAttachmentFailed] = useState(false);

    const [selectedRating, setSelectedRating] = useState(0);
    const [hoverRating, setHoverRating] = useState(0);
    const [feedbackText, setFeedbackText] = useState("");
    const [submittingRating, setSubmittingRating] = useState(false);
    const [ratingError, setRatingError] = useState("");
    const [ratingSuccess, setRatingSuccess] = useState("");

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);
    const ratingSectionRef = useRef(null);
    const hasAutoScrolledRef = useRef(false);

    const getToken = () => localStorage.getItem("studentToken") || localStorage.getItem("token");

    const logout = useCallback(() => {
        setMobileMenuOpen(false);
        localStorage.removeItem("studentToken");
        localStorage.removeItem("token");
        localStorage.removeItem("student");
        navigate("/student/login", { replace: true });
    }, [navigate]);

    const parseJsonSafe = useCallback(async (response) => {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
            throw new Error(`Unexpected server response (HTTP ${response.status}).`);
        }
        return response.json();
    }, []);

    const fetchComplaintDetail = useCallback(async ({ background = false } = {}) => {
        const token = getToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        if (inFlightRef.current) return;
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        inFlightRef.current = true;

        try {
            if (hasLoadedOnceRef.current || background) {
                setIsRefreshing(true);
            }

            const [detailRes, profileRes] = await Promise.all([
                fetch(`${API_URL}/api/student/complaints/${id}`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/student/complaints/profile`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }).catch(() => null)
            ]);

            if (detailRes.status === 401 || detailRes.status === 403 && !detailRes.headers.get("content-type")?.includes("application/json")) {
                logout();
                return;
            }

            if (detailRes.status === 401) {
                logout();
                return;
            }

            const detailData = await parseJsonSafe(detailRes);

            if (!detailRes.ok) {
                setErrorStatus(detailRes.status);
                throw new Error(detailData.message || "Unable to load complaint details.");
            }

            if (profileRes && profileRes.ok) {
                const profileData = await parseJsonSafe(profileRes);
                if (profileData?.student) {
                    setStudent(profileData.student);
                    setStudentPhotoError(false);
                }
            }

            setComplaint(detailData.complaint || null);
            setAttachmentFailed(false);
            setError("");
            setErrorStatus(0);
            setLastUpdated(new Date().toISOString());
            hasLoadedOnceRef.current = true;
        } catch (err) {
            if (err.name === "AbortError") return;
            setError(err.message || "Unable to load complaint details.");
        } finally {
            inFlightRef.current = false;
            setLoading(false);
            setIsRefreshing(false);
        }
    }, [id, logout, navigate, parseJsonSafe]);

    useEffect(() => {
        const initTimer = setTimeout(() => {
            fetchComplaintDetail({ background: false });
        }, 0);

        const intervalId = setInterval(() => {
            if (document.visibilityState === "visible") {
                fetchComplaintDetail({ background: true });
            }
        }, POLL_INTERVAL_MS);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintDetail({ background: true });
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);

        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchComplaintDetail]);

    useEffect(() => {
        if (
            shouldFocusRating &&
            !hasAutoScrolledRef.current &&
            complaint &&
            ratingSectionRef.current
        ) {
            hasAutoScrolledRef.current = true;
            ratingSectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
        }
    }, [complaint, shouldFocusRating]);

    const timelineStages = useMemo(() => buildTimelineStages(complaint), [complaint]);

    const handleSubmitRating = async (e) => {
        e.preventDefault();
        setRatingError("");
        setRatingSuccess("");

        if (!selectedRating || selectedRating < 1 || selectedRating > 5) {
            setRatingError("Please select a star rating from 1 to 5.");
            return;
        }

        const token = getToken();
        if (!token) {
            logout();
            return;
        }

        try {
            setSubmittingRating(true);
            const response = await fetch(`${API_URL}/api/student/complaints/${id}/rating`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    rating: selectedRating,
                    rating_feedback: feedbackText.trim()
                })
            });

            if (response.status === 401) {
                logout();
                return;
            }

            const data = await parseJsonSafe(response);
            if (!response.ok) {
                throw new Error(data.message || "Unable to submit rating.");
            }

            setRatingSuccess("Thank you! Your rating has been recorded.");
            setSelectedRating(0);
            setHoverRating(0);
            setFeedbackText("");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setRatingError(err.message || "Unable to submit rating.");
        } finally {
            setSubmittingRating(false);
        }
    };

    const studentPhotoUrl =
        !studentPhotoError && student?.photo
            ? resolveUploadUrl(student.photo, "students")
            : "";

    const attachmentUrl = complaint?.attachment
        ? resolveUploadUrl(complaint.attachment, "complaints")
        : "";

    const activePreviewStar = hoverRating || selectedRating;

    return (
        <div className="viewcomplaint-page">
            <StudentSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={logout}
            />

            <main className="viewcomplaint-main">
                <header className="viewcomplaint-mobile-header">
                    <div className="viewcomplaint-mobile-left">
                        <button
                            type="button"
                            className="viewcomplaint-mobile-menu"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open student menu"
                        >
                            ☰
                        </button>
                        <div className="viewcomplaint-mobile-brand">
                            <div className="viewcomplaint-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Student Portal</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="viewcomplaint-mobile-photo"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {studentPhotoUrl ? (
                            <img
                                src={studentPhotoUrl}
                                alt="Student profile"
                                onError={() => setStudentPhotoError(true)}
                            />
                        ) : (
                            <span>{getInitials(student?.name, "S")}</span>
                        )}
                    </button>
                </header>

                <div className="viewcomplaint-topbar">
                    <div className="viewcomplaint-heading">
                        <span className="viewcomplaint-eyebrow">STUDENT COMPLAINT TRACKER</span>
                        <h1>Complaint Details</h1>
                        <p>
                            Live assignment, resolution progress, OTP confirmation, and service rating
                        </p>
                    </div>

                    <div className="viewcomplaint-topbar-actions">
                        {lastUpdated && (
                            <span className="viewcomplaint-last-updated">
                                Updated {formatTimeOnly(lastUpdated)}
                            </span>
                        )}
                        <button
                            type="button"
                            className="viewcomplaint-btn viewcomplaint-btn-secondary"
                            onClick={() => fetchComplaintDetail({ background: true })}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? "Refreshing..." : "Refresh"}
                        </button>
                        <button
                            type="button"
                            className="viewcomplaint-btn viewcomplaint-btn-primary"
                            onClick={() => navigate("/student/complaints")}
                        >
                            Back to My Complaints
                        </button>
                        <div className="viewcomplaint-profile-pill" title={student?.name || "Student"}>
                            <div className="viewcomplaint-header-avatar">
                                {studentPhotoUrl ? (
                                    <img
                                        src={studentPhotoUrl}
                                        alt={student?.name || "Student"}
                                        onError={() => setStudentPhotoError(true)}
                                    />
                                ) : (
                                    <span>{getInitials(student?.name, "S")}</span>
                                )}
                            </div>
                            <div className="viewcomplaint-profile-meta">
                                <strong>{student?.name || "Student"}</strong>
                                <span>{student?.room_no ? `Room ${student.room_no}` : "Hostel Resident"}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="viewcomplaint-error-banner" role="alert">
                        <div>
                            <strong>
                                {errorStatus === 403
                                    ? "Access Restricted"
                                    : errorStatus === 404
                                        ? "Complaint Not Found"
                                        : "Unable to Load Complaint"}
                            </strong>
                            <p>{error}</p>
                        </div>
                        <div className="viewcomplaint-error-actions">
                            {errorStatus !== 403 && errorStatus !== 404 && (
                                <button
                                    type="button"
                                    className="viewcomplaint-btn viewcomplaint-btn-secondary"
                                    onClick={() => fetchComplaintDetail({ background: false })}
                                >
                                    Try Again
                                </button>
                            )}
                            <button
                                type="button"
                                className="viewcomplaint-btn viewcomplaint-btn-primary"
                                onClick={() => navigate("/student/complaints")}
                            >
                                Back to My Complaints
                            </button>
                        </div>
                    </div>
                )}

                {loading && !complaint && (
                    <div className="viewcomplaint-loading-card">
                        <div className="viewcomplaint-spinner" />
                        <p>Loading complaint details...</p>
                    </div>
                )}

                {!loading && complaint && (
                    <div className="viewcomplaint-content">
                        <section className="viewcomplaint-hero-card">
                            <div className="viewcomplaint-hero-left">
                                <div className="viewcomplaint-badges-row">
                                    <span className="viewcomplaint-code-badge">
                                        {complaint.complaint_code}
                                    </span>
                                    <span className="viewcomplaint-category-badge">
                                        {complaint.category}
                                    </span>
                                    <span
                                        className={`viewcomplaint-status-badge status-${getStatusClass(
                                            complaint.status
                                        )}`}
                                    >
                                        {complaint.status}
                                    </span>
                                    {complaint.is_overdue && (
                                        <span className="viewcomplaint-overdue-badge">
                                            Overdue
                                        </span>
                                    )}
                                </div>
                                <h2>{complaint.subject}</h2>
                                <p className="viewcomplaint-submitted-meta">
                                    Submitted on {formatDateTime(complaint.created_at, "—")} • Last updated{" "}
                                    {formatDateTime(complaint.updated_at, "—")}
                                </p>
                            </div>
                        </section>

                        <div className="viewcomplaint-grid">
                            <div className="viewcomplaint-col-main">
                                <section className="viewcomplaint-card">
                                    <div className="viewcomplaint-card-header">
                                        <h3>Complaint Information</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            Recorded issue summary & supporting proof
                                        </span>
                                    </div>
                                    <p className="viewcomplaint-description-text">
                                        {complaint.description}
                                    </p>

                                    <div className="viewcomplaint-meta-grid">
                                        <div className="viewcomplaint-meta-item">
                                            <span>Complaint Code</span>
                                            <strong>{complaint.complaint_code}</strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>Category</span>
                                            <strong>{complaint.category}</strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>Submitted Date</span>
                                            <strong>{formatDateTime(complaint.created_at, "—")}</strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>Last Updated</span>
                                            <strong>{formatDateTime(complaint.updated_at, "—")}</strong>
                                        </div>
                                    </div>

                                    {attachmentUrl && (
                                        <div className="viewcomplaint-attachment-box">
                                            <div className="viewcomplaint-attachment-head">
                                                <strong>Supporting Attachment</strong>
                                                <a
                                                    href={attachmentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="viewcomplaint-attachment-link"
                                                >
                                                    Open Full Attachment
                                                </a>
                                            </div>
                                            {isImageAttachment(complaint.attachment) && !attachmentFailed ? (
                                                <a
                                                    href={attachmentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="viewcomplaint-attachment-thumb-wrap"
                                                >
                                                    <img
                                                        src={attachmentUrl}
                                                        alt="Complaint attachment"
                                                        className="viewcomplaint-attachment-thumb"
                                                        onError={() => setAttachmentFailed(true)}
                                                    />
                                                </a>
                                            ) : (
                                                <div className="viewcomplaint-attachment-file-chip">
                                                    <span>
                                                        {isPdfAttachment(complaint.attachment)
                                                            ? "PDF Document Attached"
                                                            : "Attachment Available"}
                                                    </span>
                                                    <a
                                                        href={attachmentUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                    >
                                                        View File
                                                    </a>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </section>

                                <section className="viewcomplaint-card">
                                    <div className="viewcomplaint-card-header">
                                        <h3>Assigned Maintenance Staff</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            Technician assigned to resolve your request
                                        </span>
                                    </div>

                                    {complaint.assigned_staff_id || complaint.assigned_staff_name ? (
                                        <div className="viewcomplaint-staff-panel">
                                            <div className="viewcomplaint-person-row">
                                                <AvatarBadge
                                                    photo={complaint.assigned_staff_photo}
                                                    folder="staff"
                                                    name={complaint.assigned_staff_name}
                                                    fallback="ST"
                                                    sizeClass="size-lg"
                                                />
                                                <div className="viewcomplaint-person-info">
                                                    <h4>{complaint.assigned_staff_name}</h4>
                                                    <p>
                                                        {complaint.assigned_staff_role || "Maintenance Staff"}
                                                        {complaint.assigned_staff_code
                                                            ? ` • ${complaint.assigned_staff_code}`
                                                            : ""}
                                                    </p>
                                                    <span className="viewcomplaint-phone-line">
                                                        {complaint.assigned_staff_mobile || "Phone not listed"}
                                                    </span>
                                                </div>
                                                {complaint.assigned_staff_mobile && (
                                                    <a
                                                        href={`tel:${String(
                                                            complaint.assigned_staff_mobile
                                                        ).replace(/\s+/g, "")}`}
                                                        className="viewcomplaint-call-btn"
                                                    >
                                                        Call Staff
                                                    </a>
                                                )}
                                            </div>

                                            <div className="viewcomplaint-meta-grid">
                                                <div className="viewcomplaint-meta-item">
                                                    <span>Assigned At</span>
                                                    <strong>
                                                        {formatDateTime(complaint.assigned_at, "Pending")}
                                                    </strong>
                                                </div>
                                                <div className="viewcomplaint-meta-item">
                                                    <span>Expected Resolution</span>
                                                    <strong>
                                                        {complaint.expected_resolution_at
                                                            ? formatDateTime(
                                                                  complaint.expected_resolution_at,
                                                                  "Not Set"
                                                              )
                                                            : "Expected resolution time will be updated by the assigned staff."}
                                                    </strong>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="viewcomplaint-empty-notice">
                                            <strong>
                                                Your complaint has been submitted and is awaiting staff
                                                assignment.
                                            </strong>
                                            <p>
                                                Expected resolution time will be updated by the assigned
                                                staff.
                                            </p>
                                        </div>
                                    )}
                                </section>

                                <section className="viewcomplaint-card">
                                    <div className="viewcomplaint-card-header">
                                        <h3>Student & Backup Contact</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            Original complainant and masked backup contact for room access
                                        </span>
                                    </div>

                                    <div className="viewcomplaint-people-split">
                                        <div className="viewcomplaint-person-box">
                                            <span className="viewcomplaint-person-tag">Original Student</span>
                                            <div className="viewcomplaint-person-row compact">
                                                <AvatarBadge
                                                    photo={complaint.student_photo}
                                                    folder="students"
                                                    name={complaint.student_name}
                                                    fallback="S"
                                                />
                                                <div className="viewcomplaint-person-info">
                                                    <h4>{complaint.student_name || "Student"}</h4>
                                                    <p>
                                                        {complaint.room_no
                                                            ? `Room ${complaint.room_no}`
                                                            : "Room Pending"}
                                                        {complaint.block ? ` • Block ${complaint.block}` : ""}
                                                        {complaint.hostel ? ` • ${complaint.hostel}` : ""}
                                                    </p>
                                                    <span>{complaint.student_mobile || "—"}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="viewcomplaint-person-box">
                                            <span className="viewcomplaint-person-tag backup">
                                                Backup Student
                                            </span>
                                            {complaint.backup_student_id || complaint.backup_student_name ? (
                                                <div className="viewcomplaint-person-row compact">
                                                    <AvatarBadge
                                                        photo={complaint.backup_student_photo}
                                                        folder="students"
                                                        name={complaint.backup_student_name}
                                                        fallback="B"
                                                    />
                                                    <div className="viewcomplaint-person-info">
                                                        <h4>{complaint.backup_student_name}</h4>
                                                        <p>
                                                            {complaint.backup_student_room_no
                                                                ? `Room ${complaint.backup_student_room_no}`
                                                                : "Room Not Set"}
                                                            {complaint.backup_student_block
                                                                ? ` • Block ${complaint.backup_student_block}`
                                                                : ""}
                                                        </p>
                                                        <span>
                                                            {complaint.backup_student_mobile_masked || "—"}
                                                        </span>
                                                        <span className="viewcomplaint-masked-email">
                                                            {complaint.backup_student_email_masked || "—"}
                                                        </span>
                                                    </div>
                                                </div>
                                            ) : (
                                                <p className="viewcomplaint-muted-copy">
                                                    No backup student recorded.
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </section>

                                <section className="viewcomplaint-card">
                                    <div className="viewcomplaint-card-header">
                                        <h3>Resolution & OTP Confirmation</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            Verification trail before official complaint closure
                                        </span>
                                    </div>

                                    <div className="viewcomplaint-resolution-note">
                                        <span>Staff Resolution Remarks</span>
                                        <p>
                                            {complaint.resolution_note ||
                                                "No resolution remarks added yet."}
                                        </p>
                                    </div>

                                    <div className="viewcomplaint-meta-grid">
                                        <div className="viewcomplaint-meta-item">
                                            <span>Resolution Marked At</span>
                                            <strong>
                                                {formatDateTime(complaint.resolution_marked_at, "Pending")}
                                            </strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>OTP Recipient</span>
                                            <strong>{complaint.otp_recipient_type || "Not Dispatched"}</strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>OTP Email</span>
                                            <strong>{complaint.otp_email_masked || "—"}</strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>OTP Verified</span>
                                            <strong>
                                                {complaint.otp_verified === "Yes" ? "Yes" : "No"}
                                            </strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>OTP Verified At</span>
                                            <strong>
                                                {formatDateTime(complaint.otp_verified_at, "Pending")}
                                            </strong>
                                        </div>
                                        <div className="viewcomplaint-meta-item">
                                            <span>Closed At</span>
                                            <strong>{formatDateTime(complaint.closed_at, "Pending")}</strong>
                                        </div>
                                    </div>
                                </section>

                                <section
                                    className="viewcomplaint-card viewcomplaint-rating-card"
                                    ref={ratingSectionRef}
                                >
                                    <div className="viewcomplaint-card-header">
                                        <h3>Service Rating & Feedback</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            Available only to the original complainant after OTP-verified closure
                                        </span>
                                    </div>

                                    {complaint.rating !== null && complaint.rating !== undefined ? (
                                        <div className="viewcomplaint-rated-summary">
                                            <div className="viewcomplaint-stars-display" aria-label={`Rated ${complaint.rating} out of 5`}>
                                                {[1, 2, 3, 4, 5].map((star) => (
                                                    <span
                                                        key={star}
                                                        className={
                                                            star <= Number(complaint.rating)
                                                                ? "viewcomplaint-star filled"
                                                                : "viewcomplaint-star"
                                                        }
                                                    >
                                                        ★
                                                    </span>
                                                ))}
                                                <strong className="viewcomplaint-rating-badge-text">
                                                    {RATING_LABELS[complaint.rating] || `${complaint.rating}/5`}
                                                </strong>
                                            </div>
                                            {complaint.rating_feedback && (
                                                <p className="viewcomplaint-feedback-quote">
                                                    “{complaint.rating_feedback}”
                                                </p>
                                            )}
                                            <span className="viewcomplaint-rated-timestamp">
                                                Submitted on {formatDateTime(complaint.rated_at, "Recorded")}
                                            </span>
                                        </div>
                                    ) : complaint.can_rate ? (
                                        <form className="viewcomplaint-rating-form" onSubmit={handleSubmitRating}>
                                            <p className="viewcomplaint-rating-prompt">
                                                Rate the maintenance service delivered for this complaint:
                                            </p>

                                            <div
                                                className="viewcomplaint-star-picker"
                                                role="radiogroup"
                                                aria-label="Service rating"
                                            >
                                                {[1, 2, 3, 4, 5].map((star) => {
                                                    const active = star <= activePreviewStar;
                                                    return (
                                                        <button
                                                            key={star}
                                                            type="button"
                                                            className={`viewcomplaint-star-btn ${
                                                                active ? "active" : ""
                                                            }`}
                                                            onClick={() => {
                                                                setSelectedRating(star);
                                                                setRatingError("");
                                                            }}
                                                            onMouseEnter={() => setHoverRating(star)}
                                                            onMouseLeave={() => setHoverRating(0)}
                                                            aria-label={RATING_LABELS[star]}
                                                            aria-checked={selectedRating === star}
                                                            role="radio"
                                                        >
                                                            ★
                                                        </button>
                                                    );
                                                })}
                                                <span className="viewcomplaint-rating-selection-label">
                                                    {activePreviewStar
                                                        ? RATING_LABELS[activePreviewStar]
                                                        : "Select 1 to 5 stars"}
                                                </span>
                                            </div>

                                            <label className="viewcomplaint-feedback-label" htmlFor="viewcomplaint-feedback-input">
                                                Optional Feedback ({feedbackText.length}/1000)
                                            </label>
                                            <textarea
                                                id="viewcomplaint-feedback-input"
                                                rows={3}
                                                maxLength={1000}
                                                value={feedbackText}
                                                onChange={(e) => setFeedbackText(e.target.value)}
                                                placeholder="Share feedback on timeliness, quality of repair, and staff professionalism..."
                                            />

                                            {ratingError && (
                                                <div className="viewcomplaint-inline-alert error" role="alert">
                                                    {ratingError}
                                                </div>
                                            )}
                                            {ratingSuccess && (
                                                <div className="viewcomplaint-inline-alert success" role="status">
                                                    {ratingSuccess}
                                                </div>
                                            )}

                                            <div className="viewcomplaint-rating-actions">
                                                <button
                                                    type="submit"
                                                    className="viewcomplaint-btn viewcomplaint-btn-primary"
                                                    disabled={submittingRating}
                                                >
                                                    {submittingRating ? "Submitting Rating..." : "Submit Rating"}
                                                </button>
                                            </div>
                                        </form>
                                    ) : (
                                        <div className="viewcomplaint-empty-notice">
                                            <strong>Rating Not Available Yet</strong>
                                            <p>
                                                Rating unlocks once your complaint is resolved, OTP-verified,
                                                and officially closed.
                                            </p>
                                        </div>
                                    )}
                                </section>
                            </div>

                            <aside className="viewcomplaint-col-side">
                                <section className="viewcomplaint-card viewcomplaint-timeline-card">
                                    <div className="viewcomplaint-card-header">
                                        <h3>Progress Timeline</h3>
                                        <span className="viewcomplaint-card-subtitle">
                                            8-stage verified workflow
                                        </span>
                                    </div>

                                    <ol className="viewcomplaint-timeline">
                                        {timelineStages.map((stage) => (
                                            <li
                                                key={stage.key}
                                                className={`viewcomplaint-timeline-item state-${stage.state}`}
                                            >
                                                <div className="viewcomplaint-timeline-marker">
                                                    {stage.state === "completed" ? "✓" : stage.step}
                                                </div>
                                                <div className="viewcomplaint-timeline-body">
                                                    <div className="viewcomplaint-timeline-head">
                                                        <strong>{stage.title}</strong>
                                                        <span className={`viewcomplaint-stage-pill state-${stage.state}`}>
                                                            {stage.state === "completed"
                                                                ? "Completed"
                                                                : stage.state === "current"
                                                                    ? "Current"
                                                                    : "Pending"}
                                                        </span>
                                                    </div>
                                                    <p>{stage.subtitle}</p>
                                                    <span className="viewcomplaint-timeline-time">
                                                        {stage.timestamp}
                                                    </span>
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                </section>
                            </aside>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}

export default ViewComplaint;
