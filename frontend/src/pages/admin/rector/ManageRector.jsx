import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./ManageRector.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function getPhotoUrl(photo) {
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
    const normalized = value.replace(/^\/+/, "").replace(/^rectors\//, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/rectors/${normalized}`;
}

function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "RC";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

function RectorIcon({ name, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.9,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "users":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            );
        case "user-check":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <polyline points="16 11 18 13 22 9" />
                </svg>
            );
        case "user-x":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <line x1="17" y1="8" x2="22" y2="13" />
                    <line x1="22" y1="8" x2="17" y2="13" />
                </svg>
            );
        case "search":
            return (
                <svg {...props}>
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
            );
        case "plus":
            return (
                <svg {...props}>
                    <line x1="12" y1="5" x2="12" y2="19" />
                    <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
            );
        case "pencil":
            return (
                <svg {...props}>
                    <path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                    <path d="m15 5 4 4" />
                </svg>
            );
        case "power":
            return (
                <svg {...props}>
                    <path d="M12 2v10" />
                    <path d="M18.4 6.6a9 9 0 1 1-12.77.04" />
                </svg>
            );
        case "alert":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        default:
            return null;
    }
}

export default function ManageRector() {
    const navigate = useNavigate();
    const [rectors, setRectors] = useState([]);
    const [loading, setLoading] = useState(true);
    const [actionId, setActionId] = useState(null);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [brokenPhotos, setBrokenPhotos] = useState({});

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        let cancelled = false;

        const loadRectors = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(`${API_URL}/api/admin/rectors`, {
                    method: "GET",
                    headers: {
                        Authorization: `Bearer ${token}`
                    }
                });

                if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message || "Failed to fetch rectors."
                    );
                }

                if (!cancelled) {
                    setRectors(Array.isArray(data.rectors) ? data.rectors : []);
                }
            } catch (err) {
                console.error("Fetch Rectors Error:", err);
                if (!cancelled) {
                    setError(err.message || "Unable to load rectors.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(loadRectors);

        return () => {
            cancelled = true;
        };
    }, [navigate]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const changeStatus = async (member) => {
        const nextStatus =
            String(member.status || "active").toLowerCase() === "active"
                ? "inactive"
                : "active";

        try {
            setActionId(member.id);
            setError("");

            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }

            const response = await fetch(
                `${API_URL}/api/admin/rectors/${member.id}/status`,
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    body: JSON.stringify({ status: nextStatus })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message ||
                        `Failed to ${
                            nextStatus === "active" ? "activate" : "deactivate"
                        } rector.`
                );
            }

            setRectors((previous) =>
                previous.map((item) =>
                    item.id === member.id
                        ? data.rector || { ...item, status: nextStatus }
                        : item
                )
            );
        } catch (err) {
            console.error("Change Rector Status Error:", err);
            setError(err.message || "Unable to change rector status.");
        } finally {
            setActionId(null);
        }
    };

    const filteredRectors = useMemo(() => {
        const query = search.trim().toLowerCase();

        return rectors.filter((member) => {
            const mobile = member.phone || member.mobile || "";
            const matchesSearch =
                !query ||
                String(member.rector_id || "")
                    .toLowerCase()
                    .includes(query) ||
                String(member.name || "")
                    .toLowerCase()
                    .includes(query) ||
                String(member.email || "")
                    .toLowerCase()
                    .includes(query) ||
                String(mobile).toLowerCase().includes(query);

            const currentStatus = String(
                member.status || "active"
            ).toLowerCase();
            const matchesStatus =
                statusFilter === "All" ||
                currentStatus === statusFilter.toLowerCase();

            return matchesSearch && matchesStatus;
        });
    }, [rectors, search, statusFilter]);

    const totalRectors = rectors.length;
    const activeRectors = rectors.filter(
        (member) => String(member.status || "").toLowerCase() === "active"
    ).length;
    const inactiveRectors = rectors.filter(
        (member) => String(member.status || "").toLowerCase() === "inactive"
    ).length;

    return (
        <div className="manage-rector-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="manage-rector-main">
                <header className="manage-rector-header">
                    <div className="manage-rector-header-text">
                        <span className="manage-rector-eyebrow">
                            RECTOR MANAGEMENT
                        </span>
                        <h1>Manage Rectors</h1>
                        <p>Manage hostel rector accounts and responsibilities.</p>
                    </div>
                </header>

                <section className="manage-rector-summary">
                    <div className="manage-rector-summary-card">
                        <div className="manage-rector-summary-icon total">
                            <RectorIcon name="users" size={20} />
                        </div>
                        <div className="manage-rector-summary-body">
                            <small>TOTAL RECTORS</small>
                            <strong>{loading ? "—" : totalRectors}</strong>
                        </div>
                    </div>

                    <div className="manage-rector-summary-card">
                        <div className="manage-rector-summary-icon active">
                            <RectorIcon name="user-check" size={20} />
                        </div>
                        <div className="manage-rector-summary-body">
                            <small>ACTIVE RECTORS</small>
                            <strong>{loading ? "—" : activeRectors}</strong>
                        </div>
                    </div>

                    <div className="manage-rector-summary-card">
                        <div className="manage-rector-summary-icon inactive">
                            <RectorIcon name="user-x" size={20} />
                        </div>
                        <div className="manage-rector-summary-body">
                            <small>INACTIVE RECTORS</small>
                            <strong>{loading ? "—" : inactiveRectors}</strong>
                        </div>
                    </div>
                </section>

                {error && (
                    <div className="manage-rector-error" role="alert">
                        <RectorIcon name="alert" size={18} />
                        <span>{error}</span>
                    </div>
                )}

                <section className="manage-rector-toolbar">
                    <div className="manage-rector-search">
                        <span className="manage-rector-search-icon">
                            <RectorIcon name="search" size={16} />
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search rector ID, name, email or mobile..."
                        />
                    </div>

                    <select
                        className="manage-rector-filter"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filter by rector status"
                    >
                        <option value="All">All Status</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                    </select>

                    <button
                        type="button"
                        className="manage-rector-add-button"
                        onClick={() => navigate("/admin/rectors/add")}
                    >
                        <RectorIcon name="plus" size={16} />
                        <span>Add Rector</span>
                    </button>
                </section>

                <section className="manage-rector-card">
                    <div className="manage-rector-card-header">
                        <h2>Rector Directory</h2>
                        <span className="manage-rector-count">
                            {loading
                                ? "Loading..."
                                : `${filteredRectors.length} Records`}
                        </span>
                    </div>

                    {loading ? (
                        <div
                            className="manage-rector-inline-loading"
                            role="status"
                        >
                            Loading rector directory...
                        </div>
                    ) : filteredRectors.length === 0 ? (
                        <div className="manage-rector-empty">
                            <div className="manage-rector-empty-icon">
                                <RectorIcon name="users" size={24} />
                            </div>
                            <h3>No Rector Found</h3>
                            <p>
                                No rector members match the selected filters.
                            </p>
                        </div>
                    ) : (
                        <div className="manage-rector-table-wrapper">
                            <table className="manage-rector-table">
                                <thead>
                                    <tr>
                                        <th>Rector</th>
                                        <th>Contact</th>
                                        <th>Monthly Salary</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredRectors.map((member) => {
                                        const isActive =
                                            String(
                                                member.status || "active"
                                            ).toLowerCase() === "active";
                                        const photoUrl = getPhotoUrl(
                                            member.photo
                                        );
                                        const showPhoto =
                                            Boolean(photoUrl) &&
                                            !brokenPhotos[member.id];
                                        const mobile =
                                            member.phone || member.mobile;

                                        return (
                                            <tr key={member.id}>
                                                <td>
                                                    <div className="manage-rector-person">
                                                        <div className="manage-rector-avatar">
                                                            {showPhoto ? (
                                                                <img
                                                                    src={
                                                                        photoUrl
                                                                    }
                                                                    alt={
                                                                        member.name ||
                                                                        "Rector"
                                                                    }
                                                                    onError={() =>
                                                                        setBrokenPhotos(
                                                                            (
                                                                                prev
                                                                            ) => ({
                                                                                ...prev,
                                                                                [member.id]: true
                                                                            })
                                                                        )
                                                                    }
                                                                />
                                                            ) : (
                                                                getInitials(
                                                                    member.name
                                                                )
                                                            )}
                                                        </div>
                                                        <div className="manage-rector-person-meta">
                                                            <strong>
                                                                {member.name ||
                                                                    "Unknown"}
                                                            </strong>
                                                            <span>
                                                                {member.rector_id ||
                                                                    "—"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="manage-rector-contact">
                                                        <span className="manage-rector-email">
                                                            {member.email ||
                                                                "—"}
                                                        </span>
                                                        <span className="manage-rector-mobile">
                                                            {mobile || "—"}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td>
                                                    <strong className="manage-rector-salary">
                                                        ₹
                                                        {Number(
                                                            member.salary || 0
                                                        ).toLocaleString(
                                                            "en-IN"
                                                        )}
                                                    </strong>
                                                </td>

                                                <td>
                                                    <span
                                                        className={`manage-rector-status ${
                                                            isActive
                                                                ? "active"
                                                                : "inactive"
                                                        }`}
                                                    >
                                                        {isActive
                                                            ? "Active"
                                                            : "Inactive"}
                                                    </span>
                                                </td>

                                                <td>
                                                    <div className="manage-rector-actions">
                                                        <button
                                                            type="button"
                                                            className="manage-rector-edit"
                                                            aria-label={`Edit ${member.name || "rector"}`}
                                                            title="Edit Rector"
                                                            onClick={() =>
                                                                navigate(
                                                                    `/admin/rectors/edit/${member.id}`
                                                                )
                                                            }
                                                        >
                                                            <RectorIcon
                                                                name="pencil"
                                                                size={14}
                                                            />
                                                            <span>Edit</span>
                                                        </button>

                                                        {isActive ? (
                                                            <button
                                                                type="button"
                                                                className="manage-rector-deactivate"
                                                                aria-label={`Deactivate ${member.name || "rector"}`}
                                                                title="Deactivate Rector"
                                                                disabled={
                                                                    actionId ===
                                                                    member.id
                                                                }
                                                                onClick={() =>
                                                                    changeStatus(
                                                                        member
                                                                    )
                                                                }
                                                            >
                                                                <RectorIcon
                                                                    name="power"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    {actionId ===
                                                                    member.id
                                                                        ? "..."
                                                                        : "Deactivate"}
                                                                </span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="manage-rector-activate"
                                                                aria-label={`Activate ${member.name || "rector"}`}
                                                                title="Activate Rector"
                                                                disabled={
                                                                    actionId ===
                                                                    member.id
                                                                }
                                                                onClick={() =>
                                                                    changeStatus(
                                                                        member
                                                                    )
                                                                }
                                                            >
                                                                <RectorIcon
                                                                    name="power"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    {actionId ===
                                                                    member.id
                                                                        ? "..."
                                                                        : "Activate"}
                                                                </span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </main>
        </div>
    );
}
