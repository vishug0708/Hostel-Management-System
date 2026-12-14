import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { formatStaffRoleDisplay } from "../../components/cricketPortalUtils";
import "./ManageStaff.css";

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
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/staff/${normalized}`;
}

function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "ST";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
        return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
}

function StaffIcon({ name, size = 18 }) {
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

function ManageStaff() {
    const navigate = useNavigate();
    const [staff, setStaff] = useState([]);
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

        const loadStaff = async () => {
            try {
                setLoading(true);
                setError("");

                const response = await fetch(`${API_URL}/api/admin/staff`, {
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
                    throw new Error(data.message || "Failed to fetch staff.");
                }

                if (!cancelled) {
                    setStaff(Array.isArray(data.staff) ? data.staff : []);
                }
            } catch (err) {
                console.error("Fetch Staff Error:", err);
                if (!cancelled) {
                    setError(err.message || "Unable to load staff.");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        Promise.resolve().then(loadStaff);

        return () => {
            cancelled = true;
        };
    }, [navigate]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const changeStatus = async (id, status) => {
        try {
            setActionId(id);
            setError("");

            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }

            const response = await fetch(
                `${API_URL}/api/admin/staff/${id}/status`,
                {
                    method: "PATCH",
                    headers: {
                        Authorization: `Bearer ${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({ status })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message ||
                        `Failed to ${
                            status === "active" ? "activate" : "deactivate"
                        } staff.`
                );
            }

            setStaff((previous) =>
                previous.map((member) =>
                    member.id === id ? { ...member, status } : member
                )
            );
        } catch (err) {
            console.error("Change Staff Status Error:", err);
            setError(err.message || "Unable to change staff status.");
        } finally {
            setActionId(null);
        }
    };

    const filteredStaff = useMemo(() => {
        const searchText = search.trim().toLowerCase();

        return staff.filter((member) => {
            const assignedNames = Array.isArray(member.assigned_grounds)
                ? member.assigned_grounds.map((g) => g.name).join(" ")
                : "";
            const matchesSearch =
                !searchText ||
                String(member.staff_id || "")
                    .toLowerCase()
                    .includes(searchText) ||
                String(member.name || "")
                    .toLowerCase()
                    .includes(searchText) ||
                String(member.email || "")
                    .toLowerCase()
                    .includes(searchText) ||
                String(member.mobile || "")
                    .toLowerCase()
                    .includes(searchText) ||
                String(member.role || "")
                    .toLowerCase()
                    .includes(searchText) ||
                formatStaffRoleDisplay(member.role)
                    .toLowerCase()
                    .includes(searchText) ||
                assignedNames.toLowerCase().includes(searchText);

            const currentStatus = String(member.status || "active").toLowerCase();
            const matchesStatus =
                statusFilter === "All" ||
                currentStatus === statusFilter.toLowerCase();

            return matchesSearch && matchesStatus;
        });
    }, [staff, search, statusFilter]);

    const totalStaff = staff.length;
    const activeStaff = staff.filter(
        (member) => String(member.status || "").toLowerCase() === "active"
    ).length;
    const inactiveStaff = staff.filter(
        (member) => String(member.status || "").toLowerCase() === "inactive"
    ).length;

    return (
        <div className="manage-staff-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="manage-staff-main">
                <header className="manage-staff-header">
                    <div className="manage-staff-header-text">
                        <span className="manage-staff-eyebrow">
                            STAFF MANAGEMENT
                        </span>
                        <h1>Manage Staff</h1>
                        <p>Manage hostel staff accounts and responsibilities.</p>
                    </div>
                </header>

                <section className="manage-staff-summary">
                    <div className="manage-staff-summary-card">
                        <div className="manage-staff-summary-icon total">
                            <StaffIcon name="users" size={20} />
                        </div>
                        <div className="manage-staff-summary-body">
                            <small>TOTAL STAFF</small>
                            <strong>{loading ? "—" : totalStaff}</strong>
                        </div>
                    </div>

                    <div className="manage-staff-summary-card">
                        <div className="manage-staff-summary-icon active">
                            <StaffIcon name="user-check" size={20} />
                        </div>
                        <div className="manage-staff-summary-body">
                            <small>ACTIVE STAFF</small>
                            <strong>{loading ? "—" : activeStaff}</strong>
                        </div>
                    </div>

                    <div className="manage-staff-summary-card">
                        <div className="manage-staff-summary-icon inactive">
                            <StaffIcon name="user-x" size={20} />
                        </div>
                        <div className="manage-staff-summary-body">
                            <small>INACTIVE STAFF</small>
                            <strong>{loading ? "—" : inactiveStaff}</strong>
                        </div>
                    </div>
                </section>

                {error && (
                    <div className="manage-staff-error" role="alert">
                        <StaffIcon name="alert" size={18} />
                        <span>{error}</span>
                    </div>
                )}

                <section className="manage-staff-toolbar">
                    <div className="manage-staff-search">
                        <span className="manage-staff-search-icon">
                            <StaffIcon name="search" size={16} />
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Search staff ID, name, email, mobile or role..."
                        />
                    </div>

                    <select
                        className="manage-staff-filter"
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                        aria-label="Filter by staff status"
                    >
                        <option value="All">All Status</option>
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                    </select>

                    <button
                        type="button"
                        className="manage-staff-add-button"
                        onClick={() => navigate("/admin/staff/add")}
                    >
                        <StaffIcon name="plus" size={16} />
                        <span>Add Staff</span>
                    </button>
                </section>

                <section className="manage-staff-card">
                    <div className="manage-staff-card-header">
                        <h2>Staff Directory</h2>
                        <span className="manage-staff-count">
                            {loading
                                ? "Loading..."
                                : `${filteredStaff.length} Records`}
                        </span>
                    </div>

                    {loading ? (
                        <div
                            className="manage-staff-inline-loading"
                            role="status"
                        >
                            Loading staff directory...
                        </div>
                    ) : filteredStaff.length === 0 ? (
                        <div className="manage-staff-empty">
                            <div className="manage-staff-empty-icon">
                                <StaffIcon name="users" size={24} />
                            </div>
                            <h3>No Staff Found</h3>
                            <p>No staff members match the selected filters.</p>
                        </div>
                    ) : (
                        <div className="manage-staff-table-wrapper">
                            <table className="manage-staff-table">
                                <thead>
                                    <tr>
                                        <th>Staff</th>
                                        <th>Contact</th>
                                        <th>Role</th>
                                        <th>Monthly Salary</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredStaff.map((member) => {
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

                                        return (
                                            <tr key={member.id}>
                                                <td>
                                                    <div className="manage-staff-person">
                                                        <div className="manage-staff-avatar">
                                                            {showPhoto ? (
                                                                <img
                                                                    src={
                                                                        photoUrl
                                                                    }
                                                                    alt={
                                                                        member.name ||
                                                                        "Staff"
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
                                                        <div className="manage-staff-person-meta">
                                                            <strong>
                                                                {member.name ||
                                                                    "Unknown"}
                                                            </strong>
                                                            <span>
                                                                {member.staff_id ||
                                                                    "—"}
                                                            </span>
                                                        </div>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="manage-staff-contact">
                                                        <span className="manage-staff-email">
                                                            {member.email ||
                                                                "—"}
                                                        </span>
                                                        <span className="manage-staff-mobile">
                                                            {member.mobile ||
                                                                "—"}
                                                        </span>
                                                    </div>
                                                </td>

                                                <td>
                                                    <div className="manage-staff-role-cell">
                                                        <span className="manage-staff-role">
                                                            {formatStaffRoleDisplay(
                                                                member.role
                                                            )}
                                                        </span>
                                                        {Array.isArray(
                                                            member.assigned_grounds
                                                        ) &&
                                                            member
                                                                .assigned_grounds
                                                                .length > 0 && (
                                                                <span className="manage-staff-grounds">
                                                                    {member.assigned_grounds
                                                                        .map(
                                                                            (
                                                                                g
                                                                            ) =>
                                                                                g.name
                                                                        )
                                                                        .join(
                                                                            ", "
                                                                        )}
                                                                </span>
                                                            )}
                                                    </div>
                                                </td>

                                                <td>
                                                    <strong className="manage-staff-salary">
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
                                                        className={`manage-staff-status ${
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
                                                    <div className="manage-staff-actions">
                                                        <button
                                                            type="button"
                                                            className="manage-staff-edit"
                                                            aria-label={`Edit ${member.name || "staff"}`}
                                                            title="Edit Staff"
                                                            onClick={() =>
                                                                navigate(
                                                                    `/admin/staff/edit/${member.id}`
                                                                )
                                                            }
                                                        >
                                                            <StaffIcon
                                                                name="pencil"
                                                                size={14}
                                                            />
                                                            <span>Edit</span>
                                                        </button>

                                                        {isActive ? (
                                                            <button
                                                                type="button"
                                                                className="manage-staff-deactivate"
                                                                aria-label={`Deactivate ${member.name || "staff"}`}
                                                                title="Deactivate Staff"
                                                                disabled={
                                                                    actionId ===
                                                                    member.id
                                                                }
                                                                onClick={() =>
                                                                    changeStatus(
                                                                        member.id,
                                                                        "inactive"
                                                                    )
                                                                }
                                                            >
                                                                <StaffIcon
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
                                                                className="manage-staff-activate"
                                                                aria-label={`Activate ${member.name || "staff"}`}
                                                                title="Activate Staff"
                                                                disabled={
                                                                    actionId ===
                                                                    member.id
                                                                }
                                                                onClick={() =>
                                                                    changeStatus(
                                                                        member.id,
                                                                        "active"
                                                                    )
                                                                }
                                                            >
                                                                <StaffIcon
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

export default ManageStaff;
