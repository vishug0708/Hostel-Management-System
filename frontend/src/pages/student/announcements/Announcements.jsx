import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import RecipientAnnouncementBoard from "../../components/announcements/RecipientAnnouncementBoard";
import "./Announcements.css";

function StudentAnnouncements() {
    const navigate = useNavigate();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
                <StudentMobileHeader
                    mobileOpen={mobileMenuOpen}
                    onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
                    student={student}
                />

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
