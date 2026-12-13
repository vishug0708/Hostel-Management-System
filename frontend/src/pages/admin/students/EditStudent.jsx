import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchStudentByIdCached,
    getCachedStudentById,
    invalidateStudentCache
} from "./studentCache";
import { StudentAvatar, StudentIcon } from "./studentUi";
import "./StudentManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function EditStudent() {
    const navigate = useNavigate();
    const { id } = useParams();
    const photoInputRef = useRef(null);
    const objectUrlRef = useRef("");

    const initial = useMemo(() => getCachedStudentById(id), [id]);

    const [formData, setFormData] = useState(() => ({
        name: initial.data?.name || "",
        email: initial.data?.email || "",
        mobile: initial.data?.mobile || "",
        parent_email: initial.data?.parent_email || "",
        college: initial.data?.college || "",
        course: initial.data?.course || "",
        hostel: initial.data?.hostel || "",
        photo: null
    }));

    const [loading, setLoading] = useState(() => !initial.data);
    const [saving, setSaving] = useState(false);
    const [photoPreview, setPhotoPreview] = useState(() => initial.data?.photo || "");
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    useEffect(() => {
        return () => {
            if (objectUrlRef.current) {
                URL.revokeObjectURL(objectUrlRef.current);
            }
        };
    }, []);

    const loadStudent = useCallback(
        async ({ background = false } = {}) => {
            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }

            try {
                if (!background) setError("");
                const student = await fetchStudentByIdCached({
                    apiUrl: API_URL,
                    token,
                    id
                });
                setFormData((prev) => ({
                    name: student.name || "",
                    email: student.email || "",
                    mobile: student.mobile || "",
                    parent_email: student.parent_email || "",
                    college: student.college || "",
                    course: student.course || "",
                    hostel: student.hostel || "",
                    photo: prev.photo
                }));
                if (!objectUrlRef.current) {
                    setPhotoPreview(student.photo || "");
                }
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                console.error("Fetch Student Error:", err);
                if (!background) {
                    setError(err.message || "Unable to load student.");
                }
            } finally {
                setLoading(false);
            }
        },
        [id, navigate]
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            if (initial.data) {
                loadStudent({ background: true });
            } else {
                loadStudent({ background: false });
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [initial.data, loadStudent]);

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
        if (saving) return;

        setError("");
        setSuccess("");

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (
            !formData.name.trim() ||
            !formData.email.trim() ||
            !formData.mobile.trim() ||
            !formData.parent_email.trim() ||
            !formData.college.trim() ||
            !formData.course.trim() ||
            !formData.hostel.trim()
        ) {
            setError("Please fill all required fields.");
            return;
        }

        if (!/^[0-9]{10}$/.test(formData.mobile.trim())) {
            setError("Mobile number must contain exactly 10 digits.");
            return;
        }

        try {
            setSaving(true);
            const body = new FormData();
            body.append("name", formData.name.trim());
            body.append("email", formData.email.trim());
            body.append("mobile", formData.mobile.trim());
            body.append("parent_email", formData.parent_email.trim());
            body.append("college", formData.college.trim());
            body.append("course", formData.course.trim());
            body.append("hostel", formData.hostel.trim());
            if (formData.photo) {
                body.append("photo", formData.photo);
            }

            const response = await fetch(`${API_URL}/api/admin/students/${id}`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}` },
                body
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) {
                setError(data.message || "Failed to update student.");
                return;
            }

            invalidateStudentCache(id);
            setSuccess("Student updated successfully.");
            navigate("/admin/students");
        } catch (err) {
            console.error("Update Student Error:", err);
            setError("Cannot connect to backend server.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="sm-page">
            <AdminSidebar showMobileBar />

            <main className="sm-main">
                <header className="sm-topbar">
                    <div>
                        <span className="sm-eyebrow">STUDENT MANAGEMENT</span>
                        <h1>Edit Student</h1>
                        <p>Update personal details, academic information, or profile photo.</p>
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

                {loading ? (
                    <section className="sm-card">
                        <div className="sm-card-body">
                            <div className="sm-form-grid">
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                    <div key={n} className="sm-field">
                                        <div className="sm-skeleton-line" style={{ width: "35%" }} />
                                        <div className="sm-skeleton-line" style={{ height: 44 }} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                ) : (
                    <form className="sm-card" onSubmit={handleSubmit}>
                        <div className="sm-banner">
                            <div className="sm-banner-avatar">
                                <StudentAvatar
                                    photo={photoPreview}
                                    name={formData.name || "Student"}
                                    size={88}
                                />
                                <span className="sm-camera-badge" aria-hidden="true">
                                    <StudentIcon name="camera" size={15} />
                                </span>
                            </div>

                            <div className="sm-banner-info">
                                <h2>{formData.name || "Student"}</h2>
                                <p>STU-{String(id).padStart(4, "0")}</p>
                                <span>{formData.email}</span>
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
                                    <span>{formData.photo ? "Change Photo" : "Upload Photo"}</span>
                                </button>
                                <small>JPG, PNG, WEBP • Max 5 MB</small>
                            </div>
                        </div>

                        <div className="sm-card-body">
                            <div>
                                <h3 className="sm-section-title">Personal Information</h3>
                                <div className="sm-form-grid">
                                    <div className="sm-field">
                                        <label htmlFor="es-name">Full Name *</label>
                                        <input
                                            id="es-name"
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
                                        <label htmlFor="es-email">Email Address *</label>
                                        <input
                                            id="es-email"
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
                                        <label htmlFor="es-mobile">Mobile Number *</label>
                                        <input
                                            id="es-mobile"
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
                                        <label htmlFor="es-parent-email">Parent Email *</label>
                                        <input
                                            id="es-parent-email"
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
                                        <label htmlFor="es-college">College *</label>
                                        <input
                                            id="es-college"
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
                                        <label htmlFor="es-course">Course *</label>
                                        <input
                                            id="es-course"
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
                                        <label htmlFor="es-hostel">Hostel *</label>
                                        <input
                                            id="es-hostel"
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
                                    disabled={saving}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="sm-btn-primary"
                                    disabled={saving}
                                >
                                    <span>{saving ? "Saving Changes..." : "Save Changes"}</span>
                                </button>
                            </div>
                        </div>
                    </form>
                )}

                <footer className="sm-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default EditStudent;
