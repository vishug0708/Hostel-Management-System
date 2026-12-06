import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import "./NewComplaint.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const VALID_CATEGORIES = [
    "Electrical",
    "Plumbing",
    "Carpenter",
    "Cleaning",
    "IT",
    "Maintenance"
];

function resolveUploadUrl(value, defaultFolder) {
    if (!value) return "";
    const trimmed = String(value).trim();
    if (
        trimmed.startsWith("data:") ||
        trimmed.startsWith("blob:") ||
        trimmed.startsWith("http://") ||
        trimmed.startsWith("https://")
    ) {
        return trimmed;
    }
    const normalized = trimmed.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    if (normalized.startsWith(`${defaultFolder}/`)) {
        return `${API_URL}/uploads/${normalized}`;
    }
    return `${API_URL}/uploads/${defaultFolder}/${normalized}`;
}

function getInitials(name, fallback = "S") {
    if (!name) return fallback;
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function PersonAvatar({ photo, folder, name, fallback = "S", className = "" }) {
    const [imgFailed, setImgFailed] = useState(false);
    const src = !imgFailed && photo ? resolveUploadUrl(photo, folder) : "";

    return (
        <div className={`newcomplaint-avatar ${className}`}>
            {src ? (
                <img src={src} alt={name || "Avatar"} onError={() => setImgFailed(true)} />
            ) : (
                <span>{getInitials(name, fallback)}</span>
            )}
        </div>
    );
}

function NewComplaint() {
    const navigate = useNavigate();

    const [student, setStudent] = useState(() => {
        try {
            const saved = localStorage.getItem("student");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [headerPhotoError, setHeaderPhotoError] = useState(false);

    const [backupStudents, setBackupStudents] = useState([]);
    const [backupSearch, setBackupSearch] = useState("");
    const [form, setForm] = useState({
        backup_student_id: "",
        category: "",
        subject: "",
        description: ""
    });
    const [attachment, setAttachment] = useState(null);
    const [attachmentPreview, setAttachmentPreview] = useState("");
    const fileInputRef = useRef(null);

    const [loading, setLoading] = useState(true);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [createdResult, setCreatedResult] = useState(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const getToken = () => localStorage.getItem("studentToken") || localStorage.getItem("token");

    const logout = useCallback(() => {
        setMobileMenuOpen(false);
        localStorage.removeItem("studentToken");
        localStorage.removeItem("token");
        localStorage.removeItem("student");
        navigate("/student/login", { replace: true });
    }, [navigate]);

    const parseJsonSafe = useCallback(async (response) => {
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.includes("application/json")) {
            throw new Error(`Unexpected server response (HTTP ${response.status}).`);
        }
        return response.json();
    }, []);

    const loadFormData = useCallback(async () => {
        const token = getToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        try {
            setLoading(true);
            setError("");

            const [profRes, backupRes] = await Promise.all([
                fetch(`${API_URL}/api/student/complaints/profile`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                fetch(`${API_URL}/api/student/complaints/backup-students`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            ]);

            if (profRes.status === 401 || backupRes.status === 401) {
                logout();
                return;
            }

            const profData = await parseJsonSafe(profRes);
            const backupData = await parseJsonSafe(backupRes);

            if (!profRes.ok || !profData.success) {
                throw new Error(profData.message || "Unable to load student information.");
            }
            if (!backupRes.ok || !backupData.success) {
                throw new Error(backupData.message || "Unable to load eligible backup students.");
            }

            setStudent(profData.student);
            localStorage.setItem("student", JSON.stringify(profData.student));
            setBackupStudents(Array.isArray(backupData.students) ? backupData.students : []);
        } catch (err) {
            console.error("Load Complaint Form Error:", err);
            setError(err.message || "Unable to load complaint submission form.");
        } finally {
            setLoading(false);
        }
    }, [logout, navigate, parseJsonSafe]);

    useEffect(() => {
        const timer = setTimeout(() => {
            loadFormData();
        }, 0);
        return () => clearTimeout(timer);
    }, [loadFormData]);

    useEffect(() => {
        return () => {
            if (attachmentPreview) {
                URL.revokeObjectURL(attachmentPreview);
            }
        };
    }, [attachmentPreview]);

    const filteredBackupStudents = useMemo(() => {
        const q = backupSearch.trim().toLowerCase();
        if (!q) return backupStudents;
        return backupStudents.filter((item) => {
            const nameMatch = String(item.name || "").toLowerCase().includes(q);
            const idMatch = String(item.id || "").includes(q);
            const roomMatch = String(item.room_no || "").toLowerCase().includes(q);
            return nameMatch || idMatch || roomMatch;
        });
    }, [backupSearch, backupStudents]);

    const selectedBackup = useMemo(() => {
        if (!form.backup_student_id) return null;
        return backupStudents.find((s) => String(s.id) === String(form.backup_student_id)) || null;
    }, [backupStudents, form.backup_student_id]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm((prev) => ({ ...prev, [name]: value }));
        setError("");
    };

    const handleAttachment = (e) => {
        const file = e.target.files?.[0] || null;
        if (attachmentPreview) {
            URL.revokeObjectURL(attachmentPreview);
            setAttachmentPreview("");
        }

        if (!file) {
            setAttachment(null);
            return;
        }

        const allowed = ["image/jpeg", "image/jpg", "image/png", "image/webp", "application/pdf"];
        if (!allowed.includes(file.type)) {
            e.target.value = "";
            setAttachment(null);
            setError("Only JPG, JPEG, PNG, WEBP and PDF files are allowed.");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            e.target.value = "";
            setAttachment(null);
            setError("Attachment must be 5 MB or smaller.");
            return;
        }

        setAttachment(file);
        if (file.type.startsWith("image/")) {
            setAttachmentPreview(URL.createObjectURL(file));
        }
        setError("");
    };

    const clearAttachment = () => {
        if (attachmentPreview) {
            URL.revokeObjectURL(attachmentPreview);
            setAttachmentPreview("");
        }
        setAttachment(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        setError("");

        const trimmedSubject = form.subject.trim();
        const trimmedDescription = form.description.trim();

        if (!form.backup_student_id) {
            setError("Selecting an eligible backup student is mandatory.");
            return;
        }
        if (student?.id && Number(form.backup_student_id) === Number(student.id)) {
            setError("You cannot select yourself as the backup student.");
            return;
        }
        if (!form.category || !VALID_CATEGORIES.includes(form.category)) {
            setError("Please select a valid complaint category.");
            return;
        }
        if (!trimmedSubject) {
            setError("Subject is required and cannot be blank.");
            return;
        }
        if (trimmedSubject.length > 200) {
            setError("Subject cannot exceed 200 characters.");
            return;
        }
        if (trimmedDescription.length < 5) {
            setError("Description is required (minimum 5 characters).");
            return;
        }

        const token = getToken();
        if (!token) {
            navigate("/student/login", { replace: true });
            return;
        }

        const body = new FormData();
        body.append("backup_student_id", form.backup_student_id);
        body.append("category", form.category);
        body.append("subject", trimmedSubject);
        body.append("description", trimmedDescription);
        if (attachment) body.append("attachment", attachment);

        try {
            setSubmitting(true);
            const response = await fetch(`${API_URL}/api/student/complaints`, {
                method: "POST",
                headers: { Authorization: `Bearer ${token}` },
                body
            });

            if (response.status === 401) {
                logout();
                return;
            }

            const data = await parseJsonSafe(response);
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Failed to submit complaint.");
            }

            setCreatedResult(data.complaint || { status: "Submitted" });
        } catch (err) {
            setError(err.message || "Unable to submit complaint.");
        } finally {
            setSubmitting(false);
        }
    };

    const studentPhoto = !headerPhotoError && student?.photo ? resolveUploadUrl(student.photo, "students") : "";
    const initials = getInitials(student?.name, "ST");

    return (
        <div className="newcomplaint-page">
            <StudentSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={logout}
            />

            <main className="newcomplaint-main">
                {/* MOBILE HEADER */}
                <header className="newcomplaint-mobile-header">
                    <div className="newcomplaint-mobile-left">
                        <button
                            type="button"
                            className="newcomplaint-mobile-menu"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open student menu"
                        >
                            ☰
                        </button>
                        <div className="newcomplaint-mobile-brand">
                            <div className="newcomplaint-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Student Portal</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="newcomplaint-mobile-photo"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {studentPhoto ? (
                            <img src={studentPhoto} alt="Student profile" onError={() => setHeaderPhotoError(true)} />
                        ) : (
                            <span>{initials}</span>
                        )}
                    </button>
                </header>

                {/* TOPBAR */}
                <header className="newcomplaint-topbar">
                    <div className="newcomplaint-heading">
                        <span className="newcomplaint-eyebrow">HOSTEL SERVICES</span>
                        <h1>Raise New Complaint</h1>
                        <p>
                            Select a backup student, describe your issue and submit. Eligible staff are assigned
                            automatically by category.
                        </p>
                    </div>

                    <button
                        type="button"
                        className="newcomplaint-desktop-photo-btn"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {studentPhoto ? (
                            <img src={studentPhoto} alt="Student profile" onError={() => setHeaderPhotoError(true)} />
                        ) : (
                            <span>{initials}</span>
                        )}
                    </button>
                </header>

                {error && (
                    <div className="newcomplaint-error-banner" role="alert">
                        <span>⚠️ {error}</span>
                        {loading && (
                            <button type="button" onClick={loadFormData}>
                                Try Again
                            </button>
                        )}
                    </div>
                )}

                {loading ? (
                    <section className="newcomplaint-loading-card">
                        <div className="newcomplaint-loader" />
                        <h2>Loading Complaint Form...</h2>
                        <p>Fetching your verified student details and eligible backup students.</p>
                    </section>
                ) : createdResult ? (
                    <section className="newcomplaint-success-card">
                        <div className="newcomplaint-success-icon">✅</div>
                        <h2>Complaint Submitted Successfully</h2>
                        <p>
                            Generated Complaint Code:{" "}
                            <strong className="newcomplaint-code-highlight">
                                {createdResult.complaint_code}
                            </strong>
                        </p>

                        <div className="newcomplaint-success-assignment">
                            {createdResult.assigned_staff_id ? (
                                <>
                                    <span className="newcomplaint-badge assigned">Staff Assigned Automatically</span>
                                    <div className="newcomplaint-person-box">
                                        <PersonAvatar
                                            photo={createdResult.assigned_staff_photo}
                                            folder="staff"
                                            name={createdResult.assigned_staff_name}
                                            fallback="ST"
                                        />
                                        <div>
                                            <strong>{createdResult.assigned_staff_name}</strong>
                                            <span>
                                                Role: {createdResult.assigned_staff_role || "Hostel Staff"} · ID:{" "}
                                                {createdResult.assigned_staff_code || `#${createdResult.assigned_staff_id}`}
                                            </span>
                                            <span>Mobile: {createdResult.assigned_staff_mobile || "—"}</span>
                                        </div>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <span className="newcomplaint-badge submitted">Status: Awaiting Assignment</span>
                                    <p className="newcomplaint-awaiting-msg">
                                        Your complaint has been saved and is awaiting active staff assignment.
                                    </p>
                                </>
                            )}
                        </div>

                        <div className="newcomplaint-success-actions">
                            <button
                                type="button"
                                className="newcomplaint-secondary-btn"
                                onClick={() => navigate("/student/complaints")}
                            >
                                Back to My Complaints
                            </button>
                            {createdResult.id && (
                                <button
                                    type="button"
                                    className="newcomplaint-primary-btn"
                                    onClick={() => navigate(`/student/complaints/view/${createdResult.id}`)}
                                >
                                    View Complaint Details →
                                </button>
                            )}
                        </div>
                    </section>
                ) : (
                    <form className="newcomplaint-form" onSubmit={handleSubmit} noValidate>
                        {/* SECTION A: AUTHENTICATED STUDENT INFORMATION */}
                        <section className="newcomplaint-card">
                            <div className="newcomplaint-card-heading">
                                <span>A</span>
                                <div>
                                    <h2>Student Information</h2>
                                    <p>Verified details from your active student session (read-only).</p>
                                </div>
                            </div>

                            {student ? (
                                <div className="newcomplaint-student-readonly">
                                    <PersonAvatar
                                        photo={student.photo}
                                        folder="students"
                                        name={student.name}
                                        fallback="S"
                                        className="large"
                                    />
                                    <div className="newcomplaint-readonly-grid">
                                        <div>
                                            <small>Full Name</small>
                                            <strong>{student.name || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Student ID</small>
                                            <strong>#{student.id || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Mobile Number</small>
                                            <strong>{student.mobile || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Email Address</small>
                                            <strong>{student.email || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Hostel Block</small>
                                            <strong>{student.block ? `Block ${student.block}` : student.hostel || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Room Number</small>
                                            <strong>{student.room_no ? `Room ${student.room_no}` : "Unassigned"}</strong>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <p className="newcomplaint-muted">Student information unavailable.</p>
                            )}
                        </section>

                        {/* SECTION B: COMPLAINT INFORMATION */}
                        <section className="newcomplaint-card">
                            <div className="newcomplaint-card-heading">
                                <span>B</span>
                                <div>
                                    <h2>Complaint Information</h2>
                                    <p>
                                        Active staff matching your category with the lowest open workload is assigned
                                        automatically.
                                    </p>
                                </div>
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="category">
                                    Complaint Category <span className="req">*</span>
                                </label>
                                <select
                                    id="category"
                                    name="category"
                                    value={form.category}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">Select complaint category</option>
                                    {VALID_CATEGORIES.map((cat) => (
                                        <option key={cat} value={cat}>{cat}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="subject">
                                    Subject <span className="req">*</span>
                                </label>
                                <input
                                    id="subject"
                                    type="text"
                                    name="subject"
                                    value={form.subject}
                                    onChange={handleChange}
                                    maxLength={200}
                                    placeholder="Brief summary of the issue"
                                    required
                                />
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="description">
                                    Description <span className="req">*</span>
                                </label>
                                <textarea
                                    id="description"
                                    name="description"
                                    value={form.description}
                                    onChange={handleChange}
                                    rows={6}
                                    placeholder="Explain the issue, location, and relevant details clearly..."
                                    required
                                />
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="attachment">Attachment (Optional · JPG, PNG, WEBP, PDF up to 5 MB)</label>
                                <input
                                    ref={fileInputRef}
                                    id="attachment"
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp,.pdf"
                                    onChange={handleAttachment}
                                />
                                {attachment && (
                                    <div className="newcomplaint-attachment-preview">
                                        {attachmentPreview && (
                                            <img src={attachmentPreview} alt="Attachment preview" />
                                        )}
                                        <div>
                                            <strong>{attachment.name}</strong>
                                            <span>{(attachment.size / 1024).toFixed(1)} KB</span>
                                        </div>
                                        <button type="button" onClick={clearAttachment}>
                                            Remove
                                        </button>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* SECTION C: MANDATORY BACKUP STUDENT */}
                        <section className="newcomplaint-card">
                            <div className="newcomplaint-card-heading">
                                <span>C</span>
                                <div>
                                    <h2>Mandatory Backup Student</h2>
                                    <p>
                                        Choose a fellow hostel student with a verified email who can confirm OTP if you
                                        are unavailable.
                                    </p>
                                </div>
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="backup-search">Search Eligible Students</label>
                                <input
                                    id="backup-search"
                                    type="text"
                                    value={backupSearch}
                                    onChange={(e) => setBackupSearch(e.target.value)}
                                    placeholder="Filter by student name, ID or room number..."
                                />
                            </div>

                            <div className="newcomplaint-field-group">
                                <label htmlFor="backup_student_id">
                                    Select Backup Student <span className="req">*</span>
                                </label>
                                <select
                                    id="backup_student_id"
                                    name="backup_student_id"
                                    value={form.backup_student_id}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">Select backup student</option>
                                    {filteredBackupStudents.map((item) => (
                                        <option key={item.id} value={item.id}>
                                            {item.name} — ID #{item.id}
                                            {item.room_no ? ` (Room ${item.room_no})` : ""}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            {selectedBackup && (
                                <div className="newcomplaint-person-box backup">
                                    <PersonAvatar
                                        photo={selectedBackup.photo}
                                        folder="students"
                                        name={selectedBackup.name}
                                        fallback="BS"
                                        className="large"
                                    />
                                    <div className="newcomplaint-readonly-grid">
                                        <div>
                                            <small>Backup Student</small>
                                            <strong>{selectedBackup.name}</strong>
                                        </div>
                                        <div>
                                            <small>Student ID</small>
                                            <strong>#{selectedBackup.id}</strong>
                                        </div>
                                        <div>
                                            <small>Mobile Number (Masked)</small>
                                            <strong>{selectedBackup.mobile_masked || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Email Address (Masked)</small>
                                            <strong>{selectedBackup.email_masked || "—"}</strong>
                                        </div>
                                        <div>
                                            <small>Hostel Block</small>
                                            <strong>
                                                {selectedBackup.block
                                                    ? `Block ${selectedBackup.block}`
                                                    : selectedBackup.hostel || "—"}
                                            </strong>
                                        </div>
                                        <div>
                                            <small>Room Number</small>
                                            <strong>
                                                {selectedBackup.room_no ? `Room ${selectedBackup.room_no}` : "Unassigned"}
                                            </strong>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {backupStudents.length === 0 && (
                                <div className="newcomplaint-warning-box">
                                    ⚠️ No other eligible student with a verified email is available as backup. Complaint
                                    submission is disabled until an eligible backup student exists.
                                </div>
                            )}
                        </section>

                        {/* SECTION D: ACTIONS */}
                        <div className="newcomplaint-actions">
                            <button
                                type="button"
                                className="newcomplaint-secondary-btn"
                                onClick={() => navigate("/student/complaints")}
                                disabled={submitting}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="newcomplaint-primary-btn"
                                disabled={submitting || backupStudents.length === 0}
                            >
                                {submitting ? "Submitting Complaint..." : "Submit Complaint"}
                            </button>
                        </div>
                    </form>
                )}
            </main>
        </div>
    );
}

export default NewComplaint;
