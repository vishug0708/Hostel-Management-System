import { API_ORIGIN } from "../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import "./ComplaintRating.css";

const API_URL = API_ORIGIN;

const RATING_LABELS = {
    1: "1 Star — Very Poor",
    2: "2 Stars — Poor",
    3: "3 Stars — Average",
    4: "4 Stars — Good",
    5: "5 Stars — Excellent"
};

function resolveStaffPhotoUrl(value) {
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
    if (normalized.startsWith("staff/")) {
        return `${API_URL}/uploads/${normalized}`;
    }
    return `${API_URL}/uploads/staff/${normalized}`;
}

function getInitials(name) {
    if (!name) return "ST";
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function formatDateTime(value) {
    if (!value) return "Recorded";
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

function ComplaintRating() {
    const { token } = useParams();

    const [complaint, setComplaint] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [staffPhotoFailed, setStaffPhotoFailed] = useState(false);

    const [rating, setRating] = useState(0);
    const [hoverRating, setHoverRating] = useState(0);
    const [feedback, setFeedback] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState("");
    const [submitSuccess, setSubmitSuccess] = useState("");

    const loadComplaint = useCallback(async () => {
        if (!token) {
            setError("Invalid or missing rating token.");
            setLoading(false);
            return;
        }

        try {
            setLoading(true);
            setError("");
            const response = await fetch(
                `${API_URL}/api/student/complaints/rating/${encodeURIComponent(token)}`,
                { method: "GET" }
            );
            const contentType = response.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(`Unexpected server response (HTTP ${response.status}).`);
            }
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to load rating details.");
            }
            setComplaint(data.complaint || null);
            setStaffPhotoFailed(false);
        } catch (err) {
            setError(err.message || "Unable to load rating details.");
        } finally {
            setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadComplaint();
        }, 0);
        return () => clearTimeout(timer);
    }, [loadComplaint]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError("");
        setSubmitSuccess("");

        if (!rating || rating < 1 || rating > 5) {
            setSubmitError("Please select a star rating between 1 and 5.");
            return;
        }

        try {
            setSubmitting(true);
            const response = await fetch(
                `${API_URL}/api/student/complaints/rating/${encodeURIComponent(token)}`,
                {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        rating,
                        rating_feedback: feedback.trim()
                    })
                }
            );
            const contentType = response.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(`Unexpected server response (HTTP ${response.status}).`);
            }
            const data = await response.json();
            if (!response.ok) {
                throw new Error(data.message || "Unable to submit complaint rating.");
            }

            setSubmitSuccess(data.message || "Thank you! Your rating has been submitted.");
            setComplaint((prev) =>
                prev
                    ? {
                          ...prev,
                          rating,
                          rating_feedback: feedback.trim() || null,
                          rated_at: new Date().toISOString()
                      }
                    : prev
            );
        } catch (err) {
            setSubmitError(err.message || "Unable to submit complaint rating.");
        } finally {
            setSubmitting(false);
        }
    };

    const staffPhotoUrl =
        !staffPhotoFailed && complaint?.assigned_staff_photo
            ? resolveStaffPhotoUrl(complaint.assigned_staff_photo)
            : "";

    const activePreviewStar = hoverRating || rating;
    const isAlreadyRated =
        complaint && complaint.rating !== null && complaint.rating !== undefined;

    return (
        <div className="complaint-rating-page">
            <div className="complaint-rating-card">
                <span className="complaint-rating-eyebrow">HOSTEL COMPLAINT FEEDBACK</span>
                <h1>Service Rating & Feedback</h1>

                {loading && (
                    <div className="complaint-rating-state">
                        <div className="complaint-rating-spinner" />
                        <p>Verifying your complaint rating link...</p>
                    </div>
                )}

                {!loading && error && (
                    <div className="complaint-rating-alert complaint-rating-error" role="alert">
                        <strong>Unable to Open Rating Link</strong>
                        <p>{error}</p>
                    </div>
                )}

                {!loading && !error && complaint && (
                    <div className="complaint-rating-body">
                        <div className="complaint-rating-meta">
                            <div className="complaint-rating-badges">
                                <span className="complaint-rating-code">
                                    {complaint.complaint_code}
                                </span>
                                <span className="complaint-rating-category">
                                    {complaint.category}
                                </span>
                            </div>
                            <h2>{complaint.subject}</h2>
                            <p className="complaint-rating-date">
                                Closed on {formatDateTime(complaint.closed_at || complaint.resolution_marked_at)}
                            </p>
                        </div>

                        {complaint.assigned_staff_name && (
                            <div className="complaint-rating-staff-box">
                                <div className="complaint-rating-staff-avatar">
                                    {staffPhotoUrl ? (
                                        <img
                                            src={staffPhotoUrl}
                                            alt={complaint.assigned_staff_name}
                                            onError={() => setStaffPhotoFailed(true)}
                                        />
                                    ) : (
                                        <span>{getInitials(complaint.assigned_staff_name)}</span>
                                    )}
                                </div>
                                <div className="complaint-rating-staff-info">
                                    <span className="complaint-rating-staff-label">
                                        Assigned Maintenance Staff
                                    </span>
                                    <strong>{complaint.assigned_staff_name}</strong>
                                    <small>{complaint.assigned_staff_role || "Maintenance Staff"}</small>
                                </div>
                            </div>
                        )}

                        {isAlreadyRated ? (
                            <div className="complaint-rating-recorded">
                                <div className="complaint-rating-recorded-stars">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <span
                                            key={star}
                                            className={
                                                star <= Number(complaint.rating)
                                                    ? "complaint-rating-star filled"
                                                    : "complaint-rating-star"
                                            }
                                        >
                                            ★
                                        </span>
                                    ))}
                                </div>
                                <strong>
                                    {RATING_LABELS[complaint.rating] || `${complaint.rating} / 5`}
                                </strong>
                                {complaint.rating_feedback && (
                                    <p className="complaint-rating-recorded-feedback">
                                        “{complaint.rating_feedback}”
                                    </p>
                                )}
                                <span className="complaint-rating-recorded-time">
                                    {submitSuccess || "Thank you! Rating recorded"} •{" "}
                                    {formatDateTime(complaint.rated_at)}
                                </span>
                            </div>
                        ) : (
                            <form className="complaint-rating-form" onSubmit={handleSubmit}>
                                <p className="complaint-rating-prompt">
                                    How satisfied are you with the resolution?
                                </p>

                                <div
                                    className="complaint-rating-stars"
                                    role="radiogroup"
                                    aria-label="Complaint service rating"
                                >
                                    {[1, 2, 3, 4, 5].map((star) => {
                                        const active = star <= activePreviewStar;
                                        return (
                                            <button
                                                key={star}
                                                type="button"
                                                className={`complaint-rating-star-btn ${
                                                    active ? "active" : ""
                                                }`}
                                                onClick={() => {
                                                    setRating(star);
                                                    setSubmitError("");
                                                }}
                                                onMouseEnter={() => setHoverRating(star)}
                                                onMouseLeave={() => setHoverRating(0)}
                                                aria-label={RATING_LABELS[star]}
                                                aria-checked={rating === star}
                                                role="radio"
                                            >
                                                ★
                                            </button>
                                        );
                                    })}
                                </div>

                                <div className="complaint-rating-caption">
                                    {activePreviewStar
                                        ? RATING_LABELS[activePreviewStar]
                                        : "Select 1 to 5 stars"}
                                </div>

                                <div className="complaint-rating-field">
                                    <label htmlFor="complaint-rating-feedback">
                                        Optional Feedback ({feedback.length}/1000)
                                    </label>
                                    <textarea
                                        id="complaint-rating-feedback"
                                        rows={4}
                                        maxLength={1000}
                                        value={feedback}
                                        onChange={(e) => setFeedback(e.target.value)}
                                        placeholder="Share your comments on repair quality, behaviour, or response time..."
                                    />
                                </div>

                                {submitError && (
                                    <div className="complaint-rating-alert complaint-rating-error" role="alert">
                                        {submitError}
                                    </div>
                                )}

                                {submitSuccess && (
                                    <div className="complaint-rating-alert complaint-rating-success" role="status">
                                        {submitSuccess}
                                    </div>
                                )}

                                <button
                                    type="submit"
                                    className="complaint-rating-submit"
                                    disabled={submitting}
                                >
                                    {submitting ? "Submitting Rating..." : "Submit Rating"}
                                </button>
                            </form>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

export default ComplaintRating;
