import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
    clearStaffSession,
    formatStaffRoleDisplay,
    getStaffToken,
    getStoredStaff,
    isCricketBoxStaffRole,
    resolveStaffPhotoUrl,
    saveStoredStaff
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import "./CricketStaffLayout.css";

const API_URL = API_ORIGIN;

const getInitials = (name) => {
    const parts = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return "CB";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function CricketStaffLayout({
    eyebrow = "CRICKET BOX PORTAL",
    title = "",
    subtitle = "",
    headerAction = null,
    hidePageHeader = false,
    children
}) {
    const navigate = useNavigate();
    const location = useLocation();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [staff, setStaff] = useState(() => getStoredStaff());
    const [photoError, setPhotoError] = useState(false);
    const [unreadAnnouncements, setUnreadAnnouncements] = useState(0);

    const handleLogout = useCallback(() => {
        clearStaffSession();
        navigate("/staff/login", { replace: true });
    }, [navigate]);

    const syncProfileAndUnread = useCallback(async () => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        try {
            const [profRes, unreadRes] = await Promise.all([
                fetch(`${API_URL}/api/staff/profile`, {
                    headers: { Authorization: `Bearer ${token}` }
                }),
                fetch(`${API_URL}/api/staff/announcements/unread-count`, {
                    headers: { Authorization: `Bearer ${token}` }
                })
            ]);

            if (profRes.status === 401) {
                handleLogout();
                return;
            }

            if (profRes.ok) {
                const profData = await profRes.json();
                if (profData?.success && profData.staff) {
                    if (!isCricketBoxStaffRole(profData.staff.role)) {
                        navigate("/staff/dashboard", { replace: true });
                        return;
                    }
                    setStaff(profData.staff);
                    saveStoredStaff(profData.staff);
                    setPhotoError(false);
                }
            }

            if (unreadRes.ok) {
                const unreadData = await unreadRes.json();
                if (unreadData?.success) {
                    setUnreadAnnouncements(Number(unreadData.unreadCount || 0));
                }
            }
        } catch {
            // Non-blocking sync when network lags
        }
    }, [handleLogout, navigate]);

    useEffect(() => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }
        const cached = getStoredStaff();
        if (cached && cached.role && !isCricketBoxStaffRole(cached.role)) {
            navigate("/staff/dashboard", { replace: true });
            return;
        }

        const timer = setTimeout(() => {
            syncProfileAndUnread();
        }, 0);

        const onRefresh = () => syncProfileAndUnread();
        window.addEventListener("announcements-unread-updated", onRefresh);
        window.addEventListener("staff-profile-updated", onRefresh);
        return () => {
            clearTimeout(timer);
            window.removeEventListener("announcements-unread-updated", onRefresh);
            window.removeEventListener("staff-profile-updated", onRefresh);
        };
    }, [navigate, syncProfileAndUnread]);

    const go = (path) => {
        setMobileMenuOpen(false);
        navigate(path);
    };

    const currentPath = location.pathname;
    const isRouteActive = (key) => {
        if (key === "dashboard") return currentPath === "/staff/cricket-box";
        if (key === "profile") return currentPath === "/staff/cricket-box/profile";
        if (key === "announcements") return currentPath.startsWith("/staff/cricket-box/announcements");
        if (key === "attendance") return currentPath === "/staff/attendance" || currentPath === "/staff/cricket-box/attendance";
        if (key === "leaves") return currentPath === "/staff/leaves";
        if (key === "salary") return currentPath === "/staff/salary";
        if (key === "scan") return currentPath === "/staff/cricket-box/scan";
        if (key === "bookings") {
            return (
                currentPath.startsWith("/staff/cricket-box/bookings") ||
                currentPath.startsWith("/staff/cricket-box/history")
            );
        }
        return false;
    };

    const photoUrl = !photoError ? resolveStaffPhotoUrl(staff?.photo) : "";
    const roleLabel = formatStaffRoleDisplay(staff?.role);

    return (
        <div className="scb-page">
            {mobileMenuOpen && (
                <div
                    className="scb-overlay"
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                />
            )}

            <aside className={`scb-sidebar ${mobileMenuOpen ? "open" : ""}`}>
                <div className="scb-brand">
                    <div className="scb-brand-icon">
                        <CricketStaffIcon name="hostel" />
                    </div>
                    <div className="scb-brand-text">
                        <strong>Hostel</strong>
                        <span>Staff Portal</span>
                    </div>
                    <button
                        type="button"
                        className="scb-sidebar-close"
                        onClick={() => setMobileMenuOpen(false)}
                        aria-label="Close navigation menu"
                    >
                        <CricketStaffIcon name="close" />
                    </button>
                </div>

                <div className="scb-nav-scroll">
                    <div className="scb-nav-group">
                        <span className="scb-nav-heading">GENERAL</span>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("dashboard") ? " active" : ""}`}
                            onClick={() => go("/staff/cricket-box")}
                        >
                            <CricketStaffIcon name="dashboard" />
                            <span>Dashboard</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("profile") ? " active" : ""}`}
                            onClick={() => go("/staff/cricket-box/profile")}
                        >
                            <CricketStaffIcon name="profile" />
                            <span>My Profile</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("announcements") ? " active" : ""}`}
                            onClick={() => go("/staff/cricket-box/announcements")}
                        >
                            <CricketStaffIcon name="announcements" />
                            <span className="scb-nav-label">Announcements</span>
                            {unreadAnnouncements > 0 && (
                                <strong className="scb-nav-badge">{unreadAnnouncements}</strong>
                            )}
                        </button>
                    </div>

                    <div className="scb-nav-group">
                        <span className="scb-nav-heading">STAFF SERVICES</span>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("attendance") ? " active" : ""}`}
                            onClick={() => go("/staff/attendance")}
                        >
                            <CricketStaffIcon name="attendance" />
                            <span>My Attendance</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("leaves") ? " active" : ""}`}
                            onClick={() => go("/staff/leaves")}
                        >
                            <CricketStaffIcon name="history" />
                            <span>My Leaves</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("salary") ? " active" : ""}`}
                            onClick={() => go("/staff/salary")}
                        >
                            <CricketStaffIcon name="profile" />
                            <span>My Salary</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("scan") ? " active" : ""}`}
                            onClick={() => go("/staff/cricket-box/scan")}
                        >
                            <CricketStaffIcon name="scan" />
                            <span>Scan QR</span>
                        </button>
                        <button
                            type="button"
                            className={`scb-nav-item${isRouteActive("bookings") ? " active" : ""}`}
                            onClick={() => go("/staff/cricket-box/bookings")}
                        >
                            <CricketStaffIcon name="history" />
                            <span>Booking History</span>
                        </button>
                    </div>

                    <div className="scb-nav-group scb-nav-other">
                        <span className="scb-nav-heading">OTHER</span>
                        <button
                            type="button"
                            className="scb-nav-item scb-logout-btn"
                            onClick={handleLogout}
                        >
                            <CricketStaffIcon name="logout" />
                            <span>Logout</span>
                        </button>
                    </div>
                </div>
            </aside>

            <div className="scb-main">
                <header className="scb-mobile-header">
                    <button
                        type="button"
                        className="scb-mobile-menu-btn"
                        onClick={() => setMobileMenuOpen(true)}
                        aria-label="Open staff menu"
                    >
                        <CricketStaffIcon name="menu" />
                    </button>

                    <button
                        type="button"
                        className="scb-mobile-brand"
                        onClick={() => go("/staff/cricket-box")}
                    >
                        <span className="scb-mobile-brand-icon">
                            <CricketStaffIcon name="hostel" />
                        </span>
                        <span className="scb-mobile-brand-text">
                            <strong>Hostel</strong>
                            <span>{roleLabel}</span>
                        </span>
                    </button>

                    <button
                        type="button"
                        className="scb-mobile-avatar-btn"
                        onClick={() => go("/staff/cricket-box/profile")}
                        aria-label="Open staff profile"
                    >
                        {photoUrl ? (
                            <img src={photoUrl} alt={staff?.name || "Staff"} onError={() => setPhotoError(true)} />
                        ) : (
                            <span>{getInitials(staff?.name)}</span>
                        )}
                    </button>
                </header>

                <div className="scb-mobile-spacer" />

                {!hidePageHeader && (
                    <header className="scb-topbar">
                        <div className="scb-heading">
                            {eyebrow && <span className="scb-eyebrow">{eyebrow}</span>}
                            {title && <h1>{title}</h1>}
                            {subtitle && <p>{subtitle}</p>}
                        </div>

                        <div className="scb-topbar-right">
                            {headerAction}
                            <button
                                type="button"
                                className="scb-profile-pill"
                                onClick={() => go("/staff/cricket-box/profile")}
                            >
                                <span className="scb-profile-avatar">
                                    {photoUrl ? (
                                        <img
                                            src={photoUrl}
                                            alt={staff?.name || "Staff"}
                                            onError={() => setPhotoError(true)}
                                        />
                                    ) : (
                                        getInitials(staff?.name)
                                    )}
                                </span>
                                <span className="scb-profile-meta">
                                    <strong>{staff?.name || "Cricket Staff"}</strong>
                                    <small>{roleLabel}</small>
                                </span>
                            </button>
                        </div>
                    </header>
                )}

                <main className="scb-content">{children}</main>

                <footer className="scb-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Cricket Box Staff Portal</span>
                </footer>
            </div>
        </div>
    );
}
