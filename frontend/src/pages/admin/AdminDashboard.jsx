import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./AdminDashboard.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const POLL_INTERVAL_MS = 5000;

const ACTIVITY_ICONS = {
    fee_payment: { icon: "💳", tone: "emerald" },
    fee_invoice: { icon: "📄", tone: "navy" },
    room_created: { icon: "🛏️", tone: "teal" },
    room_allocated: { icon: "🔑", tone: "indigo" },
    room_deallocated: { icon: "↩️", tone: "amber" },
    announcement: { icon: "📢", tone: "sky" },
    complaint: { icon: "🛠️", tone: "rose" },
    gate_pass: { icon: "🎫", tone: "slate" }
};

const formatCurrency = (amount) => {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 0
    })}`;
};

const formatRelativeTime = (isoTimestamp) => {
    if (!isoTimestamp) return "Recently";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "Recently";

    const diffSeconds = Math.floor((Date.now() - parsed.getTime()) / 1000);
    if (diffSeconds < 0) return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
    if (diffSeconds < 60) return "Just now";
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes} min ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours} ${diffHours === 1 ? "hour" : "hours"} ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays} ${diffDays === 1 ? "day" : "days"} ago`;
    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

const formatFullDateTime = (isoTimestamp) => {
    if (!isoTimestamp) return "";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });
};

const formatLastUpdated = (isoTimestamp) => {
    if (!isoTimestamp) return "";
    const parsed = new Date(isoTimestamp);
    if (Number.isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
};

const getInitials = (name) => {
    if (!name) return "AD";
    const parts = String(name).trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0] || ""}${parts[1][0] || ""}`.toUpperCase();
};

function AdminDashboard() {
    const navigate = useNavigate();

    const [admin, setAdmin] = useState(() => {
        try {
            const saved = sessionStorage.getItem("admin") || localStorage.getItem("admin");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [photoError, setPhotoError] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [profileMenuOpen, setProfileMenuOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);

    const [dashboardData, setDashboardData] = useState(null);
    const [initialLoading, setInitialLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [error, setError] = useState("");
    const [showAllActivities, setShowAllActivities] = useState(false);
    const [hoveredSlice, setHoveredSlice] = useState(null);

    const inFlightRef = useRef(false);
    const abortControllerRef = useRef(null);
    const hasLoadedOnceRef = useRef(false);
    const profileDropdownRef = useRef(null);
    const notifDropdownRef = useRef(null);

    const getPhotoUrl = (photo) => {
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
    };

    const handleLogout = useCallback(() => {
        setMobileMenuOpen(false);
        setProfileMenuOpen(false);
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const closeMobileMenu = () => {
        setMobileMenuOpen(false);
    };

    const fetchDashboard = useCallback(async ({ background = false } = {}) => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (inFlightRef.current) {
            return;
        }

        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }

        const controller = new AbortController();
        abortControllerRef.current = controller;
        inFlightRef.current = true;

        try {
            await Promise.resolve();
            if (hasLoadedOnceRef.current || background) {
                setIsRefreshing(true);
            }

            const response = await fetch(`${API_URL}/api/admin/dashboard`, {
                method: "GET",
                headers: {
                    Authorization: `Bearer ${token}`
                },
                signal: controller.signal
            });

            if (response.status === 401) {
                handleLogout();
                return;
            }

            const contentType = response.headers.get("content-type") || "";
            if (!contentType.includes("application/json")) {
                throw new Error(`Unexpected server response (HTTP ${response.status}).`);
            }

            const payload = await response.json();

            if (!response.ok || !payload.success) {
                throw new Error(payload.message || "Failed to load dashboard data.");
            }

            setDashboardData(payload.data);
            setError("");
            hasLoadedOnceRef.current = true;
        } catch (err) {
            if (err.name === "AbortError") {
                return;
            }
            console.error("Admin dashboard fetch error:", err);
            setError(err.message || "Unable to connect to dashboard service.");
        } finally {
            inFlightRef.current = false;
            setInitialLoading(false);
            setIsRefreshing(false);
        }
    }, [handleLogout, navigate]);

    // Load Admin Profile once on mount
    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const controller = new AbortController();

        const loadAdminProfile = async () => {
            try {
                const response = await fetch(`${API_URL}/api/admin/profile`, {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`
                    },
                    signal: controller.signal
                });

                if (response.status === 401) {
                    handleLogout();
                    return;
                }

                const contentType = response.headers.get("content-type") || "";
                if (!contentType.includes("application/json")) return;

                const data = await response.json();
                if (!response.ok) {
                    throw new Error(data.message || "Failed to load admin profile");
                }

                const adminData = data.admin || data;
                setAdmin(adminData);
                setPhotoError(false);
                localStorage.setItem("admin", JSON.stringify(adminData));
            } catch (err) {
                if (err.name === "AbortError") return;
                console.error("Admin profile loading error:", err);
            }
        };

        loadAdminProfile();
        return () => controller.abort();
    }, [handleLogout, navigate]);

    // Real-time automatic polling (every 5s while tab visible)
    useEffect(() => {
        const initialTimer = setTimeout(() => {
            fetchDashboard({ background: false });
        }, 0);

        let intervalId = null;

        const startPolling = () => {
            if (intervalId) return;
            intervalId = setInterval(() => {
                if (document.visibilityState === "visible") {
                    fetchDashboard({ background: true });
                }
            }, POLL_INTERVAL_MS);
        };

        const stopPolling = () => {
            if (intervalId) {
                clearInterval(intervalId);
                intervalId = null;
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                fetchDashboard({ background: true });
                startPolling();
            } else {
                stopPolling();
            }
        };

        const handleWindowFocus = () => {
            if (document.visibilityState === "visible") {
                fetchDashboard({ background: true });
            }
        };

        if (document.visibilityState === "visible") {
            startPolling();
        }

        document.addEventListener("visibilitychange", handleVisibilityChange);
        window.addEventListener("focus", handleWindowFocus);

        return () => {
            clearTimeout(initialTimer);
            stopPolling();
            document.removeEventListener("visibilitychange", handleVisibilityChange);
            window.removeEventListener("focus", handleWindowFocus);
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [fetchDashboard]);

    // Close header popovers on outside click
    useEffect(() => {
        const handleOutsideClick = (event) => {
            if (
                profileMenuOpen &&
                profileDropdownRef.current &&
                !profileDropdownRef.current.contains(event.target)
            ) {
                setProfileMenuOpen(false);
            }
            if (
                notifOpen &&
                notifDropdownRef.current &&
                !notifDropdownRef.current.contains(event.target)
            ) {
                setNotifOpen(false);
            }
        };

        const handleEscape = (event) => {
            if (event.key === "Escape") {
                setProfileMenuOpen(false);
                setNotifOpen(false);
                setMobileMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleOutsideClick);
        document.addEventListener("keydown", handleEscape);
        return () => {
            document.removeEventListener("mousedown", handleOutsideClick);
            document.removeEventListener("keydown", handleEscape);
        };
    }, [notifOpen, profileMenuOpen]);

    const stats = dashboardData?.statistics || {
        totalStudents: 0,
        newStudentsThisMonth: null,
        totalRooms: 0,
        occupiedRooms: 0,
        vacantRooms: 0,
        maintenanceRooms: 0,
        totalBeds: 0,
        allocatedBeds: 0,
        collectedFees: 0,
        pendingFees: 0,
        pendingInvoices: 0,
        monthlyCollectionGrowth: null,
        isTestModePayments: true
    };

    const overview = dashboardData?.hostelOverview || {
        totalRooms: 0,
        occupiedRooms: 0,
        vacantRooms: 0,
        maintenanceRooms: 0,
        occupancyPercentage: 0,
        vacancyPercentage: 0,
        maintenancePercentage: 0
    };

    const allActivities = Array.isArray(dashboardData?.recentActivities)
        ? dashboardData.recentActivities
        : [];
    const visibleActivities = showAllActivities
        ? allActivities
        : allActivities.slice(0, 5);

    const adminPhotoSrc = !photoError && admin?.photo ? getPhotoUrl(admin.photo) : "";
    const currentYear = new Date().getFullYear();

    // Doughnut Chart Geometry (r = 70 -> circumference = 439.82)
    const radius = 70;
    const circumference = 2 * Math.PI * radius;
    const totalRoomsChart = Number(overview.totalRooms || 0);
    const occupiedRatio = totalRoomsChart > 0 ? Number(overview.occupiedRooms || 0) / totalRoomsChart : 0;
    const maintenanceRatio = totalRoomsChart > 0 ? Number(overview.maintenanceRooms || 0) / totalRoomsChart : 0;
    const vacantRatio = totalRoomsChart > 0 ? Number(overview.vacantRooms || 0) / totalRoomsChart : 0;

    const occupiedLen = occupiedRatio * circumference;
    const maintenanceLen = maintenanceRatio * circumference;
    const vacantLen = vacantRatio * circumference;

    const chartSlices = [
        {
            key: "occupied",
            label: "Occupied Rooms",
            count: overview.occupiedRooms || 0,
            percentage: overview.occupancyPercentage || 0,
            color: "#10b981",
            length: occupiedLen,
            offset: 0
        },
        ...(Number(overview.maintenanceRooms || 0) > 0
            ? [{
                key: "maintenance",
                label: "Maintenance",
                count: overview.maintenanceRooms || 0,
                percentage: overview.maintenancePercentage || 0,
                color: "#f59e0b",
                length: maintenanceLen,
                offset: -occupiedLen
            }]
            : []),
        {
            key: "vacant",
            label: "Vacant Rooms",
            count: overview.vacantRooms || 0,
            percentage: overview.vacancyPercentage || 0,
            color: "#e2e8f0",
            length: vacantLen,
            offset: -(occupiedLen + maintenanceLen)
        }
    ];

    const statCards = [
        {
            key: "students",
            icon: "🎓",
            tone: "teal",
            title: "Total Students",
            value: Number(stats.totalStudents || 0).toLocaleString("en-IN"),
            subtext:
                stats.newStudentsThisMonth !== null && stats.newStudentsThisMonth !== undefined
                    ? `+${stats.newStudentsThisMonth} registered this month`
                    : "Active registered students",
            path: "/admin/students"
        },
        {
            key: "rooms",
            icon: "🛏️",
            tone: "navy",
            title: "Total Rooms",
            value: Number(stats.totalRooms || 0).toLocaleString("en-IN"),
            subtext:
                Number(stats.maintenanceRooms || 0) > 0
                    ? `${stats.occupiedRooms} occupied · ${stats.vacantRooms} vacant · ${stats.maintenanceRooms} maint.`
                    : `${stats.occupiedRooms} occupied · ${stats.vacantRooms} vacant`,
            path: "/admin/rooms"
        },
        {
            key: "collected",
            icon: "💳",
            tone: "emerald",
            title: "Collected Fees",
            value: formatCurrency(stats.collectedFees),
            subtext:
                stats.monthlyCollectionGrowth !== null && stats.monthlyCollectionGrowth !== undefined
                    ? `${stats.monthlyCollectionGrowth >= 0 ? "+" : ""}${stats.monthlyCollectionGrowth}% monthly growth · Test mode`
                    : "Simulated test-mode collections",
            badge: stats.isTestModePayments ? "Test Mode" : null,
            path: "/admin/fees"
        },
        {
            key: "pending",
            icon: "⏳",
            tone: "amber",
            title: "Pending Fees",
            value: formatCurrency(stats.pendingFees),
            subtext: `${Number(stats.pendingInvoices || 0).toLocaleString("en-IN")} unpaid / partial ${Number(stats.pendingInvoices) === 1 ? "invoice" : "invoices"}`,
            path: "/admin/fees/pending"
        }
    ];

    const quickActions = [
        {
            icon: "➕",
            title: "Add Student",
            subtitle: "Register new student",
            path: "/admin/students/add"
        },
        {
            icon: "🛏️",
            title: "Add Room",
            subtitle: "Create hostel room",
            path: "/admin/rooms/add"
        },
        {
            icon: "🔑",
            title: "Room Allocations",
            subtitle: "View rooms & bed occupancy",
            path: "/admin/rooms"
        },
        {
            icon: "💰",
            title: "Manage Fees",
            subtitle: "Semester fees & payments",
            path: "/admin/fees"
        }
    ];

    return (
        <div className="admin-dashboard">

            {/* =================================================
                SIDEBAR (PRESERVED)
            ================================================= */}
            <aside className={`admin-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
                <div className="admin-sidebar-brand">
                    <div className="admin-brand-icon">
                        🏠
                    </div>
                    <div>
                        <strong>Hostel</strong>
                        <span>Admin Panel</span>
                    </div>
                </div>

                <nav className="admin-sidebar-nav">
                    <button
                        className="sidebar-item active"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/dashboard");
                        }}
                    >
                        <span>📊</span>
                        Dashboard
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/students");
                        }}
                    >
                        <span>🎓</span>
                        Students
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/rooms");
                        }}
                    >
                        <span>🛏️</span>
                        Rooms
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/fees");
                        }}
                    >
                        <span>💳</span>
                        Fees
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/complaints");
                        }}
                    >
                        <span>📝</span>
                        Complaints
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/cricket-box");
                        }}
                    >
                        <span>🏏</span>
                        Cricket Box
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/announcements");
                        }}
                    >
                        <span>📢</span>
                        Announcements
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/reports");
                        }}
                    >
                        <span>📊</span>
                        Reports
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/profile");
                        }}
                    >
                        <span>👤</span>
                        Profile
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/staff");
                        }}
                    >
                        <span>🧑‍💻</span>
                        Staff
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/rectors");
                        }}
                    >
                        <span>🧑‍💻</span>
                        Rector
                    </button>

                    <button
                        className="sidebar-item"
                        onClick={() => {
                            closeMobileMenu();
                            navigate("/admin/salary");
                        }}
                    >
                        <span>💰</span>
                        Salary Management
                    </button>
                </nav>

                <button className="admin-logout" onClick={handleLogout}>
                    <span>🚪</span>
                    Logout
                </button>
            </aside>

            {mobileMenuOpen && (
                <div
                    className="admin-mobile-overlay"
                    onClick={closeMobileMenu}
                />
            )}

            {/* =================================================
                MAIN CONTENT AREA
            ================================================= */}
            <main className="admin-main">

                {/* MOBILE TOP HEADER */}
                <div className="admin-mobile-header">
                    <div className="admin-mobile-left">
                        <button
                            type="button"
                            className="admin-mobile-menu-btn"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>

                        <div className="admin-mobile-brand">
                            <div className="admin-mobile-brand-icon">
                                🏠
                            </div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Admin Panel</span>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        className="admin-mobile-profile-btn"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open profile"
                    >
                        {adminPhotoSrc ? (
                            <img
                                src={adminPhotoSrc}
                                alt={admin?.name || "Admin profile"}
                                onError={() => setPhotoError(true)}
                            />
                        ) : (
                            <span className="admin-dashboard-avatar-initials">
                                {getInitials(admin?.name)}
                            </span>
                        )}
                    </button>
                </div>

                {/* DESKTOP TOP HEADER */}
                <header className="admin-dashboard-topbar">
                    <div className="admin-dashboard-topbar-left">
                        <h1>Dashboard</h1>
                        <p>Welcome back to your hostel management panel.</p>
                    </div>

                    <div className="admin-dashboard-topbar-right">
                        <div className="admin-dashboard-live-status" title="Polls database every 5 seconds while tab is active">
                            <span className={`admin-dashboard-live-dot ${isRefreshing ? "pulsing" : ""}`} />
                            <span>
                                {dashboardData?.lastUpdated
                                    ? `Updated ${formatLastUpdated(dashboardData.lastUpdated)}`
                                    : "Connecting..."}
                            </span>
                        </div>

                        {/* NOTIFICATION BELL */}
                        <div className="admin-dashboard-popover-wrap" ref={notifDropdownRef}>
                            <button
                                type="button"
                                className="admin-dashboard-bell-btn"
                                onClick={() => {
                                    setProfileMenuOpen(false);
                                    setNotifOpen((prev) => !prev);
                                }}
                                aria-label="Notifications"
                                aria-expanded={notifOpen}
                            >
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                                </svg>
                            </button>

                            {notifOpen && (
                                <div className="admin-dashboard-dropdown admin-dashboard-notif-popover">
                                    <div className="admin-dashboard-dropdown-header">
                                        <strong>Notifications</strong>
                                    </div>
                                    <div className="admin-dashboard-notif-empty">
                                        <span>🔔</span>
                                        <p>No admin notifications feed is active yet.</p>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* ADMIN PROFILE DROPDOWN */}
                        <div className="admin-dashboard-popover-wrap" ref={profileDropdownRef}>
                            <button
                                type="button"
                                className="admin-dashboard-user-btn"
                                onClick={() => {
                                    setNotifOpen(false);
                                    setProfileMenuOpen((prev) => !prev);
                                }}
                                aria-expanded={profileMenuOpen}
                            >
                                <div className="admin-dashboard-avatar">
                                    {adminPhotoSrc ? (
                                        <img
                                            src={adminPhotoSrc}
                                            alt={admin?.name || "Admin profile"}
                                            onError={() => setPhotoError(true)}
                                        />
                                    ) : (
                                        <span className="admin-dashboard-avatar-initials">
                                            {getInitials(admin?.name)}
                                        </span>
                                    )}
                                </div>

                                <div className="admin-dashboard-user-info">
                                    <strong>{admin?.name || "Administrator"}</strong>
                                    <span>Administrator</span>
                                </div>

                                <span className="admin-dashboard-caret">▾</span>
                            </button>

                            {profileMenuOpen && (
                                <div className="admin-dashboard-dropdown admin-dashboard-profile-menu">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setProfileMenuOpen(false);
                                            navigate("/admin/profile");
                                        }}
                                    >
                                        <span>👤</span> My Profile
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setProfileMenuOpen(false);
                                            navigate("/admin/change-password");
                                        }}
                                    >
                                        <span>🔐</span> Change Password
                                    </button>
                                    <button
                                        type="button"
                                        className="danger"
                                        onClick={handleLogout}
                                    >
                                        <span>🚪</span> Logout
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                </header>

                {/* NON-BLOCKING BACKGROUND ERROR BANNER */}
                {error && dashboardData && (
                    <div className="admin-dashboard-error-banner" role="alert">
                        <div>
                            <strong>Live refresh paused:</strong> {error}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setError("");
                                fetchDashboard({ background: true });
                            }}
                        >
                            Retry
                        </button>
                    </div>
                )}

                {/* WELCOME BANNER */}
                <section className="admin-dashboard-welcome-banner">
                    <div className="admin-dashboard-welcome-copy">
                        <span className="admin-dashboard-eyebrow">ADMINISTRATION PANEL</span>
                        <h2>Welcome, {admin?.name || "Administrator"}</h2>
                        <p>Manage students, rooms, fees and hostel operations from one place.</p>
                    </div>

                    <div className="admin-dashboard-banner-illustration" aria-hidden="true">
                        <svg viewBox="0 0 220 140" fill="none" xmlns="http://www.w3.org/2000/svg">
                            <rect x="28" y="34" width="84" height="94" rx="8" fill="rgba(255,255,255,0.12)" stroke="rgba(94,234,212,0.4)" strokeWidth="1.5" />
                            <rect x="116" y="54" width="76" height="74" rx="8" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.22)" strokeWidth="1.5" />
                            <rect x="44" y="48" width="14" height="14" rx="3" fill="rgba(94,234,212,0.55)" />
                            <rect x="64" y="48" width="14" height="14" rx="3" fill="rgba(255,255,255,0.3)" />
                            <rect x="84" y="48" width="14" height="14" rx="3" fill="rgba(94,234,212,0.55)" />
                            <rect x="44" y="70" width="14" height="14" rx="3" fill="rgba(255,255,255,0.3)" />
                            <rect x="64" y="70" width="14" height="14" rx="3" fill="rgba(94,234,212,0.55)" />
                            <rect x="84" y="70" width="14" height="14" rx="3" fill="rgba(255,255,255,0.3)" />
                            <rect x="130" y="68" width="14" height="14" rx="3" fill="rgba(255,255,255,0.28)" />
                            <rect x="150" y="68" width="14" height="14" rx="3" fill="rgba(94,234,212,0.45)" />
                            <rect x="170" y="68" width="12" height="14" rx="3" fill="rgba(255,255,255,0.25)" />
                            <rect x="130" y="90" width="14" height="14" rx="3" fill="rgba(94,234,212,0.45)" />
                            <rect x="150" y="90" width="14" height="14" rx="3" fill="rgba(255,255,255,0.28)" />
                            <rect x="60" y="100" width="20" height="28" rx="4" fill="rgba(94,234,212,0.7)" />
                            <path d="M40 34L70 16L100 34" stroke="rgba(94,234,212,0.65)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
                            <line x1="16" y1="128" x2="204" y2="128" stroke="rgba(255,255,255,0.25)" strokeWidth="2" strokeLinecap="round" />
                        </svg>
                    </div>
                </section>

                {/* INITIAL ERROR STATE */}
                {error && !dashboardData && !initialLoading ? (
                    <section className="admin-dashboard-error-panel">
                        <div className="admin-dashboard-error-icon">⚠️</div>
                        <h2>Unable to Load Dashboard Data</h2>
                        <p>{error}</p>
                        <button
                            type="button"
                            onClick={() => {
                                setError("");
                                setInitialLoading(true);
                                fetchDashboard({ background: false });
                            }}
                        >
                            Try Again
                        </button>
                    </section>
                ) : initialLoading && !dashboardData ? (
                    /* SKELETON INITIAL LOADING STATE */
                    <div className="admin-dashboard-skeleton-wrap">
                        <section className="admin-dashboard-stat-grid">
                            {[1, 2, 3, 4].map((idx) => (
                                <div className="admin-dashboard-skeleton-card" key={idx}>
                                    <div className="admin-dashboard-skel-line short" />
                                    <div className="admin-dashboard-skel-line big" />
                                    <div className="admin-dashboard-skel-line medium" />
                                </div>
                            ))}
                        </section>

                        <section className="admin-dashboard-content-grid">
                            <div className="admin-dashboard-left-col">
                                <div className="admin-dashboard-skeleton-panel" />
                                <div className="admin-dashboard-skeleton-panel tall" />
                            </div>
                            <div className="admin-dashboard-skeleton-panel tall" />
                        </section>
                    </div>
                ) : (
                    <>
                        {/* 4 PRIMARY REAL-TIME STAT CARDS */}
                        <section className="admin-dashboard-stat-grid">
                            {statCards.map((card) => (
                                <button
                                    key={card.key}
                                    type="button"
                                    className="admin-dashboard-stat-card"
                                    onClick={() => navigate(card.path)}
                                >
                                    <div className="admin-dashboard-stat-top">
                                        <div className={`admin-dashboard-stat-icon ${card.tone}`}>
                                            {card.icon}
                                        </div>
                                        {card.badge ? (
                                            <span className="admin-dashboard-test-pill">{card.badge}</span>
                                        ) : (
                                            <span className="admin-dashboard-stat-arrow">→</span>
                                        )}
                                    </div>

                                    <strong className="admin-dashboard-stat-value">{card.value}</strong>
                                    <h3>{card.title}</h3>
                                    <p>{card.subtext}</p>
                                </button>
                            ))}
                        </section>

                        {/* MAIN TWO-COLUMN CONTENT GRID */}
                        <section className="admin-dashboard-content-grid">

                            {/* LEFT COLUMN: QUICK ACTIONS + HOSTEL OVERVIEW CHART */}
                            <div className="admin-dashboard-left-col">

                                {/* QUICK ACTIONS */}
                                <div className="admin-dashboard-panel">
                                    <div className="admin-dashboard-panel-head">
                                        <div>
                                            <span className="admin-dashboard-section-label">QUICK ACTIONS</span>
                                            <h2>Manage Hostel</h2>
                                        </div>
                                    </div>

                                    <div className="admin-dashboard-quick-grid">
                                        {quickActions.map((action) => (
                                            <button
                                                key={action.title}
                                                type="button"
                                                className="admin-dashboard-quick-card"
                                                onClick={() => navigate(action.path)}
                                            >
                                                <span className="admin-dashboard-quick-icon">{action.icon}</span>
                                                <strong>{action.title}</strong>
                                                <small>{action.subtitle}</small>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {/* HOSTEL OVERVIEW DOUGHNUT CHART */}
                                <div className="admin-dashboard-panel">
                                    <div className="admin-dashboard-panel-head">
                                        <div>
                                            <span className="admin-dashboard-section-label">HOSTEL OVERVIEW</span>
                                            <h2>Room Occupancy</h2>
                                        </div>
                                        <span className="admin-dashboard-bed-chip">
                                            {Number(stats.allocatedBeds || 0).toLocaleString("en-IN")} / {Number(stats.totalBeds || 0).toLocaleString("en-IN")} beds occupied
                                        </span>
                                    </div>

                                    {totalRoomsChart === 0 ? (
                                        <div className="admin-dashboard-empty-state">
                                            <div className="admin-dashboard-empty-ring" />
                                            <h3>No hostel rooms yet</h3>
                                            <p>Add rooms to view real-time occupancy statistics.</p>
                                        </div>
                                    ) : (
                                        <div className="admin-dashboard-overview-body">
                                            <div className="admin-dashboard-chart-wrap">
                                                <svg
                                                    className="admin-dashboard-doughnut"
                                                    viewBox="0 0 180 180"
                                                    role="img"
                                                    aria-label={`Hostel room occupancy: ${overview.occupiedRooms} occupied, ${overview.vacantRooms} vacant`}
                                                >
                                                    <circle
                                                        cx="90"
                                                        cy="90"
                                                        r={radius}
                                                        fill="transparent"
                                                        stroke="#f1f5f9"
                                                        strokeWidth="20"
                                                    />
                                                    {chartSlices.map((slice) => (
                                                        <circle
                                                            key={slice.key}
                                                            cx="90"
                                                            cy="90"
                                                            r={radius}
                                                            fill="transparent"
                                                            stroke={slice.color}
                                                            strokeWidth={hoveredSlice?.key === slice.key ? "24" : "20"}
                                                            strokeDasharray={`${slice.length} ${circumference}`}
                                                            strokeDashoffset={slice.offset}
                                                            transform="rotate(-90 90 90)"
                                                            className="admin-dashboard-chart-arc"
                                                            onMouseEnter={() => setHoveredSlice(slice)}
                                                            onMouseLeave={() => setHoveredSlice(null)}
                                                        />
                                                    ))}
                                                </svg>

                                                <div className="admin-dashboard-chart-center">
                                                    <strong>{totalRoomsChart}</strong>
                                                    <span>Total Rooms</span>
                                                </div>

                                                {hoveredSlice && (
                                                    <div className="admin-dashboard-chart-tooltip">
                                                        <strong>{hoveredSlice.label}</strong>
                                                        <span>{hoveredSlice.count} rooms ({hoveredSlice.percentage}%)</span>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="admin-dashboard-legend">
                                                {chartSlices.map((slice) => (
                                                    <div
                                                        key={slice.key}
                                                        className={`admin-dashboard-legend-row ${hoveredSlice?.key === slice.key ? "active" : ""}`}
                                                        onMouseEnter={() => setHoveredSlice(slice)}
                                                        onMouseLeave={() => setHoveredSlice(null)}
                                                    >
                                                        <div className="admin-dashboard-legend-left">
                                                            <span
                                                                className="admin-dashboard-legend-dot"
                                                                style={{ backgroundColor: slice.color }}
                                                            />
                                                            <span>{slice.label}</span>
                                                        </div>
                                                        <div className="admin-dashboard-legend-right">
                                                            <strong>{slice.count}</strong>
                                                            <small>{slice.percentage}%</small>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                            </div>

                            {/* RIGHT COLUMN: RECENT ACTIVITY */}
                            <div className="admin-dashboard-panel admin-dashboard-activity-panel">
                                <div className="admin-dashboard-panel-head">
                                    <div>
                                        <span className="admin-dashboard-section-label">RECENT ACTIVITY</span>
                                        <h2>Latest Updates</h2>
                                    </div>

                                    {allActivities.length > 5 && (
                                        <button
                                            type="button"
                                            className="admin-dashboard-view-all-btn"
                                            onClick={() => setShowAllActivities((prev) => !prev)}
                                        >
                                            {showAllActivities ? "Show Less" : `View All (${allActivities.length})`}
                                        </button>
                                    )}
                                </div>

                                {visibleActivities.length === 0 ? (
                                    <div className="admin-dashboard-empty-state">
                                        <div className="admin-dashboard-empty-icon">📋</div>
                                        <h3>No recent activity</h3>
                                        <p>Verified hostel activities will appear here automatically.</p>
                                    </div>
                                ) : (
                                    <ul className={`admin-dashboard-activity-list ${showAllActivities ? "expanded" : ""}`}>
                                        {visibleActivities.map((item) => {
                                            const meta = ACTIVITY_ICONS[item.type] || { icon: "📌", tone: "slate" };
                                            return (
                                                <li key={item.id} className="admin-dashboard-activity-item">
                                                    <div className={`admin-dashboard-activity-icon ${meta.tone}`}>
                                                        {meta.icon}
                                                    </div>
                                                    <div className="admin-dashboard-activity-body">
                                                        <div className="admin-dashboard-activity-top">
                                                            <strong>{item.title}</strong>
                                                            <time
                                                                dateTime={item.timestamp}
                                                                title={formatFullDateTime(item.timestamp)}
                                                            >
                                                                {formatRelativeTime(item.timestamp)}
                                                            </time>
                                                        </div>
                                                        <p>{item.description}</p>
                                                        {item.meta && (
                                                            <span className="admin-dashboard-activity-meta">{item.meta}</span>
                                                        )}
                                                    </div>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>

                        </section>
                    </>
                )}

                {/* FOOTER */}
                <footer className="admin-dashboard-footer">
                    <p>© {currentYear} Hostel Management System. All rights reserved.</p>
                    <span>Admin Panel</span>
                </footer>

            </main>
        </div>
    );
}

export default AdminDashboard;
