import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import "./ComplaintDetail.css";

const API_URL = API_ORIGIN;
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

function formatDateTimeIST(value, emptyLabel = "Pending") {
    if (!value) return emptyLabel;
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return String(value);
    return parsed.toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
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
        timeZone: "Asia/Kolkata",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}

function toIstDateAndTimeParts(value) {
    if (!value) return { date: "", time: "" };
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return { date: "", time: "" };
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false
    }).formatToParts(parsed);
    const get = (t) => parts.find((p) => p.type === t)?.value || "";
    const hour = get("hour") === "24" ? "00" : get("hour");
    return {
        date: `${get("year")}-${get("month")}-${get("day")}`,
        time: `${hour}:${get("minute")}`
    };
}

function formatMmSs(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function getStatusClass(status) {
    return String(status || "Assigned")
        .toLowerCase()
        .replace(/\s+/g, "-");
}

function isImageAttachment(value) {
    return /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(value || ""));
}

function buildTimelineStages(complaint) {
    if (!complaint) return [];

    const status = complaint.status || "Assigned";
    const statusRank = {
        Submitted: 1,
        Assigned: 2,
        "In Progress": 4,
        "Resolution Pending": 5,
        "OTP Verification": 6,
        Closed: 8
    };
    const rank = statusRank[status] || 2;
    const hasExpected = Boolean(complaint.expected_resolution_at);
    const workStarted = rank >= 4;
    const resMarked = Boolean(complaint.resolution_marked_at || rank >= 5);
    const otpVerified = String(complaint.otp_verified || "").toLowerCase() === "yes";
    const isClosed = status === "Closed" && Boolean(complaint.closed_at);
    const isRated = complaint.rating !== null && complaint.rating !== undefined;

    return [
        {
            key: "submitted",
            step: 1,
            title: "Complaint Submitted",
            subtitle: "Submitted by student",
            timestamp: formatDateTimeIST(complaint.created_at, "Recorded"),
            state: "completed"
        },
        {
            key: "assigned",
            step: 2,
            title: "Staff Assigned",
            subtitle: complaint.assigned_staff_name
                ? `${complaint.assigned_staff_name} (${complaint.assigned_staff_role || "Staff"})`
                : "Assigned",
            timestamp: formatDateTimeIST(complaint.assigned_at || complaint.created_at, "Assigned"),
            state: "completed"
        },
        {
            key: "expected",
            step: 3,
            title: "Expected Resolution Set",
            subtitle: hasExpected
                ? "Deadline communicated to student & monitoring desks"
                : "Required before starting work",
            timestamp: formatDateTimeIST(complaint.expected_resolution_at, "Pending"),
            state: hasExpected ? "completed" : status === "Assigned" ? "current" : "pending"
        },
        {
            key: "in_progress",
            step: 4,
            title: "Work In Progress",
            subtitle: workStarted ? "Repair work active" : "Click Start Work once deadline is set",
            timestamp: workStarted
                ? status === "In Progress"
                    ? formatDateTimeIST(complaint.updated_at, "In Progress")
                    : "Completed"
                : "Pending",
            state: rank > 4 ? "completed" : rank === 4 ? "current" : "pending"
        },
        {
            key: "resolution_marked",
            step: 5,
            title: "Resolution Marked",
            subtitle: complaint.resolution_note
                ? complaint.resolution_note
                : "Mandatory resolution summary required",
            timestamp: formatDateTimeIST(complaint.resolution_marked_at, "Pending"),
            state: resMarked ? (rank === 5 && !otpVerified ? "current" : "completed") : "pending"
        },
        {
            key: "otp_sent",
            step: 6,
            title: "OTP Verification",
            subtitle: complaint.otp_email_masked
                ? `Sent to ${complaint.otp_recipient_type || "Student"} (${complaint.otp_email_masked})`
                : "Select Original or Backup student recipient",
            timestamp:
                otpVerified || isClosed
                    ? "Completed"
                    : status === "OTP Verification"
                        ? "Awaiting 6-digit OTP"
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
            step: 7,
            title: "OTP Verified",
            subtitle: otpVerified ? "Recipient OTP confirmed" : "Pending student confirmation",
            timestamp: formatDateTimeIST(complaint.otp_verified_at, "Pending"),
            state: otpVerified ? "completed" : "pending"
        },
        {
            key: "closed",
            step: 8,
            title: "Complaint Closed",
            subtitle: isClosed
                ? "Closed & rating email sent to original student"
                : otpVerified
                    ? "Ready — click Close Complaint"
                    : "Closes after OTP verification",
            timestamp: formatDateTimeIST(complaint.closed_at, "Pending"),
            state: isClosed ? "completed" : otpVerified ? "current" : "pending"
        },
        {
            key: "rated",
            step: 9,
            title: "Student Rating Submitted",
            subtitle: isRated
                ? `${complaint.rating} / 5 stars recorded`
                : isClosed
                    ? "Awaiting original student rating"
                    : "Available after closure",
            timestamp: formatDateTimeIST(complaint.rated_at, "Pending"),
            state: isRated ? "completed" : isClosed ? "current" : "pending"
        }
    ];
}

function AvatarBadge({ photo, folder, name, fallback = "S", sizeClass = "" }) {
    const [failed, setFailed] = useState(false);
    const src = !failed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className={`staffcomplaintdetail-avatar ${sizeClass}`.trim()}>
            {src ? (
                <img src={src} alt={name || "Avatar"} onError={() => setFailed(true)} />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function ComplaintDetail() {
    const navigate = useNavigate();
    const { id } = useParams();

    const [staff, setStaff] = useState(() => {
        try {
            const saved = sessionStorage.getItem("staff") || localStorage.getItem("staff");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [errorStatus, setErrorStatus] = useState(0);
    const [actionMessage, setActionMessage] = useState("");
    const [actionError, setActionError] = useState("");
    const [busyAction, setBusyAction] = useState(false);
    const [lastUpdated, setLastUpdated] = useState("");
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [staffPhotoFailed, setStaffPhotoFailed] = useState(false);
    const [attachmentFailed, setAttachmentFailed] = useState(false);

    // Preserved form inputs during 15-second polling
    const [expectedDateInput, setExpectedDateInput] = useState("");
    const [expectedTimeInput, setExpectedTimeInput] = useState("");
    const [resolutionNoteInput, setResolutionNoteInput] = useState("");
    const [recipientType, setRecipientType] = useState("Student");
    const [showRecipientChange, setShowRecipientChange] = useState(false);
    const [otpInput, setOtpInput] = useState("");

    // Live UI countdowns (server enforces true authority)
    const [otpExpiryCountdown, setOtpExpiryCountdown] = useState(0);
    const [otpCooldownCountdown, setOtpCooldownCountdown] = useState(0);

    // Confirmation dialog state ("resolve" | "close" | null)
    const [confirmModal, setConfirmModal] = useState(null);

    const expectedDirtyRef = useRef(false);
    const noteDirtyRef = useRef(false);
    const recipientDirtyRef = useRef(false);
    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);

    const getToken = () => {
        const staffId = sessionStorage.getItem("currentStaffId");
        return (
            (staffId && sessionStorage.getItem(`staffToken_${staffId}`)) ||
            sessionStorage.getItem("staffToken") ||
            localStorage.getItem("staffToken") ||
            ""
        );
    };

    const logout = useCallback(() => {
        const staffId = sessionStorage.getItem("currentStaffId");
        if (staffId) {
            sessionStorage.removeItem(`staffToken_${staffId}`);
            sessionStorage.removeItem(`staff_${staffId}`);
            sessionStorage.removeItem(`staffPhoto_${staffId}`);
        }
        ["currentStaffId", "staffToken", "token", "staff", "staffPhoto"].forEach((k) => {
            sessionStorage.removeItem(k);
            localStorage.removeItem(k);
        });
        setMobileMenuOpen(false);
        navigate("/staff/login", { replace: true });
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
            navigate("/staff/login", { replace: true });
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

            const response = await fetch(`${API_URL}/api/staff/complaints/${id}`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` },
                signal: controller.signal
            });

            if (response.status === 401) {
                logout();
                return;
            }

            const data = await parseJsonSafe(response);
            if (!response.ok || !data.success) {
                setErrorStatus(response.status);
                throw new Error(data.message || `Failed to load complaint (HTTP ${response.status}).`);
            }

            const c = data.complaint;
            if (data.staff) {
                setStaff(data.staff);
                setStaffPhotoFailed(false);
            }

            setComplaint(c);
            setAttachmentFailed(false);
            setOtpExpiryCountdown(Number(c.otp_seconds_remaining || 0));
            setOtpCooldownCountdown(Number(c.otp_cooldown_seconds || 0));

            if (!expectedDirtyRef.current) {
                const { date, time } = toIstDateAndTimeParts(c.expected_resolution_at);
                setExpectedDateInput(date);
                setExpectedTimeInput(time);
            }

            if (!noteDirtyRef.current) {
                setResolutionNoteInput(c.resolution_note || "");
            }

            if (!recipientDirtyRef.current) {
                if (c.otp_recipient_type) {
                    setRecipientType(c.otp_recipient_type);
                } else if (c.student_email) {
                    setRecipientType("Student");
                } else if (c.backup_student_email) {
                    setRecipientType("Backup Student");
                }
            }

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

        const handleFocusOrVisibility = () => {
            if (document.visibilityState === "visible") {
                fetchComplaintDetail({ background: true });
            }
        };

        document.addEventListener("visibilitychange", handleFocusOrVisibility);
        window.addEventListener("focus", handleFocusOrVisibility);

        return () => {
            clearTimeout(initTimer);
            clearInterval(intervalId);
            document.removeEventListener("visibilitychange", handleFocusOrVisibility);
            window.removeEventListener("focus", handleFocusOrVisibility);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchComplaintDetail]);

    useEffect(() => {
        if (otpExpiryCountdown <= 0 && otpCooldownCountdown <= 0) return undefined;
        const timer = setInterval(() => {
            setOtpExpiryCountdown((prev) => (prev > 0 ? prev - 1 : 0));
            setOtpCooldownCountdown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [otpExpiryCountdown, otpCooldownCountdown]);

    const sendApiAction = async (path, method, bodyObj = null) => {
        const token = getToken();
        if (!token) {
            logout();
            return null;
        }

        const response = await fetch(`${API_URL}/api/staff/complaints/${id}${path}`, {
            method,
            headers: {
                Authorization: `Bearer ${token}`,
                ...(bodyObj ? { "Content-Type": "application/json" } : {})
            },
            ...(bodyObj ? { body: JSON.stringify(bodyObj) } : {})
        });

        if (response.status === 401) {
            logout();
            return null;
        }

        const data = await parseJsonSafe(response);
        if (!response.ok || !data.success) {
            const err = new Error(data.message || `Action failed (HTTP ${response.status}).`);
            err.retryAfter = data.retry_after;
            throw err;
        }
        return data;
    };

    const handleSaveExpectedResolution = async (e) => {
        e.preventDefault();
        setActionError("");
        setActionMessage("");

        if (!expectedDateInput || !expectedTimeInput) {
            setActionError("Both expected resolution date and time are required.");
            return;
        }

        const testInstant = new Date(`${expectedDateInput}T${expectedTimeInput}:00+05:30`);
        if (Number.isNaN(testInstant.getTime()) || testInstant.getTime() <= Date.now()) {
            setActionError("Expected resolution date and time must be in the future.");
            return;
        }

        try {
            setBusyAction(true);
            const data = await sendApiAction("/expected-resolution", "PATCH", {
                date: expectedDateInput,
                time: expectedTimeInput
            });
            if (!data) return;
            expectedDirtyRef.current = false;
            setActionMessage(data.message || "Expected resolution deadline saved.");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleStartWork = async () => {
        setActionError("");
        setActionMessage("");

        if (!complaint?.expected_resolution_at) {
            setActionError("Save an expected resolution date and time before starting work.");
            return;
        }

        try {
            setBusyAction(true);
            const data = await sendApiAction("/start-work", "PATCH");
            if (!data) return;
            setActionMessage(data.message || "Complaint moved to In Progress.");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const openResolveConfirm = (e) => {
        e.preventDefault();
        setActionError("");
        setActionMessage("");
        if (!resolutionNoteInput.trim() || resolutionNoteInput.trim().length < 5) {
            setActionError("Please enter a clear resolution note (at least 5 characters).");
            return;
        }
        setConfirmModal("resolve");
    };

    const executeMarkResolved = async () => {
        setConfirmModal(null);
        setActionError("");
        setActionMessage("");

        try {
            setBusyAction(true);
            const data = await sendApiAction("/mark-resolved", "PATCH", {
                resolution_note: resolutionNoteInput.trim()
            });
            if (!data) return;
            noteDirtyRef.current = false;
            setActionMessage(data.message || "Resolution marked completed.");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleSendOtp = async (isResend = false) => {
        setActionError("");
        setActionMessage("");

        const selectedEmail =
            recipientType === "Student"
                ? complaint?.student_email
                : complaint?.backup_student_email;

        if (!selectedEmail) {
            setActionError(
                `${recipientType} does not have a registered email address on record.`
            );
            return;
        }

        try {
            setBusyAction(true);
            const data = await sendApiAction(
                isResend ? "/resend-otp" : "/send-otp",
                "POST",
                { recipient_type: recipientType }
            );
            if (!data) return;
            recipientDirtyRef.current = false;
            setShowRecipientChange(false);
            setOtpInput("");
            setOtpExpiryCountdown(Number(data.expires_in_seconds || 300));
            setOtpCooldownCountdown(Number(data.cooldown_seconds || 60));
            setActionMessage(data.message || "Verification OTP sent.");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            if (err.retryAfter) {
                setOtpCooldownCountdown(Number(err.retryAfter));
            }
            setActionError(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const handleVerifyOtp = async (e) => {
        e.preventDefault();
        setActionError("");
        setActionMessage("");

        if (!/^\d{6}$/.test(otpInput.trim())) {
            setActionError("Enter the 6-digit numeric OTP sent to the recipient.");
            return;
        }

        try {
            setBusyAction(true);
            const data = await sendApiAction("/verify-otp", "POST", {
                otp: otpInput.trim()
            });
            if (!data) return;
            setOtpInput("");
            setShowRecipientChange(false);
            setActionMessage(data.message || "OTP verified successfully.");
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setActionError(err.message);
            await fetchComplaintDetail({ background: true });
        } finally {
            setBusyAction(false);
        }
    };

    const executeCloseComplaint = async () => {
        setConfirmModal(null);
        setActionError("");
        setActionMessage("");

        try {
            setBusyAction(true);
            const data = await sendApiAction("/close", "POST");
            if (!data) return;
            setActionMessage(
                data.warning || data.message || "Complaint closed successfully."
            );
            await fetchComplaintDetail({ background: true });
        } catch (err) {
            setActionError(err.message);
        } finally {
            setBusyAction(false);
        }
    };

    const timelineStages = useMemo(() => buildTimelineStages(complaint), [complaint]);

    const staffPhotoUrl =
        !staffPhotoFailed && staff?.photo ? resolveUploadUrl(staff.photo, "staff") : "";

    const attachmentUrl = complaint?.attachment
        ? resolveUploadUrl(complaint.attachment, "complaints")
        : "";

    const otpVerified =
        String(complaint?.otp_verified || "").toLowerCase() === "yes";
    const isClosed = complaint?.status === "Closed";
    const canEditDeadline =
        complaint &&
        !isClosed &&
        (["Assigned", "In Progress"].includes(complaint.status) ||
            (complaint.status === "Resolution Pending" && !complaint.expected_resolution_at));
    const canMarkResolution =
        complaint &&
        ["In Progress", "Resolution Pending"].includes(complaint.status) &&
        !otpVerified;

    const neitherRecipientHasEmail =
        complaint &&
        !String(complaint.student_email || "").trim() &&
        !String(complaint.backup_student_email || "").trim();

    return (
        <div className="staffcomplaintdetail-page">
            <aside className={`staffcomplaintdetail-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="staffcomplaintdetail-brand">
                    <div className="staffcomplaintdetail-brand-icon">🏠</div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Staff Panel</span>
                    </div>
                </div>

                <nav className="staffcomplaintdetail-nav">
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/dashboard");
                        }}
                    >
                        <span>📊</span>Dashboard
                    </button>
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/profile");
                        }}
                    >
                        <span>👤</span>My Profile
                    </button>
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/attendance");
                        }}
                    >
                        <span>📅</span>Attendance
                    </button>
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item active"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/complaints");
                        }}
                    >
                        <span>📝</span>Complaints
                    </button>
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/announcements");
                        }}
                    >
                        <span>📢</span>Announcements
                    </button>
                    <button
                        type="button"
                        className="staffcomplaintdetail-nav-item"
                        onClick={() => {
                            setMobileMenuOpen(false);
                            navigate("/staff/change-password");
                        }}
                    >
                        <span>🔐</span>Change Password
                    </button>
                </nav>

                <button type="button" className="staffcomplaintdetail-logout" onClick={logout}>
                    <span>🚪</span>Logout
                </button>
            </aside>

            {mobileMenuOpen && (
                <div
                    className="staffcomplaintdetail-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                />
            )}

            <main className="staffcomplaintdetail-main">
                <header className="staffcomplaintdetail-mobile-header">
                    <button
                        type="button"
                        className="staffcomplaintdetail-hamburger"
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open menu"
                    >
                        ☰
                    </button>
                    <div className="staffcomplaintdetail-mobile-brand">
                        <strong>Hostel</strong>
                        <span>Staff Panel</span>
                    </div>
                    <button
                        type="button"
                        className="staffcomplaintdetail-header-avatar"
                        onClick={() => navigate("/staff/profile")}
                        aria-label="Staff Profile"
                    >
                        {staffPhotoUrl ? (
                            <img
                                src={staffPhotoUrl}
                                alt={staff?.name || "Staff"}
                                onError={() => setStaffPhotoFailed(true)}
                            />
                        ) : (
                            <span>{getInitials(staff?.name, "ST")}</span>
                        )}
                    </button>
                </header>

                <header className="staffcomplaintdetail-header">
                    <div className="staffcomplaintdetail-header-left">
                        <button
                            type="button"
                            className="staffcomplaintdetail-back-btn"
                            onClick={() => navigate("/staff/complaints")}
                        >
                            ← Back
                        </button>
                        <div>
                            <span className="staffcomplaintdetail-eyebrow">
                                STAFF COMPLAINT RESOLUTION WORKFLOW
                            </span>
                            <h1>{complaint ? complaint.subject : "Complaint Details"}</h1>
                            <p>
                                {complaint
                                    ? `${complaint.complaint_code} • ${complaint.category}`
                                    : `Complaint #${id}`}
                            </p>
                        </div>
                    </div>

                    <div className="staffcomplaintdetail-header-right">
                        {lastUpdated && (
                            <span className="staffcomplaintdetail-last-updated">
                                Updated {formatTimeOnly(lastUpdated)}
                            </span>
                        )}
                        <button
                            type="button"
                            className="staffcomplaintdetail-btn secondary"
                            onClick={() => fetchComplaintDetail({ background: true })}
                            disabled={isRefreshing}
                        >
                            {isRefreshing ? "Refreshing..." : "Refresh"}
                        </button>
                        {complaint && (
                            <span
                                className={`staffcomplaintdetail-status-badge status-${getStatusClass(
                                    complaint.status
                                )}`}
                            >
                                {complaint.status}
                            </span>
                        )}
                        {complaint?.is_overdue && (
                            <span className="staffcomplaintdetail-overdue-badge">Overdue</span>
                        )}
                    </div>
                </header>

                <div className="staffcomplaintdetail-body">
                    {error && (
                        <div className="staffcomplaintdetail-alert error" role="alert">
                            <div>
                                <strong>
                                    {errorStatus === 403
                                        ? "Unauthorized Access"
                                        : errorStatus === 404
                                            ? "Complaint Unavailable"
                                            : "Failed to Load Complaint"}
                                </strong>
                                <p>{error}</p>
                            </div>
                            <div className="staffcomplaintdetail-alert-actions">
                                {errorStatus !== 403 && errorStatus !== 404 && (
                                    <button
                                        type="button"
                                        className="staffcomplaintdetail-btn secondary"
                                        onClick={() => fetchComplaintDetail({ background: false })}
                                    >
                                        Try Again
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="staffcomplaintdetail-btn primary"
                                    onClick={() => navigate("/staff/complaints")}
                                >
                                    Back to Complaints
                                </button>
                            </div>
                        </div>
                    )}

                    {actionError && (
                        <div className="staffcomplaintdetail-alert error" role="alert">
                            <p>{actionError}</p>
                        </div>
                    )}

                    {actionMessage && (
                        <div className="staffcomplaintdetail-alert success" role="status">
                            <p>{actionMessage}</p>
                        </div>
                    )}

                    {loading && !complaint && (
                        <div className="staffcomplaintdetail-loading-card">
                            <div className="staffcomplaintdetail-spinner" />
                            <p>Loading assigned complaint details...</p>
                        </div>
                    )}

                    {!loading && complaint && (
                        <div className="staffcomplaintdetail-layout">
                            <div className="staffcomplaintdetail-col-main">
                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>A. Complaint Information</h2>
                                    </div>
                                    <div className="staffcomplaintdetail-meta-grid">
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Complaint Code</span>
                                            <strong>{complaint.complaint_code}</strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Category</span>
                                            <strong>{complaint.category}</strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Submitted (IST)</span>
                                            <strong>{formatDateTimeIST(complaint.created_at, "—")}</strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Assigned (IST)</span>
                                            <strong>
                                                {formatDateTimeIST(
                                                    complaint.assigned_at || complaint.created_at,
                                                    "—"
                                                )}
                                            </strong>
                                        </div>
                                    </div>
                                    <div className="staffcomplaintdetail-desc-block">
                                        <span>Subject</span>
                                        <strong>{complaint.subject}</strong>
                                        <span>Full Description</span>
                                        <p>{complaint.description}</p>
                                    </div>
                                    {attachmentUrl && (
                                        <div className="staffcomplaintdetail-attachment">
                                            <div className="staffcomplaintdetail-attachment-top">
                                                <strong>Supporting Attachment</strong>
                                                <a
                                                    href={attachmentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    Open Full Attachment
                                                </a>
                                            </div>
                                            {isImageAttachment(complaint.attachment) &&
                                            !attachmentFailed ? (
                                                <a
                                                    href={attachmentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="staffcomplaintdetail-attachment-img-link"
                                                >
                                                    <img
                                                        src={attachmentUrl}
                                                        alt="Complaint attachment"
                                                        onError={() => setAttachmentFailed(true)}
                                                    />
                                                </a>
                                            ) : null}
                                        </div>
                                    )}
                                </section>

                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>B & C. Original and Backup Student Information</h2>
                                    </div>
                                    <div className="staffcomplaintdetail-people-grid">
                                        <div className="staffcomplaintdetail-person-panel">
                                            <span className="staffcomplaintdetail-role-tag primary">
                                                B. Original Student (Complainant)
                                            </span>
                                            <div className="staffcomplaintdetail-person-header">
                                                <AvatarBadge
                                                    photo={complaint.student_photo}
                                                    folder="students"
                                                    name={complaint.student_name}
                                                    fallback="S"
                                                />
                                                <div>
                                                    <h3>{complaint.student_name || "Student"}</h3>
                                                    <span>Student ID: #{complaint.student_id}</span>
                                                </div>
                                            </div>
                                            <dl className="staffcomplaintdetail-dl">
                                                <div>
                                                    <dt>Mobile</dt>
                                                    <dd>{complaint.student_phone || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Email</dt>
                                                    <dd>{complaint.student_email || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Hostel Block</dt>
                                                    <dd>{complaint.student_block || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Room Number</dt>
                                                    <dd>{complaint.student_room || "—"}</dd>
                                                </div>
                                            </dl>
                                        </div>

                                        <div className="staffcomplaintdetail-person-panel">
                                            <span className="staffcomplaintdetail-role-tag backup">
                                                C. Backup Student (Read-Only)
                                            </span>
                                            <div className="staffcomplaintdetail-person-header">
                                                <AvatarBadge
                                                    photo={complaint.backup_student_photo}
                                                    folder="students"
                                                    name={complaint.backup_student_name}
                                                    fallback="B"
                                                />
                                                <div>
                                                    <h3>
                                                        {complaint.backup_student_name || "Not Recorded"}
                                                    </h3>
                                                    <span>
                                                        Student ID:{" "}
                                                        {complaint.backup_student_id
                                                            ? `#${complaint.backup_student_id}`
                                                            : "—"}
                                                    </span>
                                                </div>
                                            </div>
                                            <dl className="staffcomplaintdetail-dl">
                                                <div>
                                                    <dt>Mobile</dt>
                                                    <dd>{complaint.backup_student_mobile || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Email</dt>
                                                    <dd>{complaint.backup_student_email || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Hostel Block</dt>
                                                    <dd>{complaint.backup_student_block || "—"}</dd>
                                                </div>
                                                <div>
                                                    <dt>Room Number</dt>
                                                    <dd>{complaint.backup_student_room || "—"}</dd>
                                                </div>
                                            </dl>
                                        </div>
                                    </div>
                                </section>

                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>D. Assigned Staff Information</h2>
                                    </div>
                                    <div className="staffcomplaintdetail-person-header">
                                        <AvatarBadge
                                            photo={complaint.assigned_staff_photo || staff?.photo}
                                            folder="staff"
                                            name={complaint.assigned_staff_name || staff?.name}
                                            fallback="ST"
                                            sizeClass="size-lg"
                                        />
                                        <div className="staffcomplaintdetail-staff-details">
                                            <h3>{complaint.assigned_staff_name || staff?.name || "—"}</h3>
                                            <span>
                                                Staff ID:{" "}
                                                {complaint.assigned_staff_code || staff?.staff_id || "—"} • Role:{" "}
                                                {complaint.assigned_staff_role || staff?.role || "Maintenance"}
                                            </span>
                                            <span>
                                                Mobile:{" "}
                                                {complaint.assigned_staff_mobile || staff?.mobile || "—"} •
                                                Assigned: {formatDateTimeIST(complaint.assigned_at || complaint.created_at, "—")}
                                            </span>
                                        </div>
                                    </div>
                                </section>

                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>E. Resolution & Workflow Controls</h2>
                                    </div>

                                    <div className="staffcomplaintdetail-meta-grid">
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Expected Resolution (IST)</span>
                                            <strong>
                                                {formatDateTimeIST(
                                                    complaint.expected_resolution_at,
                                                    "Not Set Yet"
                                                )}
                                            </strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Resolution Marked At</span>
                                            <strong>
                                                {formatDateTimeIST(
                                                    complaint.resolution_marked_at,
                                                    "Pending"
                                                )}
                                            </strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>OTP Recipient Type</span>
                                            <strong>
                                                {complaint.otp_recipient_type || "Not Selected"}
                                            </strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>OTP Verification Status</span>
                                            <strong>
                                                {otpVerified ? "Yes (Verified)" : "No (Pending)"}
                                            </strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>OTP Verified At</span>
                                            <strong>
                                                {formatDateTimeIST(complaint.otp_verified_at, "Pending")}
                                            </strong>
                                        </div>
                                        <div className="staffcomplaintdetail-meta-box">
                                            <span>Complaint Closed At</span>
                                            <strong>
                                                {formatDateTimeIST(complaint.closed_at, "Pending")}
                                            </strong>
                                        </div>
                                    </div>

                                    {canEditDeadline && (
                                        <form
                                            className="staffcomplaintdetail-workflow-block"
                                            onSubmit={handleSaveExpectedResolution}
                                        >
                                            <h3>1. Expected Resolution Date & Time (IST)</h3>
                                            <div className="staffcomplaintdetail-picker-row">
                                                <div className="staffcomplaintdetail-field">
                                                    <label htmlFor="expected-res-date">Date *</label>
                                                    <input
                                                        id="expected-res-date"
                                                        type="date"
                                                        value={expectedDateInput}
                                                        onChange={(e) => {
                                                            expectedDirtyRef.current = true;
                                                            setExpectedDateInput(e.target.value);
                                                        }}
                                                        disabled={busyAction}
                                                    />
                                                </div>
                                                <div className="staffcomplaintdetail-field">
                                                    <label htmlFor="expected-res-time">Time (IST) *</label>
                                                    <input
                                                        id="expected-res-time"
                                                        type="time"
                                                        value={expectedTimeInput}
                                                        onChange={(e) => {
                                                            expectedDirtyRef.current = true;
                                                            setExpectedTimeInput(e.target.value);
                                                        }}
                                                        disabled={busyAction}
                                                    />
                                                </div>
                                                <button
                                                    type="submit"
                                                    className="staffcomplaintdetail-btn primary"
                                                    disabled={busyAction}
                                                >
                                                    Save Expected Resolution
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {complaint.status === "Assigned" && (
                                        <div className="staffcomplaintdetail-workflow-block">
                                            <h3>2. Start Maintenance Work</h3>
                                            <p className="staffcomplaintdetail-help-text">
                                                {complaint.expected_resolution_at
                                                    ? "Expected resolution deadline is saved. You may now begin work."
                                                    : "Save the expected resolution date and time above before clicking Start Work."}
                                            </p>
                                            <button
                                                type="button"
                                                className="staffcomplaintdetail-btn primary"
                                                disabled={busyAction || !complaint.expected_resolution_at}
                                                onClick={handleStartWork}
                                            >
                                                Start Work
                                            </button>
                                        </div>
                                    )}

                                    {canMarkResolution && (
                                        <form
                                            className="staffcomplaintdetail-workflow-block"
                                            onSubmit={openResolveConfirm}
                                        >
                                            <h3>3. Mark Resolution Done</h3>
                                            <label
                                                className="staffcomplaintdetail-label"
                                                htmlFor="staff-resolution-note"
                                            >
                                                Mandatory Resolution Note ({resolutionNoteInput.length}/2000)
                                            </label>
                                            <textarea
                                                id="staff-resolution-note"
                                                rows={4}
                                                maxLength={2000}
                                                placeholder="Example: Replaced the faulty ceiling fan capacitor and verified that the fan is working correctly."
                                                value={resolutionNoteInput}
                                                onChange={(e) => {
                                                    noteDirtyRef.current = true;
                                                    setResolutionNoteInput(e.target.value);
                                                }}
                                                disabled={busyAction}
                                            />
                                            <div className="staffcomplaintdetail-btn-row">
                                                <button
                                                    type="submit"
                                                    className="staffcomplaintdetail-btn primary"
                                                    disabled={busyAction}
                                                >
                                                    Mark Resolution Done
                                                </button>
                                            </div>
                                        </form>
                                    )}

                                    {complaint.resolution_note && !canMarkResolution && (
                                        <div className="staffcomplaintdetail-note-readonly">
                                            <span>Recorded Resolution Note</span>
                                            <p>{complaint.resolution_note}</p>
                                        </div>
                                    )}

                                    {complaint.status === "Resolution Pending" ||
                                    (complaint.status === "OTP Verification" && !otpVerified) ? (
                                        <div className="staffcomplaintdetail-workflow-block otp-panel">
                                            <h3>4. OTP Recipient Selection & Verification</h3>

                                            {neitherRecipientHasEmail ? (
                                                <div className="staffcomplaintdetail-alert error">
                                                    <p>
                                                        Neither Original Student nor Backup Student has a
                                                        registered email address. Contact Administration
                                                        before dispatching an OTP.
                                                    </p>
                                                </div>
                                            ) : null}

                                            {(complaint.status === "Resolution Pending" ||
                                                showRecipientChange) && (
                                                <div className="staffcomplaintdetail-recipient-section">
                                                    <p className="staffcomplaintdetail-help-text">
                                                        Select exactly one recipient to receive the 6-digit
                                                        resolution OTP (5-minute validity):
                                                    </p>
                                                    <div className="staffcomplaintdetail-recipient-grid">
                                                        <label
                                                            className={`staffcomplaintdetail-recipient-card ${
                                                                recipientType === "Student" ? "selected" : ""
                                                            } ${!complaint.student_email ? "disabled" : ""}`}
                                                        >
                                                            <input
                                                                type="radio"
                                                                name="otpRecipient"
                                                                value="Student"
                                                                checked={recipientType === "Student"}
                                                                disabled={
                                                                    busyAction || !complaint.student_email
                                                                }
                                                                onChange={() => {
                                                                    recipientDirtyRef.current = true;
                                                                    setRecipientType("Student");
                                                                }}
                                                            />
                                                            <AvatarBadge
                                                                photo={complaint.student_photo}
                                                                folder="students"
                                                                name={complaint.student_name}
                                                                fallback="S"
                                                            />
                                                            <div>
                                                                <strong>Option 1: Original Student</strong>
                                                                <span>
                                                                    {complaint.student_name} (ID: #
                                                                    {complaint.student_id})
                                                                </span>
                                                                <small>
                                                                    {complaint.student_email ||
                                                                        "No registered email"}
                                                                </small>
                                                                <small>
                                                                    {complaint.student_phone || "No mobile"}
                                                                </small>
                                                            </div>
                                                        </label>

                                                        <label
                                                            className={`staffcomplaintdetail-recipient-card ${
                                                                recipientType === "Backup Student"
                                                                    ? "selected"
                                                                    : ""
                                                            } ${
                                                                !complaint.backup_student_email
                                                                    ? "disabled"
                                                                    : ""
                                                            }`}
                                                        >
                                                            <input
                                                                type="radio"
                                                                name="otpRecipient"
                                                                value="Backup Student"
                                                                checked={recipientType === "Backup Student"}
                                                                disabled={
                                                                    busyAction ||
                                                                    !complaint.backup_student_email
                                                                }
                                                                onChange={() => {
                                                                    recipientDirtyRef.current = true;
                                                                    setRecipientType("Backup Student");
                                                                }}
                                                            />
                                                            <AvatarBadge
                                                                photo={complaint.backup_student_photo}
                                                                folder="students"
                                                                name={complaint.backup_student_name}
                                                                fallback="B"
                                                            />
                                                            <div>
                                                                <strong>Option 2: Backup Student</strong>
                                                                <span>
                                                                    {complaint.backup_student_name || "None"}{" "}
                                                                    {complaint.backup_student_id
                                                                        ? `(ID: #${complaint.backup_student_id})`
                                                                        : ""}
                                                                </span>
                                                                <small>
                                                                    {complaint.backup_student_email ||
                                                                        "No registered email"}
                                                                </small>
                                                                <small>
                                                                    {complaint.backup_student_mobile ||
                                                                        "No mobile"}
                                                                </small>
                                                            </div>
                                                        </label>
                                                    </div>

                                                    <div className="staffcomplaintdetail-btn-row">
                                                        <button
                                                            type="button"
                                                            className="staffcomplaintdetail-btn primary"
                                                            disabled={
                                                                busyAction ||
                                                                neitherRecipientHasEmail ||
                                                                otpCooldownCountdown > 0
                                                            }
                                                            onClick={() => handleSendOtp(false)}
                                                        >
                                                            {otpCooldownCountdown > 0
                                                                ? `Wait ${otpCooldownCountdown}s`
                                                                : complaint.status === "OTP Verification"
                                                                    ? "Send OTP to Selected Recipient"
                                                                    : "Send OTP"}
                                                        </button>
                                                        {showRecipientChange && (
                                                            <button
                                                                type="button"
                                                                className="staffcomplaintdetail-btn secondary"
                                                                onClick={() =>
                                                                    setShowRecipientChange(false)
                                                                }
                                                            >
                                                                Cancel Switch
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            )}

                                            {complaint.status === "OTP Verification" && (
                                                <form
                                                    className="staffcomplaintdetail-otp-verify-box"
                                                    onSubmit={handleVerifyOtp}
                                                >
                                                    <div className="staffcomplaintdetail-otp-status-grid">
                                                        <div>
                                                            <span>Selected Recipient</span>
                                                            <strong>
                                                                {complaint.otp_recipient_type ===
                                                                "Backup Student"
                                                                    ? complaint.backup_student_name
                                                                    : complaint.student_name}{" "}
                                                                ({complaint.otp_recipient_type || "Student"})
                                                            </strong>
                                                        </div>
                                                        <div>
                                                            <span>Masked Recipient Email</span>
                                                            <strong>{complaint.otp_email_masked || "—"}</strong>
                                                        </div>
                                                        <div>
                                                            <span>OTP Expiration Countdown</span>
                                                            <strong>
                                                                {otpExpiryCountdown > 0
                                                                    ? formatMmSs(otpExpiryCountdown)
                                                                    : "Expired — Resend OTP"}
                                                            </strong>
                                                        </div>
                                                        <div>
                                                            <span>Verification Attempts</span>
                                                            <strong>
                                                                {complaint.otp_attempts || 0} /{" "}
                                                                {complaint.otp_max_attempts || 5}
                                                            </strong>
                                                        </div>
                                                    </div>

                                                    <div className="staffcomplaintdetail-otp-entry-row">
                                                        <input
                                                            type="text"
                                                            inputMode="numeric"
                                                            maxLength={6}
                                                            placeholder="Enter 6-digit OTP"
                                                            value={otpInput}
                                                            onChange={(e) =>
                                                                setOtpInput(e.target.value.replace(/\D/g, ""))
                                                            }
                                                            disabled={busyAction}
                                                            aria-label="Six-digit verification OTP"
                                                        />
                                                        <button
                                                            type="submit"
                                                            className="staffcomplaintdetail-btn primary"
                                                            disabled={busyAction}
                                                        >
                                                            {busyAction ? "Verifying..." : "Verify OTP"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="staffcomplaintdetail-btn secondary"
                                                            disabled={
                                                                busyAction || otpCooldownCountdown > 0
                                                            }
                                                            onClick={() => handleSendOtp(true)}
                                                        >
                                                            {otpCooldownCountdown > 0
                                                                ? `Resend in ${otpCooldownCountdown}s`
                                                                : "Resend OTP"}
                                                        </button>
                                                        {!showRecipientChange && (
                                                            <button
                                                                type="button"
                                                                className="staffcomplaintdetail-btn secondary"
                                                                disabled={busyAction}
                                                                onClick={() =>
                                                                    setShowRecipientChange(true)
                                                                }
                                                            >
                                                                Change Recipient
                                                            </button>
                                                        )}
                                                    </div>
                                                </form>
                                            )}
                                        </div>
                                    ) : null}

                                    {complaint.status === "OTP Verification" && otpVerified && (
                                        <div className="staffcomplaintdetail-workflow-block close-ready">
                                            <h3>5. Finalize Complaint Closure</h3>
                                            <p className="staffcomplaintdetail-help-text">
                                                OTP was verified on{" "}
                                                <strong>
                                                    {formatDateTimeIST(complaint.otp_verified_at, "Recorded")}
                                                </strong>
                                                . Close this complaint to finalize and send the rating email
                                                to the original student (<strong>{complaint.student_name}</strong>).
                                            </p>
                                            <button
                                                type="button"
                                                className="staffcomplaintdetail-btn primary"
                                                disabled={busyAction}
                                                onClick={() => setConfirmModal("close")}
                                            >
                                                Close Complaint
                                            </button>
                                        </div>
                                    )}

                                    {isClosed && (
                                        <div className="staffcomplaintdetail-closed-banner">
                                            <strong>Complaint Officially Closed (Read-Only)</strong>
                                            <p>
                                                Verified at{" "}
                                                {formatDateTimeIST(complaint.otp_verified_at, "—")} •
                                                Closed at {formatDateTimeIST(complaint.closed_at, "—")}.
                                            </p>
                                        </div>
                                    )}
                                </section>

                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>F. Student Rating & Feedback</h2>
                                    </div>
                                    {complaint.rating !== null && complaint.rating !== undefined ? (
                                        <div className="staffcomplaintdetail-rating-box">
                                            <div className="staffcomplaintdetail-stars-row">
                                                {[1, 2, 3, 4, 5].map((star) => (
                                                    <span
                                                        key={star}
                                                        className={
                                                            star <= Number(complaint.rating)
                                                                ? "staffcomplaintdetail-star filled"
                                                                : "staffcomplaintdetail-star"
                                                        }
                                                    >
                                                        ★
                                                    </span>
                                                ))}
                                                <strong>{complaint.rating} / 5</strong>
                                            </div>
                                            {complaint.rating_feedback && (
                                                <p className="staffcomplaintdetail-rating-quote">
                                                    “{complaint.rating_feedback}”
                                                </p>
                                            )}
                                            <span className="staffcomplaintdetail-rating-time">
                                                Submitted on {formatDateTimeIST(complaint.rated_at, "—")}
                                            </span>
                                        </div>
                                    ) : (
                                        <p className="staffcomplaintdetail-muted">
                                            {isClosed
                                                ? "No Ratings Yet — awaiting feedback from the original student."
                                                : "Rating becomes available to the original student after OTP-verified closure."}
                                        </p>
                                    )}
                                </section>
                            </div>

                            <aside className="staffcomplaintdetail-col-side">
                                <section className="staffcomplaintdetail-card">
                                    <div className="staffcomplaintdetail-card-head">
                                        <h2>Progress Timeline</h2>
                                    </div>
                                    <ol className="staffcomplaintdetail-timeline">
                                        {timelineStages.map((stage) => (
                                            <li
                                                key={stage.key}
                                                className={`staffcomplaintdetail-timeline-item state-${stage.state}`}
                                            >
                                                <div className="staffcomplaintdetail-timeline-dot">
                                                    {stage.state === "completed" ? "✓" : stage.step}
                                                </div>
                                                <div className="staffcomplaintdetail-timeline-body">
                                                    <div className="staffcomplaintdetail-timeline-head">
                                                        <strong>{stage.title}</strong>
                                                        <span
                                                            className={`staffcomplaintdetail-stage-pill state-${stage.state}`}
                                                        >
                                                            {stage.state === "completed"
                                                                ? "Completed"
                                                                : stage.state === "current"
                                                                    ? "Current"
                                                                    : "Pending"}
                                                        </span>
                                                    </div>
                                                    <p>{stage.subtitle}</p>
                                                    <span>{stage.timestamp}</span>
                                                </div>
                                            </li>
                                        ))}
                                    </ol>
                                </section>
                            </aside>
                        </div>
                    )}
                </div>
            </main>

            {confirmModal && (
                <div className="staffcomplaintdetail-modal-backdrop" role="dialog" aria-modal="true">
                    <div className="staffcomplaintdetail-modal">
                        <h3>
                            {confirmModal === "resolve"
                                ? "Confirm Resolution Completion"
                                : "Confirm Permanent Complaint Closure"}
                        </h3>
                        <p>
                            {confirmModal === "resolve"
                                ? "This saves your resolution note, records the completion timestamp, and moves the complaint to Resolution Pending so an OTP can be dispatched."
                                : "Closing marks this complaint as read-only and dispatches the service rating email strictly to the original complainant student. Continue?"}
                        </p>
                        <div className="staffcomplaintdetail-modal-actions">
                            <button
                                type="button"
                                className="staffcomplaintdetail-btn secondary"
                                onClick={() => setConfirmModal(null)}
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                className="staffcomplaintdetail-btn primary"
                                onClick={
                                    confirmModal === "resolve"
                                        ? executeMarkResolved
                                        : executeCloseComplaint
                                }
                            >
                                {confirmModal === "resolve"
                                    ? "Yes, Mark Resolution Done"
                                    : "Yes, Close Complaint"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ComplaintDetail;
