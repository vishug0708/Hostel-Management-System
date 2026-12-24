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
import { isCricketBoxStaffRole } from "../../components/cricketPortalUtils";
import "./AddStaff.css";

const PRESET_STAFF_ROLES = [
    { value: "Electrical", label: "Electrical" },
    { value: "Plumbing", label: "Plumbing" },
    { value: "Carpenter", label: "Carpenter" },
    { value: "Cleaning", label: "Cleaning" },
    { value: "IT", label: "IT" },
    { value: "Maintenance", label: "Maintenance" },
    { value: "cricket_box_staff", label: "Cricket Box Staff" }
];

const API_URL = API_ORIGIN;

function AddStaffIcon({ name, size = 18 }) {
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

function AddStaff() {
    const navigate = useNavigate();
    const toast = useToast();
    const formRef = useRef(null);

    const [form, setForm] = useState({
        staff_id: "",
        name: "",
        email: "",
        mobile: "",
        password: "",
        role: "",
        status: "active",
        salary: ""
    });
    const [photo, setPhoto] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [grounds, setGrounds] = useState([]);
    const [selectedGroundIds, setSelectedGroundIds] = useState([]);
    const [useCustomRole, setUseCustomRole] = useState(false);
    const [saving, setSaving] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const fetchCricketGrounds = async () => {
            try {
                const response = await fetch(
                    `${API_URL}/api/admin/cricket-grounds`,
                    {
                        headers: { Authorization: `Bearer ${token}` }
                    }
                );
                const data = await response.json();
                if (
                    !cancelled &&
                    response.ok &&
                    data.success &&
                    Array.isArray(data.grounds)
                ) {
                    setGrounds(data.grounds);
                }
            } catch {
                // Non-blocking
            }
        };

        Promise.resolve().then(fetchCricketGrounds);

        return () => {
            cancelled = true;
        };
    }, [navigate]);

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
        } else {
            setPhotoPreview("");
        }
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving) return;

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const nextErrors = {};
        if (!form.staff_id.trim()) nextErrors.staff_id = "Staff ID is required.";
        if (!form.name.trim()) nextErrors.name = "Full name is required.";
        if (!form.email.trim()) nextErrors.email = "Email address is required.";
        if (!form.password) nextErrors.password = "Password is required.";
        if (!form.role.trim()) nextErrors.role = "Staff role is required.";
        if (form.salary === "" || Number(form.salary) < 0) {
            nextErrors.salary = "Valid monthly salary is required.";
        }
        if (isCricketBoxStaffRole(form.role) && selectedGroundIds.length === 0) {
            nextErrors.assigned_ground_ids =
                "Assign at least one Cricket Ground.";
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
            body.append("staff_id", form.staff_id.trim());
            body.append("name", form.name.trim());
            body.append("email", form.email.trim());
            body.append("mobile", form.mobile.trim());
            body.append("password", form.password);
            body.append("role", form.role.trim());
            body.append("status", "active");
            body.append("salary", form.salary);

            if (photo) {
                body.append("photo", photo);
            }

            if (isCricketBoxStaffRole(form.role)) {
                body.append(
                    "assigned_ground_ids",
                    JSON.stringify(selectedGroundIds)
                );
            }

            const response = await fetch(`${API_URL}/api/admin/staff`, {
                method: "POST",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                body
            });

            const data = await response.json();

            if (!response.ok || !data.success) {
                if (data.errors && typeof data.errors === "object") {
                    setFieldErrors(data.errors);
                    focusFirstInvalidField(data.errors, formRef.current);
                }
                throw new Error(data.message || "Failed to add staff.");
            }

            toast.success("Staff added successfully.");
            setForm({
                staff_id: "",
                name: "",
                email: "",
                mobile: "",
                password: "",
                role: "",
                status: "active",
                salary: ""
            });
            setPhoto(null);
            setPhotoPreview("");
            setSelectedGroundIds([]);
            setUseCustomRole(false);
            setFieldErrors({});

            const fileInput = document.getElementById("staff-photo");
            if (fileInput) {
                fileInput.value = "";
            }
        } catch (err) {
            console.error("Add Staff Error:", err);
            toast.error(err.message || "Unable to add staff.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="add-staff-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="add-staff-main">
                <header className="add-staff-header">
                    <div className="add-staff-header-text">
                        <span className="add-staff-eyebrow">
                            STAFF MANAGEMENT
                        </span>
                        <h1>Add Staff</h1>
                        <p>Create a new staff account for the hostel.</p>
                    </div>

                    <button
                        type="button"
                        className="add-staff-back"
                        onClick={() => navigate("/admin/staff")}
                    >
                        <AddStaffIcon name="arrow-left" size={16} />
                        <span>Back to Staff</span>
                    </button>
                </header>

                <section className="add-staff-card">
                    <div className="add-staff-banner">
                        <div className="add-staff-banner-icon">
                            <AddStaffIcon name="user-plus" size={22} />
                        </div>
                        <div className="add-staff-banner-copy">
                            <h2>Add New Staff</h2>
                            <p>
                                Enter staff profile details, role permissions and
                                monthly salary information.
                            </p>
                        </div>
                    </div>

                    <form ref={formRef} noValidate className="add-staff-form" onSubmit={handleSubmit}>
                        <div className="add-staff-section">
                            <div className="add-staff-section-head">
                                <span className="add-staff-section-icon">
                                    <AddStaffIcon name="user" size={16} />
                                </span>
                                <h3>Staff Photo</h3>
                            </div>

                            <div className="add-staff-photo-box">
                                <div className="add-staff-photo-preview">
                                    {photoPreview ? (
                                        <img
                                            src={photoPreview}
                                            alt="Staff preview"
                                        />
                                    ) : (
                                        <AddStaffIcon name="user" size={28} />
                                    )}
                                </div>

                                <div className="add-staff-photo-info">
                                    <label
                                        htmlFor="staff-photo"
                                        className="add-staff-upload-btn"
                                    >
                                        <AddStaffIcon name="upload" size={15} />
                                        <span>Upload Photo</span>
                                    </label>
                                    <input
                                        id="staff-photo"
                                        type="file"
                                        accept="image/*"
                                        onChange={handlePhotoChange}
                                        className="add-staff-file-input"
                                    />
                                    <p className="add-staff-photo-hint">
                                        {photo
                                            ? `Selected: ${photo.name}`
                                            : "Supported formats: JPG, PNG, WEBP. Maximum file size: 5 MB."}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="add-staff-section">
                            <div className="add-staff-section-head">
                                <span className="add-staff-section-icon">
                                    <AddStaffIcon name="user" size={16} />
                                </span>
                                <h3>Personal Information</h3>
                            </div>

                            <div className="add-staff-form-grid">
                                <div className="add-staff-field">
                                    <label htmlFor="staff_id">
                                        Staff ID <span>*</span>
                                    </label>
                                    <input
                                        id="staff_id"
                                        name="staff_id"
                                        type="text"
                                        className={fieldErrors.staff_id ? "hm-field-invalid" : ""}
                                        value={form.staff_id}
                                        onChange={handleChange}
                                        placeholder="Enter staff ID"
                                        required
                                    />
                                    <FieldError message={fieldErrors.staff_id} />
                                </div>

                                <div className="add-staff-field">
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

                                <div className="add-staff-field">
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

                                <div className="add-staff-field">
                                    <label htmlFor="mobile">
                                        Mobile Number
                                    </label>
                                    <input
                                        id="mobile"
                                        name="mobile"
                                        type="tel"
                                        value={form.mobile}
                                        onChange={handleChange}
                                        placeholder="Enter mobile number"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="add-staff-section">
                            <div className="add-staff-section-head">
                                <span className="add-staff-section-icon">
                                    <AddStaffIcon name="shield" size={16} />
                                </span>
                                <h3>Account Information</h3>
                            </div>

                            <div className="add-staff-form-grid">
                                <div className="add-staff-field">
                                    <label htmlFor="password">
                                        Password <span>*</span>
                                    </label>
                                    <PasswordInput
                                        id="password"
                                        name="password"
                                        value={form.password}
                                        onChange={handleChange}
                                        placeholder="Enter password"
                                        className={`add-staff-password-input${fieldErrors.password ? " hm-field-invalid" : ""}`}
                                        required
                                    />
                                    <FieldError message={fieldErrors.password} />
                                </div>

                                <div className="add-staff-field">
                                    <label htmlFor="role">
                                        Staff Role <span>*</span>
                                    </label>
                                    <select
                                        id="role"
                                        name="role"
                                        className={fieldErrors.role ? "hm-field-invalid" : ""}
                                        value={
                                            useCustomRole
                                                ? "__custom__"
                                                : form.role
                                        }
                                        onChange={(e) => {
                                            const val = e.target.value;
                                            if (val === "__custom__") {
                                                setUseCustomRole(true);
                                                setForm((prev) => ({
                                                    ...prev,
                                                    role: ""
                                                }));
                                                setSelectedGroundIds([]);
                                            } else {
                                                setUseCustomRole(false);
                                                setForm((prev) => ({
                                                    ...prev,
                                                    role: val
                                                }));
                                                if (
                                                    !isCricketBoxStaffRole(val)
                                                ) {
                                                    setSelectedGroundIds([]);
                                                }
                                            }
                                        }}
                                        required={!useCustomRole}
                                    >
                                        <option value="">
                                            Select staff role
                                        </option>
                                        {PRESET_STAFF_ROLES.map((opt) => (
                                            <option
                                                key={opt.value}
                                                value={opt.value}
                                            >
                                                {opt.label}
                                            </option>
                                        ))}
                                        <option value="__custom__">
                                            Other (Custom Role)
                                        </option>
                                    </select>
                                    {!useCustomRole && <FieldError message={fieldErrors.role} />}

                                    {useCustomRole && (
                                        <>
                                            <input
                                                name="role"
                                                type="text"
                                                className={`add-staff-custom-role${fieldErrors.role ? " hm-field-invalid" : ""}`}
                                                value={form.role}
                                                onChange={handleChange}
                                                placeholder="Enter custom role"
                                                required
                                            />
                                            <FieldError message={fieldErrors.role} />
                                        </>
                                    )}
                                </div>

                                <div className="add-staff-field">
                                    <label htmlFor="status">Status</label>
                                    <input
                                        id="status"
                                        type="text"
                                        value="Active"
                                        readOnly
                                    />
                                </div>

                                {isCricketBoxStaffRole(form.role) && (
                                    <div className="add-staff-field add-staff-field--full">
                                        <label>
                                            Assigned Cricket Grounds{" "}
                                            <span>*</span>
                                        </label>
                                        {grounds.length === 0 ? (
                                            <p className="add-staff-field-note">
                                                No active cricket grounds found.
                                            </p>
                                        ) : (
                                            <div className="staff-grounds-checklist">
                                                {grounds.map((ground) => {
                                                    const gid = Number(
                                                        ground.id
                                                    );
                                                    const checked =
                                                        selectedGroundIds.includes(
                                                            gid
                                                        );
                                                    return (
                                                        <label
                                                            key={gid}
                                                            className={`staff-ground-option${
                                                                checked
                                                                    ? " selected"
                                                                    : ""
                                                            }`}
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={
                                                                    checked
                                                                }
                                                                onChange={() =>
                                                                    setSelectedGroundIds(
                                                                        (
                                                                            prev
                                                                        ) =>
                                                                            checked
                                                                                ? prev.filter(
                                                                                      (
                                                                                          idVal
                                                                                      ) =>
                                                                                          idVal !==
                                                                                          gid
                                                                                  )
                                                                                : [
                                                                                      ...prev,
                                                                                      gid
                                                                                  ]
                                                                    )
                                                                }
                                                            />
                                                            <span>
                                                                <strong>
                                                                    {
                                                                        ground.name
                                                                    }
                                                                </strong>
                                                                {ground.location
                                                                    ? ` (${ground.location})`
                                                                    : ""}
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="add-staff-section">
                            <div className="add-staff-section-head">
                                <span className="add-staff-section-icon">
                                    <AddStaffIcon name="briefcase" size={16} />
                                </span>
                                <h3>Employment Information</h3>
                            </div>

                            <div className="add-staff-form-grid">
                                <div className="add-staff-field">
                                    <label htmlFor="salary">
                                        Monthly Salary <span>*</span>
                                    </label>
                                    <div className="add-staff-currency-input">
                                        <span className="add-staff-currency-prefix">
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

                        <div className="add-staff-form-actions">
                            <button
                                type="button"
                                className="add-staff-cancel"
                                onClick={() => navigate("/admin/staff")}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="add-staff-submit"
                                disabled={saving}
                            >
                                {saving ? "Adding Staff..." : "Add Staff"}
                            </button>
                        </div>
                    </form>
                </section>
            </main>
        </div>
    );
}

export default AddStaff;
