import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "./AdminSidebar.css";

const PRIMARY_ITEMS = [
    { key: "dashboard", label: "Dashboard", icon: "📊", path: "/admin/dashboard" },
    { key: "students", label: "Students", icon: "🎓", path: "/admin/students", matchPrefixes: ["/admin/students"] },
    { key: "rooms", label: "Rooms", icon: "🛏️", path: "/admin/rooms", matchPrefixes: ["/admin/rooms"] },
    { key: "fees", label: "Fees", icon: "💳", path: "/admin/fees", matchPrefixes: ["/admin/fees"] },
    { key: "complaints", label: "Complaints", icon: "📝", path: "/admin/complaints", matchPrefixes: ["/admin/complaints"] },
    { key: "cricket-box", label: "Cricket Box", icon: "🏏", path: "/admin/cricket-box", matchPrefixes: ["/admin/cricket-box"] },
    { key: "announcements", label: "Announcements", icon: "📢", path: "/admin/announcements", matchPrefixes: ["/admin/announcements"] },
    { key: "hostel-cancellation", label: "Hostel Cancellation", icon: "🚪", path: "/admin/hostel-cancellation", matchPrefixes: ["/admin/hostel-cancellation"] },
    { key: "notifications", label: "Notifications", icon: "🔔", disabled: true, reason: "Notifications module is not available yet" },
    { key: "reports", label: "Reports", icon: "📊", disabled: true, reason: "General Admin Reports module is not available yet" }
];

const MANAGEMENT_ITEMS = [
    { key: "staff", label: "Staff Management", icon: "👨‍💼", path: "/admin/staff", matchPrefixes: ["/admin/staff"] },
    { key: "rectors", label: "Rector Management", icon: "👨‍🏫", path: "/admin/rectors", matchPrefixes: ["/admin/rectors"] },
    { key: "salary", label: "Salary Management", icon: "💰", path: "/admin/salary/staff", matchPrefixes: ["/admin/salary"] },
    { key: "profile", label: "Profile", icon: "👤", path: "/admin/profile", matchPrefixes: ["/admin/profile", "/admin/change-password"] }
];

function AdminSidebar({
    mobileOpen,
    onClose,
    onLogout,
    showMobileBar = false
}) {
    const navigate = useNavigate();
    const location = useLocation();
    const [internalMobileOpen, setInternalMobileOpen] = useState(false);

    const isControlled = typeof mobileOpen === "boolean";
    const isDrawerOpen = isControlled ? mobileOpen : internalMobileOpen;

    const closeDrawer = useCallback(() => {
        if (onClose) {
            onClose();
        }
        if (!isControlled) {
            setInternalMobileOpen(false);
        }
    }, [isControlled, onClose]);

    const openDrawer = () => {
        if (!isControlled) {
            setInternalMobileOpen(true);
        }
    };

    // Close drawer with Escape key & prevent background scroll while open
    useEffect(() => {
        if (!isDrawerOpen) return;

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";

        const handleKeyDown = (event) => {
            if (event.key === "Escape") {
                closeDrawer();
            }
        };

        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [closeDrawer, isDrawerOpen]);

    const isItemActive = (item) => {
        if (item.disabled || !item.path) return false;
        const currentPath = location.pathname;

        if (item.key === "dashboard") {
            return currentPath === "/admin/dashboard" || currentPath === "/admin";
        }

        const prefixes = item.matchPrefixes || [item.path];
        return prefixes.some(
            (prefix) => currentPath === prefix || currentPath.startsWith(`${prefix}/`)
        );
    };

    const handleItemClick = (item) => {
        if (item.disabled || !item.path) return;
        closeDrawer();
        navigate(item.path);
    };

    const handleLogoutClick = () => {
        closeDrawer();
        if (onLogout) {
            onLogout();
            return;
        }
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    return (
        <>
            {showMobileBar && (
                <div className="admin-sidebar-mobile-bar">
                    <div className="admin-sidebar-mobile-left">
                        <button
                            type="button"
                            className="admin-sidebar-mobile-menu-btn"
                            onClick={openDrawer}
                            aria-label="Open admin menu"
                            aria-expanded={isDrawerOpen}
                        >
                            ☰
                        </button>

                        <div className="admin-sidebar-mobile-brand">
                            <div className="admin-sidebar-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Admin Panel</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="admin-sidebar-mobile-profile-btn"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open admin profile"
                    >
                        👤
                    </button>
                </div>
            )}

            {isDrawerOpen && (
                <div
                    className="admin-sidebar-overlay"
                    onClick={closeDrawer}
                    aria-hidden="true"
                />
            )}

            <aside
                className={`admin-sidebar-aside ${isDrawerOpen ? "mobile-open" : ""}`}
                aria-label="Admin Navigation Sidebar"
            >
                <div className="admin-sidebar-brand">
                    <div className="admin-sidebar-brand-icon">🏠</div>
                    <div className="admin-sidebar-brand-text">
                        <strong>Hostel</strong>
                        <span>Admin Panel</span>
                    </div>
                </div>

                <div className="admin-sidebar-scroll">
                    <nav className="admin-sidebar-nav">
                        {PRIMARY_ITEMS.map((item) => {
                            const active = isItemActive(item);
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    disabled={Boolean(item.disabled)}
                                    title={item.disabled ? item.reason : item.label}
                                    aria-disabled={item.disabled ? "true" : undefined}
                                    className={`admin-sidebar-item ${active ? "active" : ""} ${item.disabled ? "disabled" : ""}`}
                                    onClick={() => handleItemClick(item)}
                                >
                                    <span className="admin-sidebar-item-icon">{item.icon}</span>
                                    <span className="admin-sidebar-item-label">{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>

                    <div className="admin-sidebar-divider" role="separator" />

                    <nav className="admin-sidebar-nav admin-sidebar-nav-secondary">
                        {MANAGEMENT_ITEMS.map((item) => {
                            const active = isItemActive(item);
                            return (
                                <button
                                    key={item.key}
                                    type="button"
                                    className={`admin-sidebar-item ${active ? "active" : ""}`}
                                    onClick={() => handleItemClick(item)}
                                >
                                    <span className="admin-sidebar-item-icon">{item.icon}</span>
                                    <span className="admin-sidebar-item-label">{item.label}</span>
                                </button>
                            );
                        })}
                    </nav>
                </div>

                <div className="admin-sidebar-footer">
                    <div className="admin-sidebar-divider admin-sidebar-divider-bottom" role="separator" />
                    <button
                        type="button"
                        className="admin-sidebar-logout"
                        onClick={handleLogoutClick}
                    >
                        <span className="admin-sidebar-item-icon">🚪</span>
                        <span className="admin-sidebar-item-label">Logout</span>
                    </button>
                </div>
            </aside>
        </>
    );
}

export default AdminSidebar;
