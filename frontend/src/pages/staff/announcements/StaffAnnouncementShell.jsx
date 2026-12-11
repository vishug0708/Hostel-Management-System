import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    API_URL,
    parseJsonSafe,
    resolveProfilePhotoUrl
} from "../../components/announcements/announcementHelpers";
import { isCricketBoxStaffRole } from "../../components/cricketPortalUtils";
import "./Announcements.css";

function StaffAnnouncementShell({ children }) {
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    const [staff] = useState(() => {
        try {
            const saved = sessionStorage.getItem("staff") || localStorage.getItem("staff");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    const isCricketStaff =
        Boolean(staff?.is_cricket_box_staff) || isCricketBoxStaffRole(staff?.role);

    useEffect(() => {
        if (!isCricketStaff) return;
        const target = location.pathname.replace(/^\/staff\/announcements/, "/staff/cricket-box/announcements");
        navigate(target, { replace: true });
    }, [isCricketStaff, location.pathname, navigate]);

    const fetchUnread = useCallback(async () => {
        const token = sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken");
        if (!token) return;
        try {
            const res = await fetch(`${API_URL}/api/staff/announcements/unread-count`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (!res.ok) return;
            const data = await parseJsonSafe(res);
            if (data?.success) {
                setUnreadCount(Number(data.unreadCount || 0));
            }
        } catch {
            // Keep badge non-blocking
        }
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchUnread();
        }, 0);

        const onUpdate = () => fetchUnread();
        window.addEventListener("announcements-unread-updated", onUpdate);
        window.addEventListener("focus", onUpdate);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("announcements-unread-updated", onUpdate);
            window.removeEventListener("focus", onUpdate);
        };
    }, [fetchUnread]);

    const handleLogout = () => {
        ["staffToken", "staff", "staffPhoto", "currentStaffId"].forEach((k) => {
            sessionStorage.removeItem(k);
            localStorage.removeItem(k);
        });
        navigate("/staff/login", { replace: true });
    };

    const goTo = (path) => {
        setMobileMenuOpen(false);
        navigate(path);
    };

    const staffPhoto =
        resolveProfilePhotoUrl(staff?.photo, "staff") ||
        sessionStorage.getItem("staffPhoto") ||
        localStorage.getItem("staffPhoto") ||
        "";

    return (
        <div className="staff-ann-page">
            {mobileMenuOpen && (
                <div
                    className="staff-ann-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside className={`staff-ann-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="staff-ann-brand">
                    <div className="staff-ann-brand-icon">🏠</div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Staff Panel</span>
                    </div>
                </div>

                <nav className="staff-ann-nav">
                    <button type="button" onClick={() => goTo("/staff/dashboard")}>
                        <span>📊</span>Dashboard
                    </button>
                    <button type="button" onClick={() => goTo("/staff/profile")}>
                        <span>👤</span>My Profile
                    </button>
                    <button type="button" onClick={() => goTo("/staff/complaints")}>
                        <span>📝</span>Complaints
                    </button>
                    <button type="button" className="active" onClick={() => goTo("/staff/announcements")}>
                        <span>📢</span>
                        <span className="staff-ann-nav-label">Announcements</span>
                        {unreadCount > 0 && (
                            <span className="staff-ann-unread-badge">{unreadCount}</span>
                        )}
                    </button>
                    <button type="button" onClick={() => goTo("/staff/salary")}>
                        <span>💰</span>My Salary
                    </button>
                    <button type="button" onClick={() => goTo("/staff/change-password")}>
                        <span>🔐</span>Change Password
                    </button>
                </nav>

                <button type="button" className="staff-ann-logout" onClick={handleLogout}>
                    <span>🚪</span>Logout
                </button>
            </aside>

            <main className="staff-ann-main">
                <div className="staff-ann-mobile-header">
                    <div className="staff-ann-mobile-left">
                        <button
                            type="button"
                            className="staff-ann-hamburger"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="staff-ann-mobile-brand">
                            <div className="staff-ann-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Staff Panel</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="staff-ann-mobile-profile"
                        onClick={() => navigate("/staff/profile")}
                        aria-label="Open profile"
                    >
                        {staffPhoto ? <img src={staffPhoto} alt="Staff" /> : "👤"}
                    </button>
                </div>

                {children}

                <footer className="staff-ann-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Staff Portal</span>
                </footer>
            </main>
        </div>
    );
}

export default StaffAnnouncementShell;
