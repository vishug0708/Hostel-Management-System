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
import { isCricketBoxStaffRole } from "../../components/cricketPortalUtils";
import "./EditStaff.css";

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
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/staff/${normalized}`;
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

function EditStaffIcon({ name, size = 18 }) {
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

function EditStaff() {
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
    const [grounds, setGrounds] = useState([]);
    const [selectedGroundIds, setSelectedGroundIds] = useState([]);
    const [useCustomRole, setUseCustomRole] = useState(false);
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

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const fetchInitialData = async () => {
            try {
                setLoading(true);

                const [staffRes, groundsRes] = await Promise.all([
                    fetch(`${API_URL}/api/admin/staff/${id}`, {
                        method: "GET",
                        headers: { Authorization: `Bearer ${token}` }
                    }),
                    fetch(`${API_URL}/api/admin/cricket-grounds`, {
                        headers: { Authorization: `Bearer ${token}` }
                    }).catch(() => null)
                ]);

                if (staffRes.status === 401 || staffRes.status === 403) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const staffData = await staffRes.json();
                if (!staffRes.ok || !staffData.success) {
                    throw new Error(
                        staffData.message || "Failed to fetch staff."
                    );
                }

                if (groundsRes && groundsRes.ok) {
                    const groundsData = await groundsRes.json();
                    if (
                        !cancelled &&
                        groundsData.success &&
                        Array.isArray(groundsData.grounds)
                    ) {
                        setGrounds(groundsData.grounds);
                    }
                }

                if (cancelled) return;

                const member = staffData.staff;
                const resolvedRole = isCricketBoxStaffRole(member.role)
                    ? "cricket_box_staff"
                    : member.role || "";
                const isPreset = PRESET_STAFF_ROLES.some(
                    (r) => r.value === resolvedRole
                );

                setUseCustomRole(Boolean(resolvedRole) && !isPreset);
                setSelectedGroundIds(
                    Array.isArray(member.assigned_ground_ids)
                        ? member.assigned_ground_ids.map((gid) => Number(gid))
                        : []
                );

                setForm({
                    staff_id: member.staff_id || "",
                    name: member.name || "",
                    email: member.email || "",
                    mobile: member.mobile || "",
                    password: "",
                    role: resolvedRole,
                    status: String(member.status || "active").toLowerCase(),
                    salary: member.salary ?? ""
                });

                setPhotoPreview(getPhotoUrl(member.photo));
                setPhotoBroken(false);
            } catch (err) {
                console.error("Fetch Staff Error:", err);
                if (!cancelled) {
                    toast.error(err.message || "Unable to load staff.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(fetchInitialData);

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

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const nextErrors = {};
        if (!form.staff_id.trim()) nextErrors.staff_id = "Staff ID is required.";
        if (!form.name.trim()) nextErrors.name = "Full name is required.";
        if (!form.email.trim()) nextErrors.email = "Email address is required.";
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
            body.append("role", form.role.trim());
            body.append(
                "status",
                form.status === "inactive" ? "inactive" : "active"
            );
            body.append("salary", form.salary);

            if (form.password) {
                body.append("password", form.password);
            }

            if (photo) {
                body.append("photo", photo);
            }

            if (isCricketBoxStaffRole(form.role)) {
                body.append(
                    "assigned_ground_ids",
                    JSON.stringify(selectedGroundIds)
                );
            } else {
                body.append("assigned_ground_ids", JSON.stringify([]));
            }

            const response = await fetch(`${API_URL}/api/admin/staff/${id}`, {
                method: "PUT",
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
                throw new Error(data.message || "Failed to update staff.");
            }

            toast.success("Staff updated successfully.");

            if (data.staff) {
                const updatedStaff = data.staff;
                setForm((previous) => ({
                    ...previous,
                    staff_id: updatedStaff.staff_id ?? previous.staff_id,
                    name: updatedStaff.name ?? previous.name,
                    email: updatedStaff.email ?? previous.email,
                    mobile: updatedStaff.mobile ?? previous.mobile,
                    role: updatedStaff.role ?? previous.role,
                    status: updatedStaff.status ?? previous.status,
                    salary: updatedStaff.salary ?? previous.salary,
                    password: ""
                }));

                if (updatedStaff.photo) {
                    setPhotoPreview(getPhotoUrl(updatedStaff.photo));
                    setPhotoBroken(false);
                }
            }

            setPhoto(null);
            const fileInput = document.getElementById("staff-photo");
            if (fileInput) {
                fileInput.value = "";
            }
        } catch (err) {
            console.error("Edit Staff Error:", err);
            toast.error(err.message || "Unable to update staff.");
        } finally {
            setSaving(false);
        }
    };

    const initials = getInitials(form.name);
    const showPreviewImage = Boolean(photoPreview) && !photoBroken;

    return (
        <div className="edit-staff-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="edit-staff-main">
                <header className="edit-staff-header">
                    <div className="edit-staff-header-text">
                        <span className="edit-staff-eyebrow">
                            STAFF MANAGEMENT
                        </span>
                        <h1>Edit Staff</h1>
                        <p>
                            Update staff profile, role, password and monthly
                            salary.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="edit-staff-back"
                        onClick={() => navigate("/admin/staff")}
                    >
                        <EditStaffIcon name="arrow-left" size={16} />
                        <span>Back to Staff</span>
                    </button>
                </header>

                <section className="edit-staff-card">
                    <div className="edit-staff-banner">
                        <div className="edit-staff-banner-icon">
                            <EditStaffIcon name="user-cog" size={22} />
                        </div>
                        <div className="edit-staff-banner-copy">
                            <h2>Staff Profile Configuration</h2>
                            <p>
                                Update personal contact details, role assignment,
                                account status and salary.
                            </p>
                        </div>
                    </div>

                    {loading && (
                        <div
                            className="edit-staff-inline-loading"
                            role="status"
                        >
                            Loading staff details...
                        </div>
                    )}

                    <form ref={formRef} noValidate className="edit-staff-form" onSubmit={handleSubmit}>
                        <div className="edit-staff-section">
                            <div className="edit-staff-section-head">
                                <span className="edit-staff-section-icon">
                                    <EditStaffIcon name="user" size={16} />
                                </span>
                                <h3>Staff Photo</h3>
                            </div>

                            <div className="edit-staff-photo-box">
                                <div className="edit-staff-photo-preview">
                                    {showPreviewImage ? (
                                        <img
                                            src={photoPreview}
                                            alt={form.name || "Staff"}
                                            onError={() => setPhotoBroken(true)}
                                        />
                                    ) : initials ? (
                                        <span className="edit-staff-initials">
                                            {initials}
                                        </span>
                                    ) : (
                                        <EditStaffIcon name="user" size={28} />
                                    )}
                                </div>

                                <div className="edit-staff-photo-info">
                                    <label
                                        htmlFor="staff-photo"
                                        className="edit-staff-upload-btn"
                                    >
                                        <EditStaffIcon
                                            name="upload"
                                            size={15}
                                        />
                                        <span>Upload Photo</span>
                                    </label>
                                    <input
                                        id="staff-photo"
                                        type="file"
                                        accept="image/*"
                                        onChange={handlePhotoChange}
                                        disabled={loading}
                                        className="edit-staff-file-input"
                                    />
                                    <p className="edit-staff-photo-hint">
                                        {photo
                                            ? `Selected: ${photo.name}`
                                            : "Supported formats: JPG, PNG, WEBP. Maximum file size: 5 MB."}
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="edit-staff-section">
                            <div className="edit-staff-section-head">
                                <span className="edit-staff-section-icon">
                                    <EditStaffIcon name="user" size={16} />
                                </span>
                                <h3>Personal Information</h3>
                            </div>

                            <div className="edit-staff-form-grid">
                                <div className="edit-staff-field">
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
                                        disabled={loading}
                                        placeholder="Enter staff ID"
                                        required
                                    />
                                    <FieldError message={fieldErrors.staff_id} />
                                </div>

                                <div className="edit-staff-field">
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

                                <div className="edit-staff-field">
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

                                <div className="edit-staff-field">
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

                        <div className="edit-staff-section">
                            <div className="edit-staff-section-head">
                                <span className="edit-staff-section-icon">
                                    <EditStaffIcon name="shield" size={16} />
                                </span>
                                <h3>Account Information</h3>
                            </div>

                            <div className="edit-staff-form-grid">
                                <div className="edit-staff-field">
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
                                        className="edit-staff-password-input"
                                    />
                                    <small className="edit-staff-field-note">
                                        Leave blank to keep the current
                                        password.
                                    </small>
                                </div>

                                <div className="edit-staff-field">
                                    <label htmlFor="role">
                                        Staff Role <span>*</span>
                                    </label>
                                    <select
                                        id="role"
                                        name="role"
                                        value={
                                            useCustomRole
                                                ? "__custom__"
                                                : form.role
                                        }
                                        disabled={loading}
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

                                    {useCustomRole && (
                                        <input
                                            name="role"
                                            type="text"
                                            className="edit-staff-custom-role"
                                            value={form.role}
                                            onChange={handleChange}
                                            disabled={loading}
                                            placeholder="Enter custom role"
                                            required
                                        />
                                    )}
                                </div>

                                <div className="edit-staff-field">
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

                                {isCricketBoxStaffRole(form.role) && (
                                    <div className="edit-staff-field edit-staff-field--full">
                                        <label>
                                            Assigned Cricket Grounds{" "}
                                            <span>*</span>
                                        </label>
                                        {grounds.length === 0 ? (
                                            <p className="edit-staff-field-note">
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
                                                                disabled={
                                                                    loading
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

                        <div className="edit-staff-section">
                            <div className="edit-staff-section-head">
                                <span className="edit-staff-section-icon">
                                    <EditStaffIcon name="briefcase" size={16} />
                                </span>
                                <h3>Employment Information</h3>
                            </div>

                            <div className="edit-staff-form-grid">
                                <div className="edit-staff-field">
                                    <label htmlFor="salary">
                                        Monthly Salary <span>*</span>
                                    </label>
                                    <div className="edit-staff-currency-input">
                                        <span className="edit-staff-currency-prefix">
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

                        <div className="edit-staff-form-actions">
                            <button
                                type="button"
                                className="edit-staff-cancel"
                                onClick={() => navigate("/admin/staff")}
                                disabled={saving}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="edit-staff-submit"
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

export default EditStaff;
