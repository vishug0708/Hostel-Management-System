import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../components/admin/AdminSidebar";
import "./AdminProfile.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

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
    return `${API_URL}/uploads/admins/${normalized}`;
}

function getAdminInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "AD";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

function ProfileIcon({ name }) {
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
        case "camera":
            return (
                <svg {...props}>
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" />
                    <circle cx="12" cy="13" r="3.5" />
                </svg>
            );
        case "lock":
            return (
                <svg {...props}>
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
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
        default:
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                </svg>
            );
    }
}

function AdminProfile() {
    const navigate = useNavigate();
    const photoInputRef = useRef(null);
    const objectUrlRef = useRef("");

    const [admin, setAdmin] = useState(null);
    const [initialAdmin, setInitialAdmin] = useState(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [photoFile, setPhotoFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [photoError, setPhotoError] = useState(false);

    useEffect(() => {
        return () => {
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, []);

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const fetchAdminProfile = async () => {
            try {
                const response = await fetch(`${API_URL}/api/admin/profile`, {
                    method: "GET",
                    headers: { Authorization: `Bearer ${token}` }
                });

                if (response.status === 401 || response.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const data = await response.json();
                if (!response.ok || !data.success) {
                    throw new Error(data.message || "Unable to load admin profile.");
                }

                const adminData = data.admin;
                setAdmin(adminData);
                setInitialAdmin(adminData);
                setPhotoPreview(getPhotoUrl(adminData?.photo));
                setPhotoError(false);

                localStorage.setItem("admin", JSON.stringify(adminData));
            } catch (fetchErr) {
                console.error("Admin Profile Error:", fetchErr);
                const savedAdmin = localStorage.getItem("admin");
                if (savedAdmin) {
                    try {
                        const savedData = JSON.parse(savedAdmin);
                        setAdmin(savedData);
                        setInitialAdmin(savedData);
                        setPhotoPreview(getPhotoUrl(savedData?.photo));
                        setPhotoError(false);
                    } catch (parseError) {
                        console.error("Admin data parse error:", parseError);
                        setError("Unable to load admin profile.");
                    }
                } else {
                    setError("Unable to load admin profile.");
                }
            } finally {
                setLoading(false);
            }
        };

        fetchAdminProfile();
    }, [navigate]);

    const handleChange = (e) => {
        setAdmin((prev) => ({ ...prev, [e.target.name]: e.target.value }));
        setMessage("");
        setError("");
    };

    const handlePhotoChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setMessage("");
        setError("");

        if (!file.type.startsWith("image/")) {
            setError("Please select a valid image file (JPG, PNG, or WEBP).");
            e.target.value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError("Photo size must be 5 MB or less.");
            e.target.value = "";
            return;
        }

        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
        }
        const nextUrl = URL.createObjectURL(file);
        objectUrlRef.current = nextUrl;

        setPhotoFile(file);
        setPhotoPreview(nextUrl);
        setPhotoError(false);
    };

    const handleCancel = () => {
        if (!initialAdmin) return;
        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
            objectUrlRef.current = "";
        }
        setAdmin({ ...initialAdmin });
        setPhotoFile(null);
        setPhotoPreview(getPhotoUrl(initialAdmin.photo));
        setPhotoError(false);
        setMessage("");
        setError("");
        if (photoInputRef.current) {
            photoInputRef.current.value = "";
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;

        setMessage("");
        setError("");

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const cleanName = String(admin?.name || "").trim();
        const cleanEmail = String(admin?.email || "").trim();
        const cleanPhone = String(admin?.phone || "").trim();

        if (!cleanName || !cleanEmail || !cleanPhone) {
            setError("Full Name, Email Address, and Phone Number are required.");
            return;
        }

        try {
            setSaving(true);
            const body = new FormData();
            body.append("name", cleanName);
            body.append("email", cleanEmail);
            body.append("phone", cleanPhone);
            if (photoFile) {
                body.append("photo", photoFile);
            }

            const response = await fetch(`${API_URL}/api/admin/profile`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}` },
                body
            });
            const data = await response.json();

            if (!response.ok || !data.success) {
                setError(data.message || "Profile update failed.");
                return;
            }

            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
                objectUrlRef.current = "";
            }

            const updatedAdmin = data.admin || {
                ...admin,
                name: cleanName,
                email: cleanEmail,
                phone: cleanPhone,
                photo: data.photo || admin.photo
            };

            setAdmin(updatedAdmin);
            setInitialAdmin(updatedAdmin);
            setPhotoPreview(getPhotoUrl(updatedAdmin.photo));
            setPhotoError(false);
            setPhotoFile(null);
            if (photoInputRef.current) {
                photoInputRef.current.value = "";
            }

            const oldAdmin = JSON.parse(localStorage.getItem("admin") || "{}");
            localStorage.setItem("admin", JSON.stringify({ ...oldAdmin, ...updatedAdmin }));
            window.dispatchEvent(new Event("admin-profile-updated"));
            setMessage("Profile updated successfully.");
        } catch (err) {
            console.error("Update Admin Profile Error:", err);
            setError("Cannot connect to backend server.");
        } finally {
            setSaving(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    if (loading) {
        return (
            <div className="admin-profile-page">
                <AdminSidebar showMobileBar onLogout={handleLogout} />
                <main className="admin-profile-main">
                    <div className="admin-profile-state-card">
                        <p>Loading admin profile...</p>
                    </div>
                </main>
            </div>
        );
    }

    if (!admin) {
        return (
            <div className="admin-profile-page">
                <AdminSidebar showMobileBar onLogout={handleLogout} />
                <main className="admin-profile-main">
                    <div className="admin-profile-state-card">
                        <h2>Unable to Load Profile</h2>
                        <p>{error || "Admin profile not found."}</p>
                        <button
                            type="button"
                            className="save-profile-btn"
                            onClick={() => navigate("/admin/dashboard")}
                        >
                            Back to Dashboard
                        </button>
                    </div>
                </main>
            </div>
        );
    }

    const initials = getAdminInitials(admin.name);
    const showPhoto = Boolean(photoPreview) && !photoError;

    return (
        <div className="admin-profile-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="admin-profile-main">
                <header className="admin-profile-header">
                    <div>
                        <span className="admin-profile-eyebrow">ADMINISTRATION</span>
                        <h1>Admin Profile</h1>
                        <p>View and manage your administrator account information.</p>
                    </div>

                    <button
                        type="button"
                        className="profile-header-avatar"
                        onClick={() => photoInputRef.current?.click()}
                        title="Change profile photo"
                        aria-label="Change profile photo"
                    >
                        {showPhoto ? (
                            <img
                                src={photoPreview}
                                alt=""
                                onError={() => setPhotoError(true)}
                            />
                        ) : (
                            <span className="profile-header-initials">{initials}</span>
                        )}
                    </button>
                </header>

                <section className="admin-profile-card">
                    <div className="admin-profile-top">
                        <div className="admin-profile-avatar-wrap">
                            <button
                                type="button"
                                className="admin-profile-avatar"
                                onClick={() => photoInputRef.current?.click()}
                                title="Upload profile photo"
                                aria-label="Upload profile photo"
                            >
                                {showPhoto ? (
                                    <img
                                        src={photoPreview}
                                        alt=""
                                        onError={() => setPhotoError(true)}
                                    />
                                ) : (
                                    <span className="admin-profile-initials">{initials}</span>
                                )}
                                <span className="avatar-camera" aria-hidden="true">
                                    <ProfileIcon name="camera" />
                                </span>
                            </button>
                            <input
                                ref={photoInputRef}
                                className="profile-photo-input"
                                type="file"
                                accept="image/*"
                                onChange={handlePhotoChange}
                            />
                        </div>

                        <div className="admin-profile-identity">
                            <div className="admin-profile-identity-meta">
                                <h2>{admin.name}</h2>
                                <p>Administrator</p>
                                <span>Admin ID: #{admin.id}</span>
                            </div>
                            <div className="admin-profile-upload-actions">
                                <button
                                    type="button"
                                    className="upload-photo-btn"
                                    onClick={() => photoInputRef.current?.click()}
                                >
                                    <span className="upload-photo-icon">
                                        <ProfileIcon name="upload" />
                                    </span>
                                    <span>{photoFile ? "Change Photo" : "Upload Photo"}</span>
                                </button>
                                <small>JPG, PNG, WEBP • Max 5 MB</small>
                            </div>
                        </div>
                    </div>

                    <form className="admin-profile-form" onSubmit={handleSubmit}>
                        <div className="profile-section-heading">
                            <h3>Personal Information</h3>
                            <span>Update your administrator name, email address, and contact number</span>
                        </div>

                        <div className="profile-form-grid">
                            <div className="profile-form-group">
                                <label htmlFor="admin-name">Full Name</label>
                                <input
                                    id="admin-name"
                                    type="text"
                                    name="name"
                                    value={admin.name || ""}
                                    onChange={handleChange}
                                    placeholder="Enter your full name"
                                    required
                                />
                            </div>
                            <div className="profile-form-group">
                                <label htmlFor="admin-email">Email Address</label>
                                <input
                                    id="admin-email"
                                    type="email"
                                    name="email"
                                    value={admin.email || ""}
                                    onChange={handleChange}
                                    placeholder="Enter your email address"
                                    required
                                />
                            </div>
                            <div className="profile-form-group profile-form-group-phone">
                                <label htmlFor="admin-phone">Phone Number</label>
                                <input
                                    id="admin-phone"
                                    type="text"
                                    name="phone"
                                    value={admin.phone || ""}
                                    onChange={handleChange}
                                    placeholder="Enter your phone number"
                                    required
                                />
                            </div>
                        </div>

                        <div className="profile-password-info">
                            <span className="profile-password-icon" aria-hidden="true">
                                <ProfileIcon name="lock" />
                            </span>
                            <div className="profile-password-text">
                                <strong>Password &amp; Security</strong>
                                <p>Update your password regularly to keep your administrator account secure.</p>
                            </div>
                            <button
                                type="button"
                                className="profile-password-btn"
                                onClick={() => navigate("/admin/change-password")}
                            >
                                Change Password
                            </button>
                        </div>

                        {message && (
                            <div className="profile-success" role="status">
                                {message}
                            </div>
                        )}
                        {error && (
                            <div className="profile-error" role="alert">
                                {error}
                            </div>
                        )}

                        <div className="profile-form-actions">
                            <button
                                type="button"
                                className="cancel-profile-btn"
                                onClick={handleCancel}
                                disabled={saving}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="save-profile-btn"
                                disabled={saving}
                            >
                                {saving ? "Saving..." : "Save Changes"}
                            </button>
                        </div>
                    </form>
                </section>

                <footer className="admin-profile-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default AdminProfile;
