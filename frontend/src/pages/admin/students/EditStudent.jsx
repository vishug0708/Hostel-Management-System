import { API_ORIGIN } from "../../../services/environment.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import PasswordInput from "../../components/common/PasswordInput";
import {
    fetchStudentByIdCached,
    getCachedStudentById,
    invalidateStudentCache
} from "./studentCache";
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

function EditStudent() {
    const navigate = useNavigate();
    const { id } = useParams();
    const photoInputRef = useRef(null);
    const objectUrlRef = useRef("");

    const admissionYears = useMemo(() => {
        const currentYear = new Date().getFullYear();
        return Array.from({ length: 11 }, (_, idx) => currentYear - idx);
    }, []);

    const initial = useMemo(() => getCachedStudentById(id), [id]);

    const [formData, setFormData] = useState(() => ({
        name: initial.data?.name || "",
        date_of_birth: initial.data?.date_of_birth || "",
        gender: initial.data?.gender || "",
        email: initial.data?.email || "",
        mobile: initial.data?.mobile || "",
        address: initial.data?.address || initial.data?.permanent_address || "",
        college: initial.data?.college || "",
        course: initial.data?.course || "",
        admission_year: initial.data?.admission_year ? String(initial.data.admission_year) : "",
        current_semester: initial.data?.current_semester ? String(initial.data.current_semester) : "",
        hostel: initial.data?.hostel || "",
        parent_name: initial.data?.parent_name || initial.data?.guardian_name || "",
        parent_mobile: initial.data?.parent_mobile || initial.data?.guardian_mobile || "",
        parent_email: initial.data?.parent_email || "",
        guardian_relationship: initial.data?.guardian_relationship || "",
        password: "",
        confirm_password: "",
        photo: null
    }));

    const [loading, setLoading] = useState(() => !initial.data);
    const [saving, setSaving] = useState(false);
    const [photoPreview, setPhotoPreview] = useState(() => initial.data?.photo || "");
    const [customCourse, setCustomCourse] = useState("");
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
                    date_of_birth: student.date_of_birth ? String(student.date_of_birth).slice(0, 10) : "",
                    gender: student.gender || "",
                    email: student.email || "",
                    mobile: student.mobile || "",
                    address: student.address ?? student.permanent_address ?? "",
                    college: student.college || "",
                    course: student.course || "",
                    admission_year: student.admission_year ? String(student.admission_year) : "",
                    current_semester: student.current_semester_number
                        ? String(student.current_semester_number)
                        : student.current_semester
                          ? String(student.current_semester).replace(/^semester\s+/i, "")
                          : "",
                    hostel: student.hostel || "",
                    parent_name: student.parent_name ?? student.guardian_name ?? "",
                    parent_mobile: student.parent_mobile ?? student.guardian_mobile ?? "",
                    parent_email: student.parent_email || "",
                    guardian_relationship: student.guardian_relationship || "",
                    password: prev.password || "",
                    confirm_password: prev.confirm_password || "",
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

        if (formData.password) {
            if (formData.password.length < 6) {
                setError("New password must be at least 6 characters.");
                return;
            }
            if (formData.password !== formData.confirm_password) {
                setError("Password and confirm password do not match.");
                return;
            }
        }

        try {
            setSaving(true);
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
                setSaving(false);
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
            if (formData.password) {
                body.append("password", formData.password);
                body.append("confirm_password", formData.confirm_password);
            }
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
                        <p>Update personal details, academic information, guardian details, or profile photo.</p>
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
                                        <label htmlFor="es-dob">Date of Birth</label>
                                        <input
                                            id="es-dob"
                                            type="date"
                                            name="date_of_birth"
                                            max={new Date().toISOString().slice(0, 10)}
                                            className="sm-input"
                                            value={formData.date_of_birth}
                                            onChange={handleChange}
                                        />
                                    </div>
                                    <div className="sm-field">
                                        <label htmlFor="es-gender">Gender</label>
                                        <select
                                            id="es-gender"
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
                                    <div className="sm-field" style={{ gridColumn: "1 / -1" }}>
                                        <label htmlFor="es-address">Permanent Address</label>
                                        <textarea
                                            id="es-address"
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
                                        <label htmlFor="es-college">College Name *</label>
                                        <select
                                            id="es-college"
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
                                            {formData.college && !COLLEGE_OPTIONS.includes(formData.college) && (
                                                <option value={formData.college}>{formData.college}</option>
                                            )}
                                        </select>
                                    </div>
                                    <div className="sm-field">
                                        <label htmlFor="es-course">Course *</label>
                                        <select
                                            id="es-course"
                                            name="course"
                                            className="sm-input"
                                            value={formData.course}
                                            onChange={handleChange}
                                            required
                                        >
                                            <option value="">Select course</option>
                                            {(COLLEGE_COURSES[formData.college] || []).map((cr) => (
                                                <option key={cr} value={cr}>{cr}</option>
                                            ))}
                                            {formData.course &&
                                                formData.course !== "__OTHER__" &&
                                                !(COLLEGE_COURSES[formData.college] || []).includes(formData.course) && (
                                                    <option value={formData.course}>{formData.course}</option>
                                                )}
                                            {formData.college === "IOT" && (
                                                <option value="__OTHER__">Other (Enter manually)</option>
                                            )}
                                        </select>
                                    </div>
                                    {formData.college === "IOT" && formData.course === "__OTHER__" && (
                                        <div className="sm-field">
                                            <label htmlFor="es-custom-course">Custom Course Name *</label>
                                            <input
                                                id="es-custom-course"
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
                                        <label htmlFor="es-adm-year">Admission Year</label>
                                        <select
                                            id="es-adm-year"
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
                                        <label htmlFor="es-semester">Current Semester</label>
                                        <select
                                            id="es-semester"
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
                                        <label htmlFor="es-hostel">Hostel Name *</label>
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

                            <div>
                                <h3 className="sm-section-title">Parent / Guardian Information</h3>
                                <div className="sm-form-grid">
                                    <div className="sm-field">
                                        <label htmlFor="es-parent-name">Parent / Guardian Full Name</label>
                                        <input
                                            id="es-parent-name"
                                            type="text"
                                            name="parent_name"
                                            className="sm-input"
                                            value={formData.parent_name}
                                            onChange={handleChange}
                                            placeholder="Enter parent / guardian name"
                                        />
                                    </div>
                                    <div className="sm-field">
                                        <label htmlFor="es-parent-mobile">Guardian Mobile Number</label>
                                        <input
                                            id="es-parent-mobile"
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
                                        <label htmlFor="es-parent-email">Guardian Email Address *</label>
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
                                    <div className="sm-field">
                                        <label htmlFor="es-relationship">Relationship</label>
                                        <select
                                            id="es-relationship"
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
                                <h3 className="sm-section-title">Account Information (Optional Password Reset)</h3>
                                <div className="sm-form-grid">
                                    <div className="sm-field">
                                        <label htmlFor="es-password">New Password</label>
                                        <PasswordInput
                                            id="es-password"
                                            name="password"
                                            className="sm-input"
                                            value={formData.password}
                                            onChange={handleChange}
                                            placeholder="Leave blank to keep existing password"
                                            autoComplete="new-password"
                                        />
                                    </div>
                                    <div className="sm-field">
                                        <label htmlFor="es-confirm">Confirm New Password</label>
                                        <PasswordInput
                                            id="es-confirm"
                                            name="confirm_password"
                                            className="sm-input"
                                            value={formData.confirm_password}
                                            onChange={handleChange}
                                            placeholder="Confirm new password"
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
            </main>
        </div>
    );
}

export default EditStudent;
