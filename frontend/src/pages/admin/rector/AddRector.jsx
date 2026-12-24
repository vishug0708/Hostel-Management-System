import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import PasswordInput from "../../components/common/PasswordInput";
import {
    FieldError,
    focusFirstInvalidField,
    useToast
} from "../../components/common/ToastContext";
import "./AddRector.css";

const API_URL = API_ORIGIN;

function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

function AddRectorIcon({ name, size = 18 }) {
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
        case "user-plus":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="19" y1="8" x2="19" y2="14" />
                    <line x1="22" y1="11" x2="16" y2="11" />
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
        default:
            return null;
    }
}

export default function AddRector() {
    const navigate = useNavigate();
    const toast = useToast();
    const formRef = useRef(null);
    const [file, setFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [fieldErrors, setFieldErrors] = useState({});
    const [saving, setSaving] = useState(false);

    const [form, setForm] = useState({
        rector_id: "",
        name: "",
        email: "",
        phone: "",
        password: "",
        confirmPassword: "",
        status: "active",
        salary: ""
    });

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
        }
    }, [navigate]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const handlePhotoChange = (e) => {
        const selected = e.target.files?.[0] || null;
        setFile(selected);
        setPhotoPreview(selected ? URL.createObjectURL(selected) : "");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;

        const nextErrors = {};
        if (!form.rector_id.trim()) nextErrors.rector_id = "Rector ID is required.";
        if (!form.name.trim()) nextErrors.name = "Full name is required.";
        if (!form.email.trim()) nextErrors.email = "Email address is required.";
        if (!form.password.trim()) nextErrors.password = "Password is required.";
        if (!form.confirmPassword.trim()) {
            nextErrors.confirmPassword = "Confirm Password is required.";
        } else if (form.password !== form.confirmPassword) {
            nextErrors.confirmPassword = "Passwords do not match.";
        }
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
            body.append("phone", form.phone.trim());
            body.append("password", form.password);
            body.append("status", form.status);
            body.append("salary", form.salary);

            if (file) {
                body.append("photo", file);
            }

            const response = await fetch(`${API_URL}/api/admin/rectors`, {
                method: "POST",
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
                throw new Error(data.message || "Failed to add rector.");
            }

            toast.success("Rector added successfully.");
            navigate("/admin/rectors");
        } catch (err) {
            console.error("Add Rector Error:", err);
            toast.error(err.message || "Unable to add rector.");
        } finally {
            setSaving(false);
        }
    };

    const initials = getInitials(form.name);

    return (
        <div className="add-rector-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="add-rector-main">
                <header className="add-rector-header">
                    <div className="add-rector-header-text">
                        <span className="add-rector-eyebrow">
                            RECTOR MANAGEMENT
                        </span>
                        <h1>Add Rector</h1>
                        <p>Create a new rector account for the hostel.</p>
                    </div>

                    <button
                        type="button"
                        className="add-rector-back"
                        onClick={() => navigate("/admin/rectors")}
                    >
                        <AddRectorIcon name="arrow-left" size={16} />
                        <span>Back to Rectors</span>
                    </button>
                </header>

                <section className="add-rector-card">
                    <div className="add-rector-banner">
                        <div className="add-rector-banner-icon">
                            <AddRectorIcon name="user-plus" size={22} />
                        </div>
                        <div className="add-rector-banner-copy">
                            <h2>Add New Rector</h2>
                            <p>
                                Enter rector profile details, account
                                credentials and monthly salary information.
                            </p>
                        </div>
                    </div>

                    <form ref={formRef} noValidate className="add-rector-form" onSubmit={handleSubmit}>
                        <div className="add-rector-section">
                            <div className="add-rector-section-head">
                                <span className="add-rector-section-icon">
                                    <AddRectorIcon name="user" size={16} />
                                </span>
                                <h3>Rector Photo</h3>
                            </div>

                            <div className="add-rector-photo-box">
                                <div className="add-rector-photo-preview">
                                    {photoPreview ? (
                                        <img
                                            src={photoPreview}
                                            alt="Rector preview"
                                        />
                                    ) : initials ? (
                                        <span className="add-rector-initials">
                                            {initials}
                                        </span>
                                    ) : (
                                        <AddRectorIcon name="user" size={28} />
                                    )}
                                </div>

                                <div className="add-rector-photo-info">
                                    <label
                                        htmlFor="rector-photo"
                                        className="add-rector-upload-btn"
                                    >
                                        <AddRectorIcon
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
                                        className="add-rector-file-input"
                                    />
                                    <p className="add-rector-photo-hint">
                                        {file
                                            ? `Selected: ${file.name}`
                                            : "Supported formats: JPG, PNG, WEBP. Maximum file size: 5 MB."}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="add-rector-section">
                            <div className="add-rector-section-head">
                                <span className="add-rector-section-icon">
                                    <AddRectorIcon name="user" size={16} />
                                </span>
                                <h3>Personal Information</h3>
                            </div>

                            <div className="add-rector-form-grid">
                                <div className="add-rector-field">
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
                                        placeholder="Enter rector ID"
                                        required
                                    />
                                    <FieldError message={fieldErrors.rector_id} />
                                </div>

                                <div className="add-rector-field">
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
                                        placeholder="Enter full name"
                                        required
                                    />
                                    <FieldError message={fieldErrors.name} />
                                </div>

                                <div className="add-rector-field">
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
                                        placeholder="Enter email address"
                                        required
                                    />
                                    <FieldError message={fieldErrors.email} />
                                </div>

                                <div className="add-rector-field">
                                    <label htmlFor="phone">Mobile Number</label>
                                    <input
                                        id="phone"
                                        name="phone"
                                        type="tel"
                                        value={form.phone}
                                        onChange={handleChange}
                                        placeholder="Enter mobile number"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="add-rector-section">
                            <div className="add-rector-section-head">
                                <span className="add-rector-section-icon">
                                    <AddRectorIcon name="shield" size={16} />
                                </span>
                                <h3>Account Information</h3>
                            </div>

                            <div className="add-rector-form-grid">
                                <div className="add-rector-field">
                                    <label htmlFor="password">
                                        Password <span>*</span>
                                    </label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        value={form.password}
                                        onChange={handleChange}
                                        placeholder="Enter password"
                                        className={`add-rector-password-input${fieldErrors.password ? " hm-field-invalid" : ""}`}
                                        required
                                    />
                                    <FieldError message={fieldErrors.password} />
                                </div>

                                <div className="add-rector-field">
                                    <label htmlFor="confirmPassword">
                                        Confirm Password <span>*</span>
                                    </label>
                                    <PasswordInput
                                        id="confirmPassword"
                                        name="confirmPassword"
                                        value={form.confirmPassword}
                                        onChange={handleChange}
                                        placeholder="Confirm password"
                                        className={`add-rector-password-input${fieldErrors.confirmPassword ? " hm-field-invalid" : ""}`}
                                        required
                                    />
                                    <FieldError message={fieldErrors.confirmPassword} />
                                </div>

                                <div className="add-rector-field">
                                    <label htmlFor="status">Status</label>
                                    <input
                                        id="status"
                                        type="text"
                                        value="Active"
                                        readOnly
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="add-rector-section">
                            <div className="add-rector-section-head">
                                <span className="add-rector-section-icon">
                                    <AddRectorIcon name="briefcase" size={16} />
                                </span>
                                <h3>Employment Information</h3>
                            </div>

                            <div className="add-rector-form-grid">
                                <div className="add-rector-field">
                                    <label htmlFor="salary">
                                        Monthly Salary <span>*</span>
                                    </label>
                                    <div className="add-rector-currency-input">
                                        <span className="add-rector-currency-prefix">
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
                                            placeholder="Enter monthly salary"
                                            required
                                        />
                                    </div>
                                    <FieldError message={fieldErrors.salary} />
                                </div>
                            </div>
                        </div>

                        <div className="add-rector-form-actions">
                            <button
                                type="button"
                                className="add-rector-cancel"
                                onClick={() => navigate("/admin/rectors")}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="add-rector-submit"
                                disabled={saving}
                            >
                                {saving ? "Adding Rector..." : "Add Rector"}
                            </button>
                        </div>
                    </form>
                </section>
            </main>
        </div>
    );
}
