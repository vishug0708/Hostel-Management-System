import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import "./ViewComplaint.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const POLL_INTERVAL_MS = 15000;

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

function resolveShortComplaintNumber(complaintsList, complaintId) {
    if (!Array.isArray(complaintsList) || !complaintsList.length) return "";
    const sortedAsc = [...complaintsList].sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return Number(a.id) - Number(b.id);
    });
    const idx = sortedAsc.findIndex((item) => Number(item.id) === Number(complaintId));
    if (idx < 0) return "";
    return `CMP-${String(idx + 1).padStart(3, "0")}`;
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
    const [shortComplaintNo, setShortComplaintNo] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [errorStatus, setErrorStatus] = useState(0);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [attachmentFailed, setAttachmentFailed] = useState(false);

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);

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

    const fetchComplaintDetail = useCallback(async () => {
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
            const [detailRes, listRes, profileRes] = await Promise.all([
                fetch(`${API_URL}/api/student/complaints/${id}`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }),
                fetch(`${API_URL}/api/student/complaints`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }).catch(() => null),
                fetch(`${API_URL}/api/student/complaints/profile`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                }).catch(() => null)
            ]);

            if (
                detailRes.status === 401 ||
                (detailRes.status === 403 && !detailRes.headers.get("content-type")?.includes("application/json"))
            ) {
                logout();
                return;
            }

            const detailData = await parseJsonSafe(detailRes);

            if (!detailRes.ok) {
                setErrorStatus(detailRes.status);
                throw new Error(detailData.message || "Unable to load complaint details.");
            }

            if (listRes && listRes.ok) {
                try {
                    const listData = await parseJsonSafe(listRes);
                    if (listData?.complaints) {
                        const resolvedShort = resolveShortComplaintNumber(listData.complaints, id);
                        if (resolvedShort) setShortComplaintNo(resolvedShort);
                    }
                } catch {
                    // Fallback cleanly to stored complaint_code
                }
            }

            if (profileRes && profileRes.ok) {
                try {
                    const profileData = await parseJsonSafe(profileRes);
                    if (profileData?.student) {
                        setStudent(profileData.student);
                        setStudentPhotoError(false);
                    }
                } catch {
                    // Keep existing student state
                }
            }

            setComplaint(detailData.complaint || null);
            setAttachmentFailed(false);
            setError("");
            setErrorStatus(0);
        } catch (err) {
            if (err.name === "AbortError") return;
            setError(err.message || "Unable to load complaint details.");
        } finally {
            inFlightRef.current = false;
            setLoading(false);
        }
    }, [id, logout, navigate, parseJsonSafe]);

    useEffect(() => {
        const initTimer = setTimeout(() => {
            fetchComplaintDetail();
        }, 0);

        let intervalId = null;

        const startPolling = () => {
            if (intervalId) return;
            intervalId = setInterval(() => {
                if (document.visibilityState === "visible") {
                    fetchComplaintDetail();
                }
            }, POLL_INTERVAL_MS);
        };

        const stopPolling = () => {
            if (intervalId) {
                clearInterval(intervalId);
                intervalId = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintDetail();
                startPolling();
            } else {
                stopPolling();
            }
        };

        const handleWindowFocus = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintDetail();
            }
        };

        if (document.visibilityState === "visible") {
            startPolling();
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("focus", handleWindowFocus);

        return () => {
            clearTimeout(initTimer);
            stopPolling();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("focus", handleWindowFocus);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchComplaintDetail]);

    const studentPhotoUrl =
        !studentPhotoError && student?.photo
            ? resolveUploadUrl(student.photo, "students")
            : "";

    const attachmentUrl = complaint?.attachment
        ? resolveUploadUrl(complaint.attachment, "complaints")
        : "";

    const displayComplaintNo = shortComplaintNo || complaint?.complaint_code || `#${id}`;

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
                            Live assignment, resolution remarks, and OTP verification status
                        </p>
                    </div>

                    <div className="viewcomplaint-topbar-actions">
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
                                    onClick={fetchComplaintDetail}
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
                            <div className="viewcomplaint-badges-row">
                                <span className="viewcomplaint-code-badge">
                                    {displayComplaintNo}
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
                        </section>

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
                                    <span>Complaint No.</span>
                                    <strong>{displayComplaintNo}</strong>
                                </div>
                                <div className="viewcomplaint-meta-item">
                                    <span>Reference Code</span>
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
                                <h3>Original and Backup Student Details</h3>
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
                    </div>
                )}
            </main>
        </div>
    );
}

export default ViewComplaint;
