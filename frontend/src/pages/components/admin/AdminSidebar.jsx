import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import "./AdminSidebar.css";

const API_URL = API_ORIGIN;

function getAdminPhotoUrl(photo) {
    if (!photo) return "";
    const value = String(photo).trim();
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
    return `${API_URL}/uploads/admins/${normalized}`;
}

function getAdminInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "AD";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

function AdminSidebarIcon({ name }) {
    const props = {
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.9",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "house":
            return (
                <svg {...props}>
                    <path d="M3 10.5 12 3l9 7.5" />
                    <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
                    <path d="M9.5 21v-6h5v6" />
                </svg>
            );
        case "dashboard":
            return (
                <svg {...props}>
                    <rect x="3" y="3" width="7" height="7" rx="1.5" />
                    <rect x="14" y="3" width="7" height="7" rx="1.5" />
                    <rect x="3" y="14" width="7" height="7" rx="1.5" />
                    <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
            );
        case "profile":
            return (
                <svg {...props}>
                    <circle cx="12" cy="8" r="4" />
                    <path d="M5 20a7 7 0 0 1 14 0" />
                </svg>
            );
        case "announcements":
            return (
                <svg {...props}>
                    <path d="M3 11v2a2 2 0 0 0 2 2h2l5 4V5L7 9H5a2 2 0 0 0-2 2Z" />
                    <path d="M16.5 8.5a5 5 0 0 1 0 7" />
                    <path d="M19.5 6a8.5 8.5 0 0 1 0 12" />
                </svg>
            );
        case "students":
            return (
                <svg {...props}>
                    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                    <path d="M6 12v5c3 3 9 3 12 0v-5" />
                </svg>
            );
        case "rooms":
            return (
                <svg {...props}>
                    <path d="M3 7v11" />
                    <path d="M21 18v-5a3 3 0 0 0-3-3H8v8" />
                    <path d="M3 15h18" />
                    <circle cx="6" cy="11.5" r="1.5" />
                </svg>
            );
        case "fees":
            return (
                <svg {...props}>
                    <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
                    <path d="M2.5 10h19" />
                    <path d="M7 15h4" />
                </svg>
            );
        case "complaints":
            return (
                <svg {...props}>
                    <path d="M21 15a2 2 0 0 1-2 2H8l-4 4V5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v10Z" />
                    <path d="M12 8v4" />
                    <path d="M12 15h.01" />
                </svg>
            );
        case "cricket-box":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                    <path d="M8.5 5.5c2 3.5 2 9.5 0 13" />
                    <path d="M15.5 5.5c-2 3.5-2 9.5 0 13" />
                </svg>
            );
        case "hostel-cancellation":
            return (
                <svg {...props}>
                    <path d="M13 4h3a2 2 0 0 1 2 2v14" />
                    <path d="M2 20h20" />
                    <path d="M13 4v16" />
                    <path d="M13 4 6 6v14" />
                    <path d="M10 12h.01" />
                </svg>
            );
        case "staff":
            return (
                <svg {...props}>
                    <circle cx="9" cy="8" r="3.5" />
                    <path d="M2.5 20a6.5 6.5 0 0 1 13 0" />
                    <circle cx="17" cy="9.5" r="2.5" />
                    <path d="M16.5 15.5a4.5 4.5 0 0 1 5 4.5" />
                </svg>
            );
        case "rectors":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <polyline points="16 11 18 13 22 9" />
                </svg>
            );
        case "salary":
            return (
                <svg {...props}>
                    <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2" />
                    <path d="M16 12h6v4h-6a2 2 0 0 1 0-4Z" />
                </svg>
            );
        case "notifications":
            return (
                <svg {...props}>
                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
            );
        case "reports":
            return (
                <svg {...props}>
                    <path d="M3 3v18h18" />
                    <path d="m19 9-5 5-4-4-3 3" />
                </svg>
            );
        case "logout":
            return (
                <svg {...props}>
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                </svg>
            );
        case "menu":
            return (
                <svg {...props}>
                    <line x1="4" y1="6" x2="20" y2="6" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="18" x2="20" y2="18" />
                </svg>
            );
        case "close":
            return (
                <svg {...props}>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
            );
        default:
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                </svg>
            );
    }
}

const MENU_SECTIONS = [
    {
        key: "general",
        title: "GENERAL",
        items: [
            {
                key: "dashboard",
                label: "Dashboard",
                icon: "dashboard",
                path: "/admin/dashboard",
                matchPaths: ["/admin/dashboard", "/admin"]
            },
            {
                key: "profile",
                label: "My Profile",
                icon: "profile",
                path: "/admin/profile",
                matchPrefixes: ["/admin/profile", "/admin/change-password"]
            },
            {
                key: "announcements",
                label: "Announcements",
                icon: "announcements",
                path: "/admin/announcements",
                matchPrefixes: ["/admin/announcements"]
            }
        ]
    },
    {
        key: "hostel-management",
        title: "HOSTEL MANAGEMENT",
        items: [
            {
                key: "students",
                label: "Students",
                icon: "students",
                path: "/admin/students",
                matchPrefixes: ["/admin/students"]
            },
            {
                key: "rooms",
                label: "Rooms",
                icon: "rooms",
                path: "/admin/rooms",
                matchPrefixes: ["/admin/rooms"]
            },
            {
                key: "fees",
                label: "Fees",
                icon: "fees",
                path: "/admin/fees",
                matchPrefixes: ["/admin/fees"]
            },
            {
                key: "complaints",
                label: "Complaints",
                icon: "complaints",
                path: "/admin/complaints",
                matchPrefixes: ["/admin/complaints"]
            },
            {
                key: "cricket-box",
                label: "Cricket Box",
                icon: "cricket-box",
                path: "/admin/cricket-box",
                matchPrefixes: ["/admin/cricket-box"]
            },
            {
                key: "hostel-cancellation",
                label: "Hostel Cancellation",
                icon: "hostel-cancellation",
                path: "/admin/hostel-cancellation",
                matchPrefixes: ["/admin/hostel-cancellation"]
            }
        ]
    },
    {
        key: "staff-management",
        title: "STAFF MANAGEMENT",
        items: [
            {
                key: "staff",
                label: "Staff Management",
                icon: "staff",
                path: "/admin/staff",
                matchPrefixes: ["/admin/staff"]
            },
            {
                key: "rectors",
                label: "Rector Management",
                icon: "rectors",
                path: "/admin/rectors",
                matchPrefixes: ["/admin/rectors"]
            },
            {
                key: "salary",
                label: "Salary Management",
                icon: "salary",
                path: "/admin/salary/staff",
                matchPrefixes: ["/admin/salary"]
            },
            {
                key: "leaves",
                label: "Leave Management",
                icon: "complaints",
                path: "/admin/leaves",
                matchPrefixes: ["/admin/leaves"]
            },
            {
                key: "attendance",
                label: "Attendance Management",
                icon: "rectors",
                path: "/admin/attendance",
                matchPrefixes: ["/admin/attendance"]
            }
        ]
    },
    {
        key: "other-services",
        title: "OTHER SERVICES",
        items: [
            {
                key: "notifications",
                label: "Notifications",
                icon: "notifications",
                disabled: true,
                reason: "Notifications module is not available yet"
            },
            {
                key: "reports",
                label: "Reports",
                icon: "reports",
                disabled: true,
                reason: "General Admin Reports module is not available yet"
            }
        ]
    }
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
    const [adminInfo, setAdminInfo] = useState(() => {
        try {
            return JSON.parse(localStorage.getItem("admin") || "null");
        } catch {
            return null;
        }
    });
    const [mobilePhotoFailed, setMobilePhotoFailed] = useState("");

    useEffect(() => {
        const syncAdmin = () => {
            try {
                setAdminInfo(JSON.parse(localStorage.getItem("admin") || "null"));
                setMobilePhotoFailed("");
            } catch {
                // Ignore storage errors
            }
        };
        window.addEventListener("storage", syncAdmin);
        window.addEventListener("admin-profile-updated", syncAdmin);
        return () => {
            window.removeEventListener("storage", syncAdmin);
            window.removeEventListener("admin-profile-updated", syncAdmin);
        };
    }, []);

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

        if (item.matchPaths) {
            return item.matchPaths.includes(currentPath);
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
                            <AdminSidebarIcon name="menu" />
                        </button>

                        <div className="admin-sidebar-mobile-brand">
                            <div className="admin-sidebar-mobile-brand-icon" aria-hidden="true">
                                <AdminSidebarIcon name="house" />
                            </div>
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
                        {(() => {
                            const photoSrc = getAdminPhotoUrl(adminInfo?.photo);
                            if (photoSrc && mobilePhotoFailed !== photoSrc) {
                                return (
                                    <img
                                        src={photoSrc}
                                        alt=""
                                        onError={() => setMobilePhotoFailed(photoSrc)}
                                    />
                                );
                            }
                            return (
                                <span className="admin-sidebar-mobile-initials">
                                    {getAdminInitials(adminInfo?.name)}
                                </span>
                            );
                        })()}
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
                    <div className="admin-sidebar-brand-icon" aria-hidden="true">
                        <AdminSidebarIcon name="house" />
                    </div>
                    <div className="admin-sidebar-brand-text">
                        <strong>Hostel</strong>
                        <span>Admin Panel</span>
                    </div>
                    <button
                        type="button"
                        className="admin-sidebar-close-btn"
                        onClick={closeDrawer}
                        aria-label="Close admin menu"
                    >
                        <AdminSidebarIcon name="close" />
                    </button>
                </div>

                <div className="admin-sidebar-scroll">
                    <nav className="admin-sidebar-nav">
                        {MENU_SECTIONS.map((section, sectionIndex) => (
                            <div key={section.key} className="admin-sidebar-section">
                                {sectionIndex > 0 && (
                                    <div className="admin-sidebar-divider" aria-hidden="true" />
                                )}
                                <div className="admin-sidebar-section-label">
                                    {section.title}
                                </div>
                                <div className="admin-sidebar-section-items">
                                    {section.items.map((item) => {
                                        const active = isItemActive(item);
                                        return (
                                            <button
                                                key={item.key}
                                                type="button"
                                                disabled={Boolean(item.disabled)}
                                                title={item.disabled ? item.reason : item.label}
                                                aria-disabled={item.disabled ? "true" : undefined}
                                                className={`admin-sidebar-item ${
                                                    active ? "active" : ""
                                                } ${item.disabled ? "disabled" : ""}`}
                                                onClick={() => handleItemClick(item)}
                                            >
                                                <span className="admin-sidebar-item-icon">
                                                    <AdminSidebarIcon name={item.icon} />
                                                </span>
                                                <span className="admin-sidebar-item-label">
                                                    {item.label}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </nav>
                </div>

                <div className="admin-sidebar-footer">
                    <div
                        className="admin-sidebar-divider admin-sidebar-divider-bottom"
                        aria-hidden="true"
                    />
                    <button
                        type="button"
                        className="admin-sidebar-logout"
                        onClick={handleLogoutClick}
                    >
                        <span className="admin-sidebar-item-icon">
                            <AdminSidebarIcon name="logout" />
                        </span>
                        <span>Logout</span>
                    </button>
                </div>
            </aside>
        </>
    );
}

export function AdminPanelLayout() {
    return (
        <div className="admin-global-shell">
            <div className="admin-global-shell-content">
                <Outlet />
            </div>
            <footer className="admin-global-footer">
                <div className="admin-global-footer-inner">
                    <p>© 2026 Hostel Management System. All rights reserved.</p>
                    <span>Admin Panel</span>
                </div>
            </footer>
        </div>
    );
}

export default AdminSidebar;
