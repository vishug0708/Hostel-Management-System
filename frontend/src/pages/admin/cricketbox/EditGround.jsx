import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useToast } from "../../components/common/ToastContext";
import "./EditGround.css";

const API_URL =
    API_ORIGIN;

function EditGroundIcon({ name, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.9,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "arrow-left":
            return (
                <svg {...props}>
                    <path d="M19 12H5" />
                    <path d="m12 19-7-7 7-7" />
                </svg>
            );
        case "trophy":
            return (
                <svg {...props}>
                    <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
                    <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
                    <path d="M4 22h16" />
                    <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
                    <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
                    <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
                </svg>
            );
        case "info":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="M12 16v-4" />
                    <path d="M12 8h.01" />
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
        case "clock":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                </svg>
            );
        case "check-circle":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                </svg>
            );
        case "alert":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        default:
            return null;
    }
}

export default function EditGround() {
    const navigate = useNavigate();
    const toast = useToast();
    const { id } = useParams();

    const [formData, setFormData] = useState({
        name: "",
        location: "",
        description: "",
        capacity: "",
        price_per_hour: "",
        opening_time: "06:00",
        closing_time: "22:00",
        slot_duration: "60",
        status: "active"
    });

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        const adminData = localStorage.getItem("admin");

        if (!token || !adminData) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const fetchGround = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_URL}/api/admin/cricket-grounds/${id}`,
                    {
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const data = await response.json();

                if (!response.ok || !data.success || !data.ground) {
                    throw new Error(
                        data.message || "Unable to fetch ground details."
                    );
                }

                if (cancelled) return;

                const g = data.ground;
                setFormData({
                    name: g.name || "",
                    location: g.location || "",
                    description: g.description || "",
                    capacity:
                        g.capacity !== null && g.capacity !== undefined
                            ? String(g.capacity)
                            : "",
                    price_per_hour:
                        g.price_per_hour !== null && g.price_per_hour !== undefined
                            ? String(g.price_per_hour)
                            : "",
                    opening_time: g.opening_time
                        ? String(g.opening_time).slice(0, 5)
                        : "06:00",
                    closing_time: g.closing_time
                        ? String(g.closing_time).slice(0, 5)
                        : "22:00",
                    slot_duration:
                        g.slot_duration !== null && g.slot_duration !== undefined
                            ? String(g.slot_duration)
                            : "60",
                    status: g.status || "active"
                });
            } catch (err) {
                console.error("Fetch Ground Error:", err);
                if (!cancelled) {
                    setError(err.message || "Unable to load ground details.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(fetchGround);

        return () => {
            cancelled = true;
        };
    }, [id, navigate]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: value
        }));
    };

    const validateForm = () => {
        if (!formData.name.trim()) {
            return "Ground name is required.";
        }

        if (
            formData.price_per_hour === "" ||
            Number(formData.price_per_hour) < 0
        ) {
            return "Valid price per hour is required.";
        }

        if (formData.capacity !== "" && Number(formData.capacity) <= 0) {
            return "Capacity must be greater than 0.";
        }

        if (!formData.opening_time || !formData.closing_time) {
            return "Opening and closing time are required.";
        }

        if (formData.opening_time === formData.closing_time) {
            return "Opening time and closing time cannot be the same.";
        }

        if (!formData.slot_duration || Number(formData.slot_duration) <= 0) {
            return "Valid slot duration is required.";
        }

        return "";
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving || loading) return;

        const validationError = validateForm();
        if (validationError) {
            setError(validationError);
            return;
        }

        try {
            setSaving(true);
            setError("");

            const token = localStorage.getItem("adminToken");
            const response = await fetch(
                `${API_URL}/api/admin/cricket-grounds/${id}`,
                {
                    method: "PUT",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        name: formData.name.trim(),
                        location: formData.location.trim(),
                        description: formData.description.trim(),
                        capacity:
                            formData.capacity === ""
                                ? null
                                : Number(formData.capacity),
                        price_per_hour: Number(formData.price_per_hour),
                        opening_time: formData.opening_time,
                        closing_time: formData.closing_time,
                        slot_duration: Number(formData.slot_duration),
                        status: formData.status
                    })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Unable to update cricket ground."
                );
            }

            toast.success("Cricket ground updated successfully.");
            navigate("/admin/cricket-box");
        } catch (err) {
            console.error("Update Ground Error:", err);
            const msg = err.message || "Cannot connect to backend server.";
            setError(msg);
            toast.error(msg);
        } finally {
            setSaving(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    return (
        <div className="edit-ground-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="edit-ground-main">
                <header className="edit-ground-header">
                    <div className="edit-ground-header-text">
                        <h1>Edit Cricket Ground</h1>
                        <p>Update ground details, pricing and booking slots.</p>
                    </div>

                    <button
                        type="button"
                        className="edit-ground-back"
                        onClick={() => navigate("/admin/cricket-box")}
                    >
                        <EditGroundIcon name="arrow-left" size={16} />
                        <span>Back to Grounds</span>
                    </button>
                </header>

                <section className="edit-ground-card">
                    <div className="edit-ground-banner">
                        <div className="edit-ground-banner-icon">
                            <EditGroundIcon name="trophy" size={22} />
                        </div>
                        <div className="edit-ground-banner-copy">
                            <h2>Ground Configuration</h2>
                            <p>
                                Modify box cricket ground capacity, hourly pricing,
                                operating hours and availability status.
                            </p>
                        </div>
                    </div>

                    {loading && (
                        <div className="edit-ground-loading-inline" role="status">
                            Loading ground details...
                        </div>
                    )}

                    {error && (
                        <div className="edit-ground-error" role="alert">
                            <EditGroundIcon name="alert" size={18} />
                            <span>{error}</span>
                        </div>
                    )}

                    <form className="edit-ground-form" onSubmit={handleSubmit}>
                        <div className="edit-ground-section">
                            <div className="edit-ground-section-head">
                                <span className="edit-ground-section-icon">
                                    <EditGroundIcon name="info" size={16} />
                                </span>
                                <h3>Basic Information</h3>
                            </div>

                            <div className="edit-ground-grid">
                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-name">
                                        Ground / Box Name <span>*</span>
                                    </label>
                                    <input
                                        id="edit-ground-name"
                                        type="text"
                                        name="name"
                                        placeholder="e.g. Box Cricket Turf A"
                                        value={formData.name}
                                        onChange={handleChange}
                                        disabled={loading}
                                        required
                                    />
                                </div>

                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-location">
                                        Location
                                    </label>
                                    <input
                                        id="edit-ground-location"
                                        type="text"
                                        name="location"
                                        placeholder="e.g. North Sports Complex"
                                        value={formData.location}
                                        onChange={handleChange}
                                        disabled={loading}
                                    />
                                </div>

                                <div className="edit-ground-field edit-ground-field--full">
                                    <label htmlFor="edit-ground-description">
                                        Description
                                    </label>
                                    <textarea
                                        id="edit-ground-description"
                                        name="description"
                                        rows={3}
                                        placeholder="Enter turf details, floodlights, net setup or rules..."
                                        value={formData.description}
                                        onChange={handleChange}
                                        disabled={loading}
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="edit-ground-section">
                            <div className="edit-ground-section-head">
                                <span className="edit-ground-section-icon">
                                    <EditGroundIcon name="users" size={16} />
                                </span>
                                <h3>Capacity and Pricing</h3>
                            </div>

                            <div className="edit-ground-grid">
                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-capacity">
                                        Capacity (Players)
                                    </label>
                                    <input
                                        id="edit-ground-capacity"
                                        type="number"
                                        name="capacity"
                                        min="1"
                                        placeholder="e.g. 16"
                                        value={formData.capacity}
                                        onChange={handleChange}
                                        disabled={loading}
                                    />
                                </div>

                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-price">
                                        Price Per Hour (₹) <span>*</span>
                                    </label>
                                    <input
                                        id="edit-ground-price"
                                        type="number"
                                        name="price_per_hour"
                                        min="0"
                                        step="0.01"
                                        placeholder="e.g. 800"
                                        value={formData.price_per_hour}
                                        onChange={handleChange}
                                        disabled={loading}
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="edit-ground-section">
                            <div className="edit-ground-section-head">
                                <span className="edit-ground-section-icon">
                                    <EditGroundIcon name="clock" size={16} />
                                </span>
                                <h3>Booking Timings</h3>
                            </div>

                            <div className="edit-ground-grid">
                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-opening">
                                        Opening Time <span>*</span>
                                    </label>
                                    <input
                                        id="edit-ground-opening"
                                        type="time"
                                        name="opening_time"
                                        value={formData.opening_time}
                                        onChange={handleChange}
                                        disabled={loading}
                                        required
                                    />
                                </div>

                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-closing">
                                        Closing Time <span>*</span>
                                    </label>
                                    <input
                                        id="edit-ground-closing"
                                        type="time"
                                        name="closing_time"
                                        value={formData.closing_time}
                                        onChange={handleChange}
                                        disabled={loading}
                                        required
                                    />
                                </div>

                                <div className="edit-ground-field">
                                    <label htmlFor="edit-ground-slot">
                                        Slot Duration <span>*</span>
                                    </label>
                                    <select
                                        id="edit-ground-slot"
                                        name="slot_duration"
                                        value={formData.slot_duration}
                                        onChange={handleChange}
                                        disabled={loading}
                                    >
                                        <option value="30">30 Minutes</option>
                                        <option value="60">60 Minutes</option>
                                        <option value="90">90 Minutes</option>
                                        <option value="120">120 Minutes</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="edit-ground-section">
                            <div className="edit-ground-section-head">
                                <span className="edit-ground-section-icon">
                                    <EditGroundIcon name="check-circle" size={16} />
                                </span>
                                <h3>Ground Status</h3>
                            </div>

                            <div className="edit-ground-status-grid">
                                <label
                                    className={`edit-ground-status-option ${
                                        formData.status === "active"
                                            ? "is-selected"
                                            : ""
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="status"
                                        value="active"
                                        checked={formData.status === "active"}
                                        onChange={handleChange}
                                        disabled={loading}
                                    />
                                    <div className="edit-ground-status-body">
                                        <span className="edit-ground-status-title">
                                            Active
                                        </span>
                                        <span className="edit-ground-status-desc">
                                            Visible to students and open for slot
                                            bookings.
                                        </span>
                                    </div>
                                </label>

                                <label
                                    className={`edit-ground-status-option ${
                                        formData.status === "inactive"
                                            ? "is-selected"
                                            : ""
                                    }`}
                                >
                                    <input
                                        type="radio"
                                        name="status"
                                        value="inactive"
                                        checked={formData.status === "inactive"}
                                        onChange={handleChange}
                                        disabled={loading}
                                    />
                                    <div className="edit-ground-status-body">
                                        <span className="edit-ground-status-title">
                                            Inactive
                                        </span>
                                        <span className="edit-ground-status-desc">
                                            Hidden from new bookings until
                                            reactivated.
                                        </span>
                                    </div>
                                </label>
                            </div>
                        </div>

                        <div className="edit-ground-actions">
                            <button
                                type="button"
                                className="edit-ground-cancel"
                                onClick={() => navigate("/admin/cricket-box")}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="edit-ground-submit"
                                disabled={saving || loading}
                            >
                                {saving ? "Saving Changes..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </section>
            </main>
        </div>
    );
}
