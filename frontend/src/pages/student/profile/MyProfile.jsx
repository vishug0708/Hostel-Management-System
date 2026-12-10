import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import "./MyProfile.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const MyProfile = () => {
    const navigate = useNavigate();

    const [student, setStudent] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [menuOpen, setMenuOpen] = useState(false);

    const getStudentId = () => {
        const studentData = localStorage.getItem("student");

        if (studentData) {
            try {
                const data = JSON.parse(studentData);
                return data?.id || null;
            } catch (err) {
                console.error("Invalid student data:", err);
            }
        }

        return (
            localStorage.getItem("studentId") ||
            localStorage.getItem("student_id")
        );
    };

    const fetchProfile = async () => {
        try {
            setLoading(true);
            setError("");

            const studentId = getStudentId();

            if (!studentId) {
                setError(
                    "Student session not found. Please login again."
                );
                setLoading(false);
                return;
            }

            const token = localStorage.getItem("studentToken");
            const response = await fetch(
                `${API_URL}/api/student/profile/${studentId}`,
                {
                    headers: {
                        ...(token ? { Authorization: `Bearer ${token}` } : {})
                    }
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message ||
                    "Failed to fetch profile."
                );
            }

            setStudent(data.student);

            localStorage.setItem(
                "student",
                JSON.stringify(data.student)
            );

        } catch (err) {
            console.error("Student Profile Error:", err);
            setError(err.message || "Failed to load profile.");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const savedStudent = localStorage.getItem("student");

        if (savedStudent) {
            try {
                setStudent(JSON.parse(savedStudent));
            } catch (err) {
                console.error("Invalid saved student data:", err);
            }
        }

        fetchProfile();
    }, []);

    const handleLogout = () => {
        setMenuOpen(false);
        localStorage.removeItem("studentId");
        localStorage.removeItem("student_id");
        localStorage.removeItem("student");
        localStorage.removeItem("studentToken");

        navigate("/student/login", {
            replace: true
        });
    };

    const getInitials = (name) => {
        if (!name) {
            return "S";
        }

        return name
            .split(" ")
            .map((word) => word.charAt(0))
            .join("")
            .substring(0, 2)
            .toUpperCase();
    };

    const getPhotoUrl = () => {
        if (!student?.photo) {
            return "";
        }

        const photo = String(student.photo).trim();

        if (
            photo.startsWith("data:") ||
            photo.startsWith("blob:") ||
            photo.startsWith("http://") ||
            photo.startsWith("https://")
        ) {
            return photo;
        }

        const normalizedPhoto = photo.replace(/^\/+/, "");

        if (normalizedPhoto.startsWith("uploads/")) {
            return `${API_URL}/${normalizedPhoto}`;
        }

        return `${API_URL}/uploads/students/${normalizedPhoto}`;
    };

    const profilePhoto = getPhotoUrl();

    if (loading) {
        return (
            <div className="myprofile-page">
                <StudentSidebar
                    mobileOpen={menuOpen}
                    onClose={() => setMenuOpen(false)}
                    onLogout={handleLogout}
                />

                {/* =========================
                    MAIN
                ========================= */}
                <main className="myprofile-main">
                    <StudentMobileHeader
                        mobileOpen={menuOpen}
                        onMenuClick={() => setMenuOpen((open) => !open)}
                        student={student}
                    />
                    <div className="myprofile-desktop-photo">
                        <button
                            type="button"
                            onClick={() => navigate("/student/profile")}
                            aria-label="Open student profile"
                        >
                            {profilePhoto ? (
                                <img
                                    src={profilePhoto}
                                    alt="Student profile"
                                    onError={(event) => {
                                        event.currentTarget.style.display = "none";
                                    }}
                                />
                            ) : (
                                "👤"
                            )}
                        </button>
                    </div>

                    <div className="profile-loading">
                        <div className="profile-spinner"></div>
                        <p>Loading profile...</p>
                    </div>
                </main>

            </div>
        );
    }

    return (
        <div className="myprofile-page">
            <StudentSidebar
                mobileOpen={menuOpen}
                onClose={() => setMenuOpen(false)}
                onLogout={handleLogout}
            />

            {/* =========================
                MAIN
            ========================= */}
            <main className="myprofile-main">
                <StudentMobileHeader
                    mobileOpen={menuOpen}
                    onMenuClick={() => setMenuOpen((open) => !open)}
                    student={student}
                />

                {/* DESKTOP TOP-RIGHT PROFILE PHOTO */}
                <div className="myprofile-desktop-photo">
                    <button
                        type="button"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {profilePhoto ? (
                            <img
                                src={profilePhoto}
                                alt="Student profile"
                                onError={(event) => {
                                    event.currentTarget.style.display = "none";
                                }}
                            />
                        ) : (
                            "👤"
                        )}
                    </button>
                </div>

                {/* HEADER */}
                <div className="myprofile-header">
                    <div>
                        <p className="myprofile-label">
                            STUDENT PROFILE
                        </p>
                        <h1>My Profile</h1>
                        <p className="myprofile-description">
                            View your personal and hostel information.
                        </p>
                    </div>

                    <div className="myprofile-header-actions">
                        <button
                            className="profile-refresh-btn"
                            onClick={fetchProfile}
                        >
                            ↻ Refresh
                        </button>

                        <button
                            className="profile-edit-btn"
                            onClick={() =>
                                navigate(
                                    "/student/profile/edit"
                                )
                            }
                        >
                            ✏️ Edit Profile
                        </button>
                    </div>
                </div>

                {/* ERROR */}
                {error && (
                    <div className="myprofile-alert">
                        <span>⚠️</span>
                        <p>{error}</p>
                        <button onClick={() => setError("")}>
                            ×
                        </button>
                    </div>
                )}

                {student && (
                    <>
                        {/* PROFILE TOP CARD */}
                        <section className="myprofile-card">
                            <div className="myprofile-top">
                                <div className="myprofile-photo">
                                    {getPhotoUrl() ? (
                                        <img
                                            src={getPhotoUrl()}
                                            alt={
                                                student.name ||
                                                "Student"
                                            }
                                        />
                                    ) : (
                                        <span>
                                            {getInitials(
                                                student.name
                                            )}
                                        </span>
                                    )}
                                </div>

                                <div className="myprofile-identity">
                                    <p>STUDENT</p>
                                    <h2>
                                        {student.name ||
                                            "Student"}
                                    </h2>
                                    <span>
                                        Student ID:{" "}
                                        {student.id ||
                                            "—"}
                                    </span>
                                </div>

                                <div className="myprofile-active-badge">
                                    <span></span>
                                    Active
                                </div>
                            </div>
                        </section>

                        {/* PERSONAL INFORMATION */}
                        <section className="myprofile-info-card">
                            <div className="myprofile-section-header">
                                <div>
                                    <p>
                                        PERSONAL INFORMATION
                                    </p>
                                    <h2>
                                        Contact Details
                                    </h2>
                                </div>
                            </div>

                            <div className="myprofile-info-grid">
                                <div className="myprofile-info-item">
                                    <span>
                                        👤 FULL NAME
                                    </span>
                                    <strong>
                                        {student.name ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        🆔 STUDENT ID
                                    </span>
                                    <strong>
                                        {student.id ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        📧 EMAIL ADDRESS
                                    </span>
                                    <strong>
                                        {student.email ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        📱 MOBILE NUMBER
                                    </span>
                                    <strong>
                                        {student.mobile ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        👨‍👩‍👦 PARENT EMAIL
                                    </span>
                                    <strong>
                                        {student.parent_email ||
                                            "—"}
                                    </strong>
                                </div>
                            </div>
                        </section>

                        {/* ACADEMIC INFORMATION */}
                        <section className="myprofile-info-card">
                            <div className="myprofile-section-header">
                                <div>
                                    <p>
                                        ACADEMIC INFORMATION
                                    </p>
                                    <h2>
                                        College Details
                                    </h2>
                                </div>
                            </div>

                            <div className="myprofile-info-grid">
                                <div className="myprofile-info-item">
                                    <span>
                                        🏫 COLLEGE
                                    </span>
                                    <strong>
                                        {student.college ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        📚 COURSE
                                    </span>
                                    <strong>
                                        {student.course ||
                                            "—"}
                                    </strong>
                                </div>
                            </div>
                        </section>

                        {/* HOSTEL INFORMATION */}
                        <section className="myprofile-info-card">
                            <div className="myprofile-section-header">
                                <div>
                                    <p>
                                        HOSTEL INFORMATION
                                    </p>
                                    <h2>
                                        Residence Details
                                    </h2>
                                </div>
                            </div>

                            <div className="myprofile-info-grid">
                                <div className="myprofile-info-item">
                                    <span>
                                        🏠 HOSTEL
                                    </span>
                                    <strong>
                                        {student.hostel ||
                                            "—"}
                                    </strong>
                                </div>

                                <div className="myprofile-info-item">
                                    <span>
                                        💰 HOSTEL FEE
                                    </span>
                                    <strong>
                                        {student.hostel_fee !==
                                        null &&
                                        student.hostel_fee !==
                                        undefined
                                            ? `₹ ${student.hostel_fee}`
                                            : "—"}
                                    </strong>
                                </div>
                            </div>
                        </section>
                    </>
                )}

                <footer className="myprofile-footer">
                    <span>
                        © 2026 Hostel Management System
                    </span>
                    <span>
                        Student Portal
                    </span>
                </footer>

            </main>

        </div>
    );
};

export default MyProfile;