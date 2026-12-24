import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchStudentByIdCached,
    getCachedStudentById,
    isStudentActive
} from "./studentCache";
import { StudentAvatar, StudentIcon } from "./studentUi";
import "./StudentManagement.css";

const API_URL = API_ORIGIN;

function ViewStudent() {
    const navigate = useNavigate();
    const { id } = useParams();

    const initial = useMemo(() => getCachedStudentById(id), [id]);
    const [student, setStudent] = useState(() => initial.data || null);
    const [loading, setLoading] = useState(() => !initial.data);
    const [error, setError] = useState("");

    const loadStudent = useCallback(
        async ({ background = false } = {}) => {
            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }

            try {
                if (!background) setError("");
                const data = await fetchStudentByIdCached({
                    apiUrl: API_URL,
                    token,
                    id
                });
                setStudent(data);
                setError("");
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                console.error("View Student Error:", err);
                if (!background || !student) {
                    setError(err.message || "Unable to load student.");
                }
            } finally {
                setLoading(false);
            }
        },
        [id, navigate, student]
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

    const active = isStudentActive(student);

    return (
        <div className="sm-page">
            <AdminSidebar showMobileBar />

            <main className="sm-main">
                <header className="sm-topbar">
                    <div>
                        <span className="sm-eyebrow">STUDENT DETAILS</span>
                        <h1>{student ? student.name : "Student Profile"}</h1>
                        <p>Complete personal and academic record from the hostel database.</p>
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
                        {student && (
                            <button
                                type="button"
                                className="sm-btn-primary"
                                onClick={() => navigate(`/admin/students/edit/${student.id}`)}
                            >
                                <StudentIcon name="square-pen" size={16} />
                                <span>Edit Student</span>
                            </button>
                        )}
                    </div>
                </header>

                {error && !student ? (
                    <section className="sm-card">
                        <div className="sm-card-body">
                            <div className="sm-alert sm-alert-error" role="alert">
                                {error}
                            </div>
                        </div>
                    </section>
                ) : loading && !student ? (
                    <section className="sm-card">
                        <div className="sm-card-body">
                            <div className="sm-kv-grid">
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                    <div key={n} className="sm-kv-item">
                                        <div className="sm-skeleton-line" style={{ width: "40%", marginBottom: 8 }} />
                                        <div className="sm-skeleton-line" style={{ width: "75%" }} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                ) : (
                    <section className="sm-card">
                        <div className="sm-banner">
                            <div className="sm-banner-avatar">
                                <StudentAvatar
                                    photo={student.photo}
                                    name={student.name}
                                    size={88}
                                />
                            </div>

                            <div className="sm-banner-info">
                                <h2>{student.name}</h2>
                                <p>
                                    STU-{String(student.id).padStart(4, "0")} · {student.hostel || "Hostel"}
                                </p>
                                <span>{student.email}</span>
                            </div>

                            <div>
                                <span className={active ? "sm-badge-active" : "sm-badge-cancelled"}>
                                    {active ? "Active Admission" : "Cancelled"}
                                </span>
                            </div>
                        </div>

                        <div className="sm-card-body">
                            <div>
                                <h3 className="sm-section-title">Personal Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Full Name</span>
                                        <strong>{student.name || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Date of Birth</span>
                                        <strong>{student.date_of_birth || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Gender</span>
                                        <strong>{student.gender || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Student ID</span>
                                        <strong>STU-{String(student.id).padStart(4, "0")}</strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Contact Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Email Address</span>
                                        <strong>{student.email || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Mobile Number</span>
                                        <strong>{student.mobile || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item" style={{ gridColumn: "1 / -1" }}>
                                        <span>Permanent Address</span>
                                        <strong>{student.address || student.permanent_address || "Not Provided"}</strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Academic Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>College Name</span>
                                        <strong>{student.college || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Course</span>
                                        <strong>{student.course || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Admission Year</span>
                                        <strong>{student.admission_year || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Current Semester</span>
                                        <strong>
                                            {student.current_semester
                                                ? String(student.current_semester).startsWith("Semester")
                                                    ? student.current_semester
                                                    : `Semester ${student.current_semester}`
                                                : "Not Assigned"}
                                        </strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Hostel Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Hostel Name</span>
                                        <strong>{student.hostel || "Not Assigned"}</strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Room and Bed Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Room Number</span>
                                        <strong>{student.room_no || "Not Assigned"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Block</span>
                                        <strong>{student.block || "Not Assigned"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Bed Number</span>
                                        <strong>{student.bed_no ? `Bed ${student.bed_no}` : "Not Assigned"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Room Type</span>
                                        <strong>{student.room_type || "Not Assigned"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Allocation Date</span>
                                        <strong>{student.allocation_date || "Not Assigned"}</strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Parent / Guardian Information</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Parent / Guardian Name</span>
                                        <strong>{student.parent_name || student.guardian_name || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Guardian Mobile Number</span>
                                        <strong>{student.parent_mobile || student.guardian_mobile || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Guardian Email Address</span>
                                        <strong>{student.parent_email || "Not Provided"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Relationship</span>
                                        <strong>{student.guardian_relationship || "Not Provided"}</strong>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <h3 className="sm-section-title">Account Status</h3>
                                <div className="sm-kv-grid">
                                    <div className="sm-kv-item">
                                        <span>Account Status</span>
                                        <strong>{student.status || "Active"}</strong>
                                    </div>
                                    <div className="sm-kv-item">
                                        <span>Admission Status</span>
                                        <strong>{student.admission_status || student.status || "Active"}</strong>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>
                )}

            </main>
        </div>
    );
}

export default ViewStudent;
