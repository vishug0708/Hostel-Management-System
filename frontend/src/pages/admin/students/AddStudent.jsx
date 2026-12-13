import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import PasswordInput from "../../components/common/PasswordInput";
import { invalidateStudentCache } from "./studentCache";
import { StudentAvatar, StudentIcon } from "./studentUi";
import "./StudentManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function AddStudent() {
    const navigate = useNavigate();
    const photoInputRef = useRef(null);
    const objectUrlRef = useRef("");

    const [formData, setFormData] = useState({
        name: "",
        email: "",
        mobile: "",
        password: "",
        confirm_password: "",
        parent_email: "",
        college: "",
        course: "",
        hostel: "",
        photo: null
    });

    const [photoPreview, setPhotoPreview] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        return () => {
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, []);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        setError("");
        setSuccess("");
    };

    const handlePhotoChange = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (!file.type.startsWith("image/")) {
            setError("Please select a valid image file.");
            e.target.value = "";
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setError("Photo size must be less than 5 MB.");
            e.target.value = "";
            return;
        }

        if (objectUrlRef.current) {
            URL.revokeObjectURL(objectUrlRef.current);
        }
        const nextUrl = URL.createObjectURL(file);
        objectUrlRef.current = nextUrl;

        setError("");
        setSuccess("");
        setFormData((prev) => ({ ...prev, photo: file }));
        setPhotoPreview(nextUrl);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        setError("");
        setSuccess("");

        if (
            !formData.name.trim() ||
            !formData.email.trim() ||
            !formData.mobile.trim() ||
            !formData.password ||
            !formData.confirm_password ||
            !formData.parent_email.trim() ||
            !formData.college.trim() ||
            !formData.course.trim() ||
            !formData.hostel.trim()
        ) {
            setError("Please fill all required fields.");
            return;
        }

        if (formData.password !== formData.confirm_password) {
            setError("Password and confirm password do not match.");
            return;
        }

        if (formData.password.length < 6) {
            setError("Password must be at least 6 characters.");
            return;
        }

        if (!/^[0-9]{10}$/.test(formData.mobile.trim())) {
            setError("Mobile number must contain exactly 10 digits.");
            return;
        }

        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(formData.email.trim()) || !emailRegex.test(formData.parent_email.trim())) {
            setError("Please enter valid email addresses.");
            return;
        }

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        try {
            setSubmitting(true);
            const body = new FormData();
            body.append("name", formData.name.trim());
            body.append("email", formData.email.trim());
            body.append("mobile", formData.mobile.trim());
            body.append("password", formData.password);
            body.append("confirm_password", formData.confirm_password);
            body.append("parent_email", formData.parent_email.trim());
            body.append("college", formData.college.trim());
            body.append("course", formData.course.trim());
            body.append("hostel", formData.hostel.trim());
            if (formData.photo) {
                body.append("photo", formData.photo);
            }

            const response = await fetch(`${API_URL}/api/admin/students`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) {
                setError(data.message || "Failed to add student.");
                return;
            }

            invalidateStudentCache();
            setSuccess("Student registered successfully.");
            navigate("/admin/students");
        } catch (err) {
            console.error("Add Student Error:", err);
            setError("Cannot connect to backend server.");
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="sm-page">
            <AdminSidebar showMobileBar />

            <main className="sm-main">
                <header className="sm-topbar">
                    <div>
                        <span className="sm-eyebrow">STUDENT REGISTRATION</span>
                        <h1>Add Student</h1>
                        <p>Register a new hostel student with profile photo and portal credentials.</p>
                    </div>

                    <div className="sm-topbar-actions">
                        <button
                            type="button"
                            className="sm-btn-secondary"
                            onClick={() => navigate("/admin/students")}
                        >
                            <StudentIcon name="arrow-left" size={16} />
                            <span>Back to Students</span>
                        </button>
                    </div>
                </header>

                <form className="sm-card" onSubmit={handleSubmit}>
                    <div className="sm-banner">
                        <div className="sm-banner-avatar">
                            <StudentAvatar
                                photo={photoPreview}
                                name={formData.name || "New Student"}
                                size={88}
                            />
                            <span className="sm-camera-badge" aria-hidden="true">
                                <StudentIcon name="camera" size={15} />
                            </span>
                        </div>

                        <div className="sm-banner-info">
                            <h2>{formData.name.trim() || "New Student Profile"}</h2>
                            <p>Student Photo</p>
                            <span>Upload a clear passport-style photo (optional)</span>
                        </div>

                        <div className="sm-banner-actions">
                            <input
                                ref={photoInputRef}
                                type="file"
                                accept="image/*"
                                onChange={handlePhotoChange}
                                style={{ display: "none" }}
                            />
                            <button
                                type="button"
                                className="sm-upload-btn"
                                onClick={() => photoInputRef.current?.click()}
                            >
                                <StudentIcon name="upload" size={15} />
                                <span>{formData.photo ? "Change Photo" : "Choose Photo"}</span>
                            </button>
                            <small>JPG, PNG, WEBP • Max 5 MB</small>
                        </div>
                    </div>

                    <div className="sm-card-body">
                        <div>
                            <h3 className="sm-section-title">Personal Information</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-name">Full Name *</label>
                                    <input
                                        id="as-name"
                                        type="text"
                                        name="name"
                                        className="sm-input"
                                        value={formData.name}
                                        onChange={handleChange}
                                        placeholder="Enter full name"
                                        required
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-email">Email Address *</label>
                                    <input
                                        id="as-email"
                                        type="email"
                                        name="email"
                                        className="sm-input"
                                        value={formData.email}
                                        onChange={handleChange}
                                        placeholder="Enter student email"
                                        required
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-mobile">Mobile Number *</label>
                                    <input
                                        id="as-mobile"
                                        type="text"
                                        name="mobile"
                                        className="sm-input"
                                        value={formData.mobile}
                                        onChange={handleChange}
                                        placeholder="10-digit mobile number"
                                        maxLength={10}
                                        required
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-parent-email">Parent Email *</label>
                                    <input
                                        id="as-parent-email"
                                        type="email"
                                        name="parent_email"
                                        className="sm-input"
                                        value={formData.parent_email}
                                        onChange={handleChange}
                                        placeholder="Enter parent email"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Academic Information</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-college">College *</label>
                                    <input
                                        id="as-college"
                                        type="text"
                                        name="college"
                                        className="sm-input"
                                        value={formData.college}
                                        onChange={handleChange}
                                        placeholder="Enter college name"
                                        required
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-course">Course *</label>
                                    <input
                                        id="as-course"
                                        type="text"
                                        name="course"
                                        className="sm-input"
                                        value={formData.course}
                                        onChange={handleChange}
                                        placeholder="Enter course / degree"
                                        required
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-hostel">Hostel *</label>
                                    <input
                                        id="as-hostel"
                                        type="text"
                                        name="hostel"
                                        className="sm-input"
                                        value={formData.hostel}
                                        onChange={handleChange}
                                        placeholder="Enter hostel name"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Account Security</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-password">Password *</label>
                                    <PasswordInput
                                        id="as-password"
                                        name="password"
                                        className="sm-input"
                                        value={formData.password}
                                        onChange={handleChange}
                                        placeholder="Enter password (min 6 chars)"
                                        autoComplete="new-password"
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-confirm">Confirm Password *</label>
                                    <PasswordInput
                                        id="as-confirm"
                                        name="confirm_password"
                                        className="sm-input"
                                        value={formData.confirm_password}
                                        onChange={handleChange}
                                        placeholder="Confirm password"
                                        autoComplete="new-password"
                                    />
                                </div>
                            </div>
                        </div>

                        {success && (
                            <div className="sm-alert sm-alert-success" role="status">
                                {success}
                            </div>
                        )}
                        {error && (
                            <div className="sm-alert sm-alert-error" role="alert">
                                {error}
                            </div>
                        )}

                        <div className="sm-form-actions">
                            <button
                                type="button"
                                className="sm-btn-secondary"
                                onClick={() => navigate("/admin/students")}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="sm-btn-primary"
                                disabled={submitting}
                            >
                                <StudentIcon name="plus" size={16} />
                                <span>{submitting ? "Adding Student..." : "Add Student"}</span>
                            </button>
                        </div>
                    </div>
                </form>

                <footer className="sm-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default AddStudent;
