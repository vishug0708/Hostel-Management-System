import { useCallback, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import RecipientAnnouncementDetail from "../../components/announcements/RecipientAnnouncementDetail";
import { resolveProfilePhotoUrl } from "../../components/announcements/announcementHelpers";
import "./ViewAnnouncement.css";

function getInitials(name) {
    if (!name) return "ST";
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
}

function StudentViewAnnouncement() {
    const { id } = useParams();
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

                <RecipientAnnouncementDetail
                    role="student"
                    announcementId={id}
                    apiBasePath="/api/student/announcements"
                    backRoute="/student/announcements"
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

export default StudentViewAnnouncement;
