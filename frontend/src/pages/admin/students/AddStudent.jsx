import { API_ORIGIN } from "../../../services/environment.js";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import PasswordInput from "../../components/common/PasswordInput";
import { invalidateStudentCache } from "./studentCache";
import { StudentAvatar, StudentIcon } from "./studentUi";
import "./StudentManagement.css";

const API_URL = API_ORIGIN;
const GENDER_OPTIONS = ["Male", "Female", "Other", "Prefer not to say"];
const COLLEGE_COURSES = {
    AMPICS: ["BCA", "MCA"],
    VMPCS: ["BBA", "MBA"],
    UVPCE: ["B.Tech", "M.Tech"],
    BSPP: [
        "Diploma Civil",
        "Diploma Electrical",
        "Diploma Mechanical",
        "Diploma Mechatronics",
        "Diploma Computer Engineering",
        "Diploma Information Technology"
    ],
    DCS: ["BSc.IT (CS)", "BSc.IT (DA)", "BSc.IT (AI/ML)", "BSc.IT (CA&IT)"],
    IOT: ["B.Tech", "M.Tech", "Diploma Engineering"]
};
const COLLEGE_OPTIONS = Object.keys(COLLEGE_COURSES);

const RELATIONSHIP_OPTIONS = [
    "Father",
    "Mother",
    "Brother",
    "Sister",
    "Uncle",
    "Aunt",
    "Grandfather",
    "Grandmother",
    "Guardian",
    "Other"
];

function AddStudent() {
    const navigate = useNavigate();
    const photoInputRef = useRef(null);
    const objectUrlRef = useRef("");
    const [customCourse, setCustomCourse] = useState("");

    const admissionYears = useMemo(() => {
        const currentYear = new Date().getFullYear();
        return Array.from({ length: 11 }, (_, idx) => currentYear - idx);
    }, []);

    const [formData, setFormData] = useState({
        name: "",
        date_of_birth: "",
        gender: "",
        email: "",
        mobile: "",
        address: "",
        college: "",
        course: "",
        admission_year: "",
        current_semester: "",
        hostel: "",
        parent_name: "",
        parent_mobile: "",
        parent_email: "",
        guardian_relationship: "",
        password: "",
        confirm_password: "",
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
        if (name === "college") {
            setCustomCourse("");
            setFormData((prev) => ({ ...prev, college: value, course: "" }));
        } else {
            setFormData((prev) => ({ ...prev, [name]: value }));
        }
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

        if (formData.parent_mobile.trim() && !/^[0-9]{10}$/.test(formData.parent_mobile.trim())) {
            setError("Guardian mobile number must contain exactly 10 digits.");
            return;
        }

        if (formData.date_of_birth) {
            const todayIso = new Date().toISOString().slice(0, 10);
            if (formData.date_of_birth > todayIso) {
                setError("Date of birth cannot be in the future.");
                return;
            }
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
            body.append("date_of_birth", formData.date_of_birth);
            body.append("gender", formData.gender);
            body.append("email", formData.email.trim().toLowerCase());
            body.append("mobile", formData.mobile.trim());
            body.append("address", formData.address.trim());
            body.append("college", formData.college.trim());
            const finalCourse =
                formData.course === "__OTHER__" ? customCourse.trim() : formData.course.trim();
            if (!finalCourse) {
                setError("Please select or enter a course.");
                setSubmitting(false);
                return;
            }
            body.append("course", finalCourse);
            body.append("admission_year", formData.admission_year);
            body.append("current_semester", formData.current_semester);
            body.append("hostel", formData.hostel.trim());
            body.append("parent_name", formData.parent_name.trim());
            body.append("parent_mobile", formData.parent_mobile.trim());
            body.append("parent_email", formData.parent_email.trim().toLowerCase());
            body.append("guardian_relationship", formData.guardian_relationship);
            body.append("password", formData.password);
            body.append("confirm_password", formData.confirm_password);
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
                        <p>Register a new hostel student with complete profile and portal credentials.</p>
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
                                    <label htmlFor="as-dob">Date of Birth</label>
                                    <input
                                        id="as-dob"
                                        type="date"
                                        name="date_of_birth"
                                        max={new Date().toISOString().slice(0, 10)}
                                        className="sm-input"
                                        value={formData.date_of_birth}
                                        onChange={handleChange}
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-gender">Gender</label>
                                    <select
                                        id="as-gender"
                                        name="gender"
                                        className="sm-input"
                                        value={formData.gender}
                                        onChange={handleChange}
                                    >
                                        <option value="">Select gender</option>
                                        {GENDER_OPTIONS.map((g) => (
                                            <option key={g} value={g}>{g}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Contact Information</h3>
                            <div className="sm-form-grid">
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
                                <div className="sm-field" style={{ gridColumn: "1 / -1" }}>
                                    <label htmlFor="as-address">Permanent Address</label>
                                    <textarea
                                        id="as-address"
                                        name="address"
                                        rows={3}
                                        className="sm-input"
                                        style={{ height: "auto", paddingTop: 10, paddingBottom: 10 }}
                                        value={formData.address}
                                        onChange={handleChange}
                                        placeholder="Enter permanent residential address"
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Academic Information</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-college">College Name *</label>
                                    <select
                                        id="as-college"
                                        name="college"
                                        className="sm-input"
                                        value={formData.college}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="">Select college</option>
                                        {COLLEGE_OPTIONS.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-course">Course *</label>
                                    <select
                                        id="as-course"
                                        name="course"
                                        className="sm-input"
                                        value={formData.course}
                                        onChange={handleChange}
                                        disabled={!formData.college}
                                        required
                                    >
                                        <option value="">{formData.college ? "Select course" : "Select college first"}</option>
                                        {(COLLEGE_COURSES[formData.college] || []).map((cr) => (
                                            <option key={cr} value={cr}>{cr}</option>
                                        ))}
                                        {formData.college === "IOT" && (
                                            <option value="__OTHER__">Other (Enter manually)</option>
                                        )}
                                    </select>
                                </div>
                                {formData.college === "IOT" && formData.course === "__OTHER__" && (
                                    <div className="sm-field">
                                        <label htmlFor="as-custom-course">Custom Course Name *</label>
                                        <input
                                            id="as-custom-course"
                                            type="text"
                                            className="sm-input"
                                            value={customCourse}
                                            onChange={(e) => setCustomCourse(e.target.value)}
                                            placeholder="Enter course name"
                                            required
                                        />
                                    </div>
                                )}
                                <div className="sm-field">
                                    <label htmlFor="as-adm-year">Admission Year</label>
                                    <select
                                        id="as-adm-year"
                                        name="admission_year"
                                        className="sm-input"
                                        value={formData.admission_year}
                                        onChange={handleChange}
                                    >
                                        <option value="">Select admission year</option>
                                        {admissionYears.map((yr) => (
                                            <option key={yr} value={yr}>{yr}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-semester">Current Semester</label>
                                    <select
                                        id="as-semester"
                                        name="current_semester"
                                        className="sm-input"
                                        value={formData.current_semester}
                                        onChange={handleChange}
                                    >
                                        <option value="">Select semester</option>
                                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map((sem) => (
                                            <option key={sem} value={sem}>Semester {sem}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Hostel Information</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-hostel">Hostel Name *</label>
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
                            <h3 className="sm-section-title">Parent / Guardian Information</h3>
                            <div className="sm-form-grid">
                                <div className="sm-field">
                                    <label htmlFor="as-parent-name">Parent / Guardian Full Name</label>
                                    <input
                                        id="as-parent-name"
                                        type="text"
                                        name="parent_name"
                                        className="sm-input"
                                        value={formData.parent_name}
                                        onChange={handleChange}
                                        placeholder="Enter parent / guardian name"
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-parent-mobile">Guardian Mobile Number</label>
                                    <input
                                        id="as-parent-mobile"
                                        type="text"
                                        name="parent_mobile"
                                        className="sm-input"
                                        value={formData.parent_mobile}
                                        onChange={handleChange}
                                        placeholder="10-digit guardian mobile"
                                        maxLength={10}
                                    />
                                </div>
                                <div className="sm-field">
                                    <label htmlFor="as-parent-email">Guardian Email Address *</label>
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
                                <div className="sm-field">
                                    <label htmlFor="as-relationship">Relationship</label>
                                    <select
                                        id="as-relationship"
                                        name="guardian_relationship"
                                        className="sm-input"
                                        value={formData.guardian_relationship}
                                        onChange={handleChange}
                                    >
                                        <option value="">Select relationship</option>
                                        {RELATIONSHIP_OPTIONS.map((rel) => (
                                            <option key={rel} value={rel}>{rel}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="sm-section-title">Account Information</h3>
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
            </main>
        </div>
    );
}

export default AddStudent;
