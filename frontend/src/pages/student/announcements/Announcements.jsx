import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import RecipientAnnouncementBoard from "../../components/announcements/RecipientAnnouncementBoard";
import { resolveProfilePhotoUrl } from "../../components/announcements/announcementHelpers";
import "./Announcements.css";

function getInitials(name) {
    if (!name) return "ST";
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function StudentAnnouncements() {
    const navigate = useNavigate();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [photoError, setPhotoError] = useState(false);

    const [student] = useState(() => {
        try {
            const saved = localStorage.getItem("student");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    const getToken = useCallback(
        () => localStorage.getItem("studentToken") || localStorage.getItem("token"),
        []
    );

    const clearAuth = useCallback(() => {
        localStorage.removeItem("studentToken");
        localStorage.removeItem("token");
        localStorage.removeItem("student");
        localStorage.removeItem("studentPhoto");
    }, []);

    const studentPhoto =
        !photoError && student?.photo ? resolveProfilePhotoUrl(student.photo, "students") : "";

    return (
        <div className="student-ann-page">
            <StudentSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={() => {
                    clearAuth();
                    navigate("/student/login", { replace: true });
                }}
            />

            <main className="student-ann-main">
                {/* MOBILE NAVBAR MATCHING STUDENT PORTAL */}
                <header className="student-ann-mobile-header">
                    <div className="student-ann-mobile-left">
                        <button
                            type="button"
                            className="student-ann-mobile-menu"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open student menu"
                        >
                            ☰
                        </button>
                        <div className="student-ann-mobile-brand">
                            <div className="student-ann-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Student Portal</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="student-ann-mobile-photo"
                        onClick={() => navigate("/student/profile")}
                        aria-label="Open student profile"
                    >
                        {studentPhoto ? (
                            <img src={studentPhoto} alt="Student profile" onError={() => setPhotoError(true)} />
                        ) : (
                            <span>{getInitials(student?.name)}</span>
                        )}
                    </button>
                </header>

                <RecipientAnnouncementBoard
                    role="student"
                    apiBasePath="/api/student/announcements"
                    viewRouteBase="/student/announcements/view"
                    loginRoute="/student/login"
                    getToken={getToken}
                    clearAuth={clearAuth}
                />

                <footer className="student-ann-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Student Portal</span>
                </footer>
            </main>
        </div>
    );
}

export default StudentAnnouncements;
