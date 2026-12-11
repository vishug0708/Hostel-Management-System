import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    API_URL,
    parseJsonSafe,
    resolveProfilePhotoUrl
} from "../../components/announcements/announcementHelpers";
import "./Announcements.css";

function RectorAnnouncementShell({ children }) {
    const navigate = useNavigate();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);

    const [rector] = useState(() => {
        try {
            const saved = localStorage.getItem("rector");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });

    const fetchUnread = useCallback(async () => {
        const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
        if (!token) return;
        try {
            const res = await fetch(`${API_URL}/api/rector/announcements/unread-count`, {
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
        localStorage.removeItem("rectorToken");
        localStorage.removeItem("token");
        localStorage.removeItem("rector");
        navigate("/rector/login", { replace: true });
    };

    const goTo = (path) => {
        setMobileMenuOpen(false);
        navigate(path);
    };

    const rectorPhoto = resolveProfilePhotoUrl(rector?.photo, "rectors");

    return (
        <div className="rector-ann-page">
            {mobileMenuOpen && (
                <div
                    className="rector-ann-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside className={`rector-ann-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="rector-ann-brand">
                    <div className="rector-ann-brand-icon">🏠</div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Rector Portal</span>
                    </div>
                </div>

                <nav className="rector-ann-nav">
                    <button type="button" onClick={() => goTo("/rector/dashboard")}>
                        <span>📊</span>Dashboard
                    </button>
                    <button type="button" onClick={() => goTo("/rector/rooms")}>
                        <span>🛏️</span>Manage Rooms
                    </button>
                    <button type="button" onClick={() => goTo("/rector/gatepass")}>
                        <span>🎫</span>Gate Pass
                    </button>
                    <button type="button" onClick={() => goTo("/rector/parent-visitor")}>
                        <span>👥</span>Parent / Visitor
                    </button>
                    <button type="button" onClick={() => goTo("/rector/hostel-cancellation")}>
                        <span>📤</span>Hostel Cancellation
                    </button>
                    <button type="button" onClick={() => goTo("/rector/complaints")}>
                        <span>🛠️</span>Complaints
                    </button>
                    <button type="button" onClick={() => goTo("/rector/cricket-box")}>
                        <span>🏏</span>Cricket Box
                    </button>
                    <button type="button" className="active" onClick={() => goTo("/rector/announcements")}>
                        <span>📢</span>
                        <span className="rector-ann-nav-label">Announcements</span>
                        {unreadCount > 0 && (
                            <span className="rector-ann-unread-badge">{unreadCount}</span>
                        )}
                    </button>
                    <button type="button" onClick={() => goTo("/rector/salary")}>
                        <span>💰</span>My Salary
                    </button>
                </nav>

                <button type="button" className="rector-ann-logout" onClick={handleLogout}>
                    <span>🚪</span>Logout
                </button>
            </aside>

            <main className="rector-ann-main">
                <div className="rector-ann-mobile-header">
                    <div className="rector-ann-mobile-left">
                        <button
                            type="button"
                            className="rector-ann-hamburger"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="rector-ann-mobile-brand">
                            <div className="rector-ann-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Rector Portal</span>
                            </div>
                        </div>
                    </div>

                    <div className="rector-ann-mobile-profile">
                        {rectorPhoto ? <img src={rectorPhoto} alt="Rector" /> : "👤"}
                    </div>
                </div>

                {children}

                <footer className="rector-ann-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Rector Portal</span>
                </footer>
            </main>
        </div>
    );
}

export default RectorAnnouncementShell;
