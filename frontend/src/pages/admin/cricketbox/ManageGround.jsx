import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./ManageGround.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function GroundIcon({ name, size = 16 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.9",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "search":
            return <svg {...props}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>;
        case "plus":
            return <svg {...props}><path d="M5 12h14" /><path d="M12 5v14" /></svg>;
        case "history":
            return <svg {...props}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /><path d="M12 7v5l4 2" /></svg>;
        case "reports":
            return <svg {...props}><path d="M3 3v18h18" /><path d="m19 9-5 5-4-4-3 3" /></svg>;
        case "map-pin":
            return <svg {...props}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></svg>;
        case "users":
            return <svg {...props}><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
        case "clock":
            return <svg {...props}><circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" /></svg>;
        case "timer":
            return <svg {...props}><line x1="10" x2="14" y1="2" y2="2" /><line x1="12" x2="15" y1="14" y2="11" /><circle cx="12" cy="14" r="8" /></svg>;
        case "pencil":
            return <svg {...props}><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" /></svg>;
        case "trash":
            return <svg {...props}><path d="M3 6h18" /><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6" /><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2" /><line x1="10" x2="10" y1="11" y2="17" /><line x1="14" x2="14" y1="11" y2="17" /></svg>;
        default:
            return <svg {...props}><circle cx="12" cy="12" r="9" /></svg>;
    }
}

function ManageGround() {
    const navigate = useNavigate();
    const [grounds, setGrounds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    const handleLogout = useCallback(() => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    }, [navigate]);

    const fetchGrounds = useCallback(async () => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        try {
            setLoading(true);
            setError("");

            const response = await fetch(`${API_URL}/api/admin/cricket-grounds`, {
                method: "GET",
                headers: { Authorization: `Bearer ${token}` }
            });

            if (response.status === 401) {
                handleLogout();
                return;
            }

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to load cricket grounds.");
            }

            setGrounds(Array.isArray(data.grounds) ? data.grounds : []);
        } catch (err) {
            console.error("Fetch Grounds Error:", err);
            setError(err.message || "Cannot connect to backend server.");
        } finally {
            setLoading(false);
        }
    }, [handleLogout, navigate]);

    useEffect(() => {
        Promise.resolve().then(() => {
            fetchGrounds();
        });
    }, [fetchGrounds]);

    const handleDelete = async (id) => {
        const confirmDelete = window.confirm("Are you sure you want to delete this cricket ground?");
        if (!confirmDelete) return;

        const token = localStorage.getItem("adminToken");
        try {
            const response = await fetch(`${API_URL}/api/admin/cricket-grounds/${id}`, {
                method: "DELETE",
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to delete ground.");
            }
            setGrounds((prev) => prev.filter((g) => g.id !== id));
            alert("Cricket ground deleted successfully.");
        } catch (err) {
            console.error("Delete Ground Error:", err);
            alert(err.message || "Unable to delete ground.");
        }
    };

    const formatTime = (time) => {
        if (!time) return "—";
        const parts = String(time).split(":");
        const hour = Number(parts[0]);
        const minute = parts[1] || "00";
        if (Number.isNaN(hour)) return time;
        const period = hour >= 12 ? "PM" : "AM";
        const formattedHour = hour % 12 || 12;
        return `${formattedHour}:${minute} ${period}`;
    };

    const filteredGrounds = grounds.filter((ground) => {
        const searchText = search.trim().toLowerCase();
        if (!searchText) return true;
        return (
            String(ground.name || "").toLowerCase().includes(searchText) ||
            String(ground.location || "").toLowerCase().includes(searchText) ||
            String(ground.description || "").toLowerCase().includes(searchText)
        );
    });

    return (
        <div className="manage-ground-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="manage-ground-main">
                <header className="manage-ground-header">
                    <div>
                        <span className="manage-ground-eyebrow">CRICKET BOX MANAGEMENT</span>
                        <h1>Manage Grounds</h1>
                        <p>Manage cricket grounds, availability and pricing.</p>
                    </div>
                </header>

                <section className="manage-ground-toolbar">
                    <div className="manage-ground-search">
                        <span className="manage-ground-search-icon">
                            <GroundIcon name="search" size={17} />
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search ground, location..."
                            aria-label="Search grounds"
                        />
                    </div>

                    <div className="manage-ground-toolbar-actions">
                        <div className="manage-ground-total">
                            {loading ? "—" : filteredGrounds.length} Grounds
                        </div>

                        <button
                            type="button"
                            className="manage-ground-btn-primary"
                            onClick={() => navigate("/admin/cricket-box/add")}
                        >
                            <GroundIcon name="plus" size={16} />
                            <span>Add Ground</span>
                        </button>

                        <button
                            type="button"
                            className="manage-ground-btn-secondary"
                            onClick={() => navigate("/admin/cricket-box/booking-history")}
                        >
                            <GroundIcon name="history" size={16} />
                            <span>Booking History</span>
                        </button>

                        <button
                            type="button"
                            className="manage-ground-btn-secondary"
                            onClick={() => navigate("/admin/cricket-box/reports")}
                        >
                            <GroundIcon name="reports" size={16} />
                            <span>Reports</span>
                        </button>
                    </div>
                </section>

                {loading && (
                    <div className="manage-ground-inline-status">
                        Loading cricket grounds...
                    </div>
                )}

                {!loading && error && (
                    <div className="manage-ground-state error" role="alert">
                        <h3>Unable to Load Grounds</h3>
                        <p>{error}</p>
                        <button type="button" className="manage-ground-btn-primary" onClick={fetchGrounds}>
                            Try Again
                        </button>
                    </div>
                )}

                {!loading && !error && filteredGrounds.length === 0 && (
                    <div className="manage-ground-state">
                        <h3>No Cricket Grounds Found</h3>
                        <p>
                            {search.trim()
                                ? "No cricket grounds match your search."
                                : "Add your first cricket box to start accepting bookings."}
                        </p>
                        <button
                            type="button"
                            className="manage-ground-btn-primary"
                            onClick={() => navigate("/admin/cricket-box/add")}
                        >
                            <GroundIcon name="plus" size={16} />
                            <span>Add Ground</span>
                        </button>
                    </div>
                )}

                {!loading && !error && filteredGrounds.length > 0 && (
                    <section className="manage-ground-grid">
                        {filteredGrounds.map((ground) => (
                            <article className="manage-ground-card" key={ground.id}>
                                <div className="manage-ground-card-top">
                                    <div>
                                        <h2>{ground.name || "Unnamed Ground"}</h2>
                                        <p className="manage-ground-location">
                                            <GroundIcon name="map-pin" size={14} />
                                            <span>{ground.location || "Location not available"}</span>
                                        </p>
                                    </div>
                                    <span
                                        className={`manage-ground-status ${String(ground.status || "Active").toLowerCase()}`}
                                    >
                                        {ground.status || "Active"}
                                    </span>
                                </div>

                                <p className="manage-ground-description">
                                    {ground.description || "No description available."}
                                </p>

                                <div className="manage-ground-details">
                                    <div className="manage-ground-metric">
                                        <span>
                                            <GroundIcon name="users" size={13} /> Capacity
                                        </span>
                                        <strong>{ground.capacity ? `${ground.capacity} Players` : "—"}</strong>
                                    </div>
                                    <div className="manage-ground-metric">
                                        <span>Price / Hour</span>
                                        <strong>
                                            ₹{Number(ground.price_per_hour || 0).toLocaleString("en-IN")}
                                        </strong>
                                    </div>
                                </div>

                                <div className="manage-ground-meta-list">
                                    <div className="manage-ground-meta-item">
                                        <GroundIcon name="clock" size={15} />
                                        <span>
                                            {formatTime(ground.opening_time)} – {formatTime(ground.closing_time)}
                                        </span>
                                    </div>
                                    <div className="manage-ground-meta-item">
                                        <GroundIcon name="timer" size={15} />
                                        <span>Slot Duration: {ground.slot_duration || 60} Minutes</span>
                                    </div>
                                </div>

                                <div className="manage-ground-actions">
                                    <button
                                        type="button"
                                        className="manage-ground-edit"
                                        onClick={() => navigate(`/admin/cricket-box/edit/${ground.id}`)}
                                    >
                                        <GroundIcon name="pencil" size={15} />
                                        <span>Edit</span>
                                    </button>
                                    <button
                                        type="button"
                                        className="manage-ground-delete"
                                        onClick={() => handleDelete(ground.id)}
                                    >
                                        <GroundIcon name="trash" size={15} />
                                        <span>Delete</span>
                                    </button>
                                </div>
                            </article>
                        ))}
                    </section>
                )}

                <footer className="manage-ground-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default ManageGround;
