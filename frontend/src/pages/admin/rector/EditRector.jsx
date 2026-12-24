import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import PasswordInput from "../../components/common/PasswordInput";
import {
    FieldError,
    focusFirstInvalidField,
    useToast
} from "../../components/common/ToastContext";
import "./EditRector.css";

const API_URL = API_ORIGIN;

function getPhotoUrl(photo) {
    if (!photo) return "";
    const value = String(photo).trim();
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
    if (normalized.startsWith("rectors/")) return `${API_URL}/uploads/${normalized}`;
    return `${API_URL}/uploads/rectors/${normalized}`;
}

function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

function EditRectorIcon({ name, size = 18 }) {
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
        case "user-cog":
            return (
                <svg {...props}>
                    <circle cx="9" cy="7" r="4" />
                    <path d="M2 21v-2a4 4 0 0 1 4-4h6" />
                    <circle cx="18" cy="18" r="3" />
                    <path d="M18 13v1" />
                    <path d="M18 22v1" />
                    <path d="m14.5 14.5.7.7" />
                    <path d="m20.8 20.8.7.7" />
                    <path d="M13 18h1" />
                    <path d="M22 18h1" />
                    <path d="m14.5 21.5.7-.7" />
                    <path d="m20.8 15.2.7-.7" />
                </svg>
            );
        case "user":
            return (
                <svg {...props}>
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                </svg>
            );
        case "upload":
            return (
                <svg {...props}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
            );
        case "shield":
            return (
                <svg {...props}>
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
                </svg>
            );
        case "briefcase":
            return (
                <svg {...props}>
                    <rect x="2" y="7" width="20" height="14" rx="2" />
                    <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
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
        case "check-circle":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                </svg>
            );
        default:
            return null;
    }
}

export default function EditRector() {
    const navigate = useNavigate();
    const toast = useToast();
    const formRef = useRef(null);
    const { id } = useParams();

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [photo, setPhoto] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [photoBroken, setPhotoBroken] = useState(false);
    const [form, setForm] = useState({
        rector_id: "",
        name: "",
        email: "",
        mobile: "",
        password: "",
        status: "active",
        salary: ""
    });

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const loadRector = async () => {
            try {
                setLoading(true);

                const response = await fetch(
                    `${API_URL}/api/admin/rectors/${id}`,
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

                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Failed to load rector.");
                }

                if (cancelled) return;

                const rector = data.rector;

                setForm({
                    rector_id: rector.rector_id || "",
                    name: rector.name || "",
                    email: rector.email || "",
                    mobile: rector.phone || rector.mobile || "",
                    password: "",
                    status: String(rector.status || "active").toLowerCase(),
                    salary: rector.salary ?? ""
                });

                setPhotoPreview(getPhotoUrl(rector.photo));
                setPhotoBroken(false);
            } catch (err) {
                console.error("Load Rector Error:", err);
                if (!cancelled) {
                    toast.error(err.message || "Unable to load rector.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(loadRector);

        return () => {
            cancelled = true;
        };
    }, [id, navigate, toast]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const handleChange = (event) => {
        const { name, value } = event.target;
        setForm((previous) => ({
            ...previous,
            [name]: value
        }));
        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const handlePhotoChange = (event) => {
        const file = event.target.files?.[0] || null;
        setPhoto(file);
        if (file) {
            setPhotoPreview(URL.createObjectURL(file));
            setPhotoBroken(false);
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving || loading) return;

        const nextErrors = {};
        if (!form.rector_id.trim()) nextErrors.rector_id = "Rector ID is required.";
        if (!form.name.trim()) nextErrors.name = "Full name is required.";
        if (!form.email.trim()) nextErrors.email = "Email address is required.";
        if (form.salary === "" || Number(form.salary) < 0) {
            nextErrors.salary = "Valid monthly salary is required.";
        }

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            focusFirstInvalidField(nextErrors, formRef.current);
            toast.error("Please fix the highlighted fields.");
            return;
        }

        try {
            setSaving(true);
            setFieldErrors({});

            const body = new FormData();
            body.append("rector_id", form.rector_id.trim());
            body.append("name", form.name.trim());
            body.append("email", form.email.trim());
            body.append("phone", form.mobile.trim());
            body.append("status", form.status);
            body.append("salary", form.salary);

            if (form.password.trim()) {
                body.append("password", form.password);
            }

            if (photo) {
                body.append("photo", photo);
            }

            const response = await fetch(`${API_URL}/api/admin/rectors/${id}`, {
                method: "PUT",
                headers: {
                    Authorization: `Bearer ${localStorage.getItem("adminToken")}`
                },
                body
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                if (data.errors && typeof data.errors === "object") {
                    setFieldErrors(data.errors);
                    focusFirstInvalidField(data.errors, formRef.current);
                }
                throw new Error(data.message || "Failed to update rector.");
            }

            toast.success("Rector updated successfully.");

            if (data.rector) {
                setForm((previous) => ({
                    ...previous,
                    rector_id: data.rector.rector_id ?? previous.rector_id,
                    name: data.rector.name ?? previous.name,
                    email: data.rector.email ?? previous.email,
                    mobile:
                        data.rector.phone ??
                        data.rector.mobile ??
                        previous.mobile,
                    status: data.rector.status ?? previous.status,
                    salary: data.rector.salary ?? previous.salary,
                    password: ""
                }));

                if (data.rector.photo) {
                    setPhotoPreview(getPhotoUrl(data.rector.photo));
                    setPhotoBroken(false);
                }
            }

            setPhoto(null);
            const input = document.getElementById("rector-photo");
            if (input) {
                input.value = "";
            }
        } catch (err) {
            console.error("Update Rector Error:", err);
            toast.error(err.message || "Unable to update rector.");
        } finally {
            setSaving(false);
        }
    };

    const initials = getInitials(form.name);
    const showPreviewImage = Boolean(photoPreview) && !photoBroken;

    return (
        <div className="edit-rector-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="edit-rector-main">
                <header className="edit-rector-header">
                    <div className="edit-rector-header-text">
                        <span className="edit-rector-eyebrow">
                            RECTOR MANAGEMENT
                        </span>
                        <h1>Edit Rector</h1>
                        <p>
                            Update rector profile, password and monthly salary.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="edit-rector-back"
                        onClick={() => navigate("/admin/rectors")}
                    >
                        <EditRectorIcon name="arrow-left" size={16} />
                        <span>Back to Rectors</span>
                    </button>
                </header>

                <section className="edit-rector-card">
                    <div className="edit-rector-banner">
                        <div className="edit-rector-banner-icon">
                            <EditRectorIcon name="user-cog" size={22} />
                        </div>
                        <div className="edit-rector-banner-copy">
                            <h2>Rector Profile Configuration</h2>
                            <p>
                                Update personal contact details, account status
                                and monthly salary.
                            </p>
                        </div>
                    </div>

                    {loading && (
                        <div
                            className="edit-rector-inline-loading"
                            role="status"
                        >
                            Loading rector details...
                        </div>
                    )}

                    <form ref={formRef} noValidate className="edit-rector-form" onSubmit={handleSubmit}>
                        <div className="edit-rector-section">
                            <div className="edit-rector-section-head">
                                <span className="edit-rector-section-icon">
                                    <EditRectorIcon name="user" size={16} />
                                </span>
                                <h3>Rector Photo</h3>
                            </div>

                            <div className="edit-rector-photo-box">
                                <div className="edit-rector-photo-preview">
                                    {showPreviewImage ? (
                                        <img
                                            src={photoPreview}
                                            alt={form.name || "Rector"}
                                            onError={() => setPhotoBroken(true)}
                                        />
                                    ) : initials ? (
                                        <span className="edit-rector-initials">
                                            {initials}
                                        </span>
                                    ) : (
                                        <EditRectorIcon name="user" size={28} />
                                    )}
                                </div>

                                <div className="edit-rector-photo-info">
                                    <label
                                        htmlFor="rector-photo"
                                        className="edit-rector-upload-btn"
                                    >
                                        <EditRectorIcon
                                            name="upload"
                                            size={15}
                                        />
                                        <span>Upload Photo</span>
                                    </label>
                                    <input
                                        id="rector-photo"
                                        type="file"
                                        accept="image/jpeg,image/jpg,image/png,image/webp"
                                        onChange={handlePhotoChange}
                                        disabled={loading}
                                        className="edit-rector-file-input"
                                    />
                                    <p className="edit-rector-photo-hint">
                                        {photo
                                            ? `Selected: ${photo.name}`
                                            : "Supported formats: JPG, PNG, WEBP. Maximum file size: 5 MB."}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="edit-rector-section">
                            <div className="edit-rector-section-head">
                                <span className="edit-rector-section-icon">
                                    <EditRectorIcon name="user" size={16} />
                                </span>
                                <h3>Personal Information</h3>
                            </div>

                            <div className="edit-rector-form-grid">
                                <div className="edit-rector-field">
                                    <label htmlFor="rector_id">
                                        Rector ID <span>*</span>
                                    </label>
                                    <input
                                        id="rector_id"
                                        name="rector_id"
                                        type="text"
                                        className={fieldErrors.rector_id ? "hm-field-invalid" : ""}
                                        value={form.rector_id}
                                        onChange={handleChange}
                                        disabled={loading}
                                        placeholder="Enter rector ID"
                                        required
                                    />
                                    <FieldError message={fieldErrors.rector_id} />
                                </div>

                                <div className="edit-rector-field">
                                    <label htmlFor="name">
                                        Full Name <span>*</span>
                                    </label>
                                    <input
                                        id="name"
                                        name="name"
                                        type="text"
                                        className={fieldErrors.name ? "hm-field-invalid" : ""}
                                        value={form.name}
                                        onChange={handleChange}
                                        disabled={loading}
                                        placeholder="Enter full name"
                                        required
                                    />
                                    <FieldError message={fieldErrors.name} />
                                </div>

                                <div className="edit-rector-field">
                                    <label htmlFor="email">
                                        Email Address <span>*</span>
                                    </label>
                                    <input
                                        id="email"
                                        name="email"
                                        type="email"
                                        className={fieldErrors.email ? "hm-field-invalid" : ""}
                                        value={form.email}
                                        onChange={handleChange}
                                        disabled={loading}
                                        placeholder="Enter email address"
                                        required
                                    />
                                    <FieldError message={fieldErrors.email} />
                                </div>

                                <div className="edit-rector-field">
                                    <label htmlFor="mobile">
                                        Mobile Number
                                    </label>
                                    <input
                                        id="mobile"
                                        name="mobile"
                                        type="tel"
                                        value={form.mobile}
                                        onChange={handleChange}
                                        disabled={loading}
                                        placeholder="Enter mobile number"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="edit-rector-section">
                            <div className="edit-rector-section-head">
                                <span className="edit-rector-section-icon">
                                    <EditRectorIcon name="shield" size={16} />
                                </span>
                                <h3>Account Information</h3>
                            </div>

                            <div className="edit-rector-form-grid">
                                <div className="edit-rector-field">
                                    <label htmlFor="password">
                                        New Password
                                    </label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        value={form.password}
                                        onChange={handleChange}
                                        disabled={loading}
                                        placeholder="Leave blank to keep current password"
                                        className="edit-rector-password-input"
                                    />
                                    <small className="edit-rector-field-note">
                                        Leave blank to keep the current
                                        password.
                                    </small>
                                </div>

                                <div className="edit-rector-field">
                                    <label htmlFor="status">Status</label>
                                    <select
                                        id="status"
                                        name="status"
                                        value={form.status}
                                        onChange={handleChange}
                                        disabled={loading}
                                    >
                                        <option value="active">Active</option>
                                        <option value="inactive">
                                            Inactive
                                        </option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="edit-rector-section">
                            <div className="edit-rector-section-head">
                                <span className="edit-rector-section-icon">
                                    <EditRectorIcon name="briefcase" size={16} />
                                </span>
                                <h3>Employment Information</h3>
                            </div>

                            <div className="edit-rector-form-grid">
                                <div className="edit-rector-field">
                                    <label htmlFor="salary">
                                        Monthly Salary <span>*</span>
                                    </label>
                                    <div className="edit-rector-currency-input">
                                        <span className="edit-rector-currency-prefix">
                                            ₹
                                        </span>
                                        <input
                                            id="salary"
                                            name="salary"
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            className={fieldErrors.salary ? "hm-field-invalid" : ""}
                                            value={form.salary}
                                            onChange={handleChange}
                                            disabled={loading}
                                            placeholder="Enter monthly salary"
                                            required
                                        />
                                    </div>
                                    <FieldError message={fieldErrors.salary} />
                                </div>
                            </div>
                        </div>

                        <div className="edit-rector-form-actions">
                            <button
                                type="button"
                                className="edit-rector-cancel"
                                onClick={() => navigate("/admin/rectors")}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="edit-rector-submit"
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
