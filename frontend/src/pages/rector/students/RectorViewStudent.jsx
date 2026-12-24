import { API_ORIGIN } from "../../../services/environment.js";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { formatPortalDate, getStudentInitials, resolveStudentPhotoUrl } from "../../components/student/studentPortalUtils";
import "./RectorViewStudent.css";

const API_URL = API_ORIGIN;

export default function RectorViewStudent() {
    const navigate = useNavigate();
    const { id } = useParams();

    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [photoError, setPhotoError] = useState(false);

    const loadStudent = useCallback(async () => {
        const token = localStorage.getItem("rectorToken");
        if (!token) {
            navigate("/rector/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            setError("");
            const res = await fetch(`${API_URL}/api/rector/students/${id}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                navigate("/rector/login", { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Unable to load student information.");
            }
            setStudent(data.student);
            setPhotoError(false);
        } catch (err) {
            setError(err.message || "Unable to load student information.");
        } finally {
            setLoading(false);
        }
    }, [id, navigate]);

    useEffect(() => {
        loadStudent();
    }, [loadStudent]);

    const photoUrl = !photoError ? resolveStudentPhotoUrl(student?.photo) : "";
    const formattedStudentId = student?.id ? `STU-${String(student.id).padStart(4, "0")}` : "Not Assigned";

    return (
        <div className="rvs-page">
            <header className="rvs-header">
                <button type="button" className="rvs-back-btn" onClick={() => navigate(-1)}>
                    ← Back
                </button>
                <div>
                    <span className="rvs-eyebrow">RECTOR PORTAL</span>
                    <h1>Student Information</h1>
                </div>
            </header>

            <main className="rvs-main">
                {loading ? (
                    <div className="rvs-state-card">Loading student information...</div>
                ) : error ? (
                    <div className="rvs-state-card rvs-error">{error}</div>
                ) : (
                    <>
                        <section className="rvs-banner">
                            <div className="rvs-avatar">
                                {photoUrl ? (
                                    <img
                                        src={photoUrl}
                                        alt={student?.name || "Student"}
                                        onError={() => setPhotoError(true)}
                                    />
                                ) : (
                                    <span>{getStudentInitials(student?.name)}</span>
                                )}
                            </div>
                            <div className="rvs-banner-meta">
                                <h2>{student?.name || "Not Provided"}</h2>
                                <p>{formattedStudentId} · {student?.hostel || "Not Assigned"}</p>
                                <span className="rvs-status-badge">{student?.status || "Active"}</span>
                            </div>
                        </section>

                        <div className="rvs-grid">
                            <section className="rvs-card">
                                <h3>Personal Information</h3>
                                <div className="rvs-kv">
                                    <div><small>Full Name</small><strong>{student?.name || "Not Provided"}</strong></div>
                                    <div><small>Student ID</small><strong>{formattedStudentId}</strong></div>
                                    <div><small>Date of Birth</small><strong>{student?.date_of_birth ? formatPortalDate(student.date_of_birth) : "Not Provided"}</strong></div>
                                    <div><small>Gender</small><strong>{student?.gender || "Not Provided"}</strong></div>
                                    <div><small>Student Status</small><strong>{student?.status || "Active"}</strong></div>
                                </div>
                            </section>

                            <section className="rvs-card">
                                <h3>Contact Information</h3>
                                <div className="rvs-kv">
                                    <div><small>Email Address</small><strong>{student?.email || "Not Provided"}</strong></div>
                                    <div><small>Mobile Number</small><strong>{student?.mobile || "Not Provided"}</strong></div>
                                    <div className="rvs-full"><small>Permanent Address</small><strong>{student?.permanent_address || student?.address || "Not Provided"}</strong></div>
                                </div>
                            </section>

                            <section className="rvs-card">
                                <h3>Academic Information</h3>
                                <div className="rvs-kv">
                                    <div><small>College Name</small><strong>{student?.college || "Not Provided"}</strong></div>
                                    <div><small>Course</small><strong>{student?.course || "Not Provided"}</strong></div>
                                    <div><small>Admission Year</small><strong>{student?.admission_year || "Not Provided"}</strong></div>
                                    <div><small>Current Semester</small><strong>{student?.current_semester || "Not Assigned"}</strong></div>
                                </div>
                            </section>

                            <section className="rvs-card">
                                <h3>Hostel &amp; Room Details</h3>
                                <div className="rvs-kv">
                                    <div><small>Hostel Name</small><strong>{student?.hostel || "Not Assigned"}</strong></div>
                                    <div><small>Room Number</small><strong>{student?.room_no || "Not Assigned"}</strong></div>
                                    <div><small>Block</small><strong>{student?.block || "Not Assigned"}</strong></div>
                                    <div><small>Bed Number</small><strong>{student?.bed_no ? `Bed ${student.bed_no}` : "Not Assigned"}</strong></div>
                                    <div><small>Room Type</small><strong>{student?.room_type || "Not Assigned"}</strong></div>
                                    <div><small>Allocation Date</small><strong>{student?.allocation_date ? formatPortalDate(student.allocation_date) : "Not Assigned"}</strong></div>
                                </div>
                            </section>

                            <section className="rvs-card rvs-wide">
                                <h3>Parent / Guardian Information</h3>
                                <div className="rvs-kv">
                                    <div><small>Guardian Name</small><strong>{student?.guardian_name || student?.parent_name || "Not Provided"}</strong></div>
                                    <div><small>Guardian Mobile</small><strong>{student?.guardian_mobile || student?.parent_mobile || "Not Provided"}</strong></div>
                                    <div><small>Guardian Email</small><strong>{student?.parent_email || "Not Provided"}</strong></div>
                                    <div><small>Guardian Relationship</small><strong>{student?.guardian_relationship || "Not Provided"}</strong></div>
                                </div>
                            </section>
                        </div>
                    </>
                )}
            </main>

            <footer className="rvs-footer">
                <span>© 2026 Hostel Management System. All rights reserved.</span>
                <span>Rector Panel</span>
            </footer>
        </div>
    );
}
