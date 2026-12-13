import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchRoomByIdCached,
    getCachedRoomById,
    invalidateRoomCache
} from "./roomCache";
import { RoomIcon } from "./roomUi";
import "./RoomManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const EditRoom = () => {
    const navigate = useNavigate();
    const { id } = useParams();

    const initial = useMemo(() => getCachedRoomById(id), [id]);
    const initialRoom = initial.data?.room || null;

    const [formData, setFormData] = useState(() => ({
        block: initialRoom?.block || "",
        room_no: initialRoom?.room_no || "",
        room_type: initialRoom?.room_type || "",
        total_beds: initialRoom?.total_beds || "",
        fees: initialRoom?.fees ?? "",
        status: initialRoom?.status || "Available",
        hostel: initialRoom?.hostel || ""
    }));

    const [allocatedBeds, setAllocatedBeds] = useState(() => Number(initialRoom?.allocated_beds || 0));
    const [loading, setLoading] = useState(() => !initialRoom);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const loadRoom = useCallback(
        async ({ background = false } = {}) => {
            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }
            try {
                if (!background) setError("");
                const payload = await fetchRoomByIdCached({
                    apiUrl: API_URL,
                    token,
                    id
                });
                const room = payload.room;
                setFormData({
                    block: room.block || "",
                    room_no: room.room_no || "",
                    room_type: room.room_type || "",
                    total_beds: room.total_beds || "",
                    fees: room.fees ?? "",
                    status: room.status || "Available",
                    hostel: room.hostel || ""
                });
                setAllocatedBeds(Number(room.allocated_beds || 0));
                setError("");
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                console.error("Fetch Room Error:", err);
                if (!background) {
                    setError(err.message || "Unable to load room.");
                }
            } finally {
                setLoading(false);
            }
        },
        [id, navigate]
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            if (initialRoom) {
                loadRoom({ background: true });
            } else {
                loadRoom({ background: false });
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [initialRoom, loadRoom]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        setError("");
        setSuccess("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        setError("");
        setSuccess("");

        if (!formData.block.trim()) {
            setError("Please enter block.");
            return;
        }
        if (!formData.room_no.trim()) {
            setError("Please enter room number.");
            return;
        }
        if (!formData.room_type.trim()) {
            setError("Please select room type.");
            return;
        }
        if (!formData.total_beds || Number(formData.total_beds) <= 0) {
            setError("Total beds must be greater than 0.");
            return;
        }
        if (Number(formData.total_beds) < allocatedBeds) {
            setError(
                `Total beds cannot be less than ${allocatedBeds} because ${allocatedBeds} beds are currently allocated.`
            );
            return;
        }
        if (formData.fees === "" || Number(formData.fees) < 0) {
            setError("Please enter valid room fees.");
            return;
        }
        if (!formData.hostel.trim()) {
            setError("Please enter hostel name.");
            return;
        }

        try {
            setSubmitting(true);
            const token = localStorage.getItem("adminToken");
            const response = await fetch(`${API_URL}/api/admin/rooms/${id}`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    block: formData.block.trim().toUpperCase(),
                    room_no: formData.room_no.trim().toUpperCase(),
                    room_type: formData.room_type.trim(),
                    total_beds: Number(formData.total_beds),
                    fees: Number(formData.fees),
                    status: formData.status,
                    hostel: formData.hostel.trim()
                })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Failed to update room.");
            }

            invalidateRoomCache(id);
            setSuccess("Room updated successfully.");
            navigate("/admin/rooms");
        } catch (err) {
            console.error("Update Room Error:", err);
            setError(err.message || "Unable to update room.");
        } finally {
            setSubmitting(false);
        }
    };

    const totalBedsNum = Number(formData.total_beds || 0);
    const vacantBeds = Math.max(0, totalBedsNum - allocatedBeds);

    return (
        <div className="rm-page">
            <AdminSidebar showMobileBar />

            <main className="rm-main">
                <header className="rm-topbar">
                    <div>
                        <span className="rm-eyebrow">ROOM MANAGEMENT</span>
                        <h1>Edit Room</h1>
                        <p>Update room specifications, bed capacity, and availability status.</p>
                    </div>

                    <div className="rm-topbar-actions">
                        <button
                            type="button"
                            className="rm-btn-secondary"
                            onClick={() => navigate("/admin/rooms")}
                        >
                            <RoomIcon name="arrow-left" size={16} />
                            <span>Back to Rooms</span>
                        </button>
                    </div>
                </header>

                {loading ? (
                    <section className="rm-card">
                        <div className="rm-card-body">
                            <div className="rm-form-grid">
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                    <div key={n} className="rm-field">
                                        <div className="rm-skeleton-line" style={{ width: "35%" }} />
                                        <div className="rm-skeleton-line" style={{ height: 44 }} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                        <section className="rm-stats-grid" aria-label="Current room occupancy">
                            <div className="rm-stat-card">
                                <div className="rm-stat-icon">
                                    <RoomIcon name="bed-double" size={22} />
                                </div>
                                <div className="rm-stat-body">
                                    <strong>{totalBedsNum}</strong>
                                    <span>Total Beds</span>
                                </div>
                            </div>
                            <div className="rm-stat-card">
                                <div className="rm-stat-icon allocated">
                                    <RoomIcon name="user-check" size={22} />
                                </div>
                                <div className="rm-stat-body">
                                    <strong>{allocatedBeds}</strong>
                                    <span>Allocated Beds</span>
                                </div>
                            </div>
                            <div className="rm-stat-card">
                                <div className="rm-stat-icon vacant">
                                    <RoomIcon name="check-circle" size={22} />
                                </div>
                                <div className="rm-stat-body">
                                    <strong>{vacantBeds}</strong>
                                    <span>Vacant Beds</span>
                                </div>
                            </div>
                        </section>

                        <form className="rm-card" onSubmit={handleSubmit}>
                            <div className="rm-banner">
                                <div className="rm-banner-left">
                                    <div className="rm-banner-icon">
                                        <RoomIcon name="bed-double" size={26} />
                                    </div>
                                    <div>
                                        <h2>Room {formData.room_no || "—"}</h2>
                                        <p>
                                            Block {formData.block || "—"} · {formData.hostel || "Virtuous Hostel"}
                                        </p>
                                    </div>
                                </div>
                                <span
                                    className={`rm-status-pill ${
                                        formData.status === "Reserved"
                                            ? "rm-status-reserved"
                                            : formData.status === "Not In Use"
                                            ? "rm-status-inactive"
                                            : "rm-status-available"
                                    }`}
                                >
                                    {formData.status}
                                </span>
                            </div>

                            <div className="rm-card-body">
                                <div className="rm-form-grid">
                                    <div className="rm-field">
                                        <label htmlFor="er-block">Block *</label>
                                        <input
                                            id="er-block"
                                            type="text"
                                            name="block"
                                            className="rm-input"
                                            value={formData.block}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-room-no">Room Number *</label>
                                        <input
                                            id="er-room-no"
                                            type="text"
                                            name="room_no"
                                            className="rm-input"
                                            value={formData.room_no}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-type">Room Type *</label>
                                        <input
                                            id="er-type"
                                            type="text"
                                            name="room_type"
                                            className="rm-input"
                                            value={formData.room_type}
                                            onChange={handleChange}
                                            placeholder="e.g. Standard / AC"
                                            required
                                        />
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-beds">Total Beds *</label>
                                        <input
                                            id="er-beds"
                                            type="number"
                                            name="total_beds"
                                            min={Math.max(1, allocatedBeds)}
                                            className="rm-input"
                                            value={formData.total_beds}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-fees">Room Fees (₹) *</label>
                                        <input
                                            id="er-fees"
                                            type="number"
                                            name="fees"
                                            min="0"
                                            step="0.01"
                                            className="rm-input"
                                            value={formData.fees}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-status">Room Status *</label>
                                        <select
                                            id="er-status"
                                            name="status"
                                            className="rm-select"
                                            value={formData.status}
                                            onChange={handleChange}
                                        >
                                            <option value="Available">Available</option>
                                            <option value="Reserved">Reserved</option>
                                            <option value="Not In Use">Not In Use</option>
                                        </select>
                                    </div>
                                    <div className="rm-field">
                                        <label htmlFor="er-hostel">Hostel Name *</label>
                                        <input
                                            id="er-hostel"
                                            type="text"
                                            name="hostel"
                                            className="rm-input"
                                            value={formData.hostel}
                                            onChange={handleChange}
                                            required
                                        />
                                    </div>
                                </div>

                                <div>
                                    <h3 className="rm-section-title">Current Bed Occupancy</h3>
                                    <div className="rm-beds-grid">
                                        {Array.from({ length: Math.max(0, totalBedsNum) }).map((_, idx) => {
                                            const bedNo = idx + 1;
                                            const isAllocated = idx < allocatedBeds;
                                            return (
                                                <div
                                                    key={bedNo}
                                                    className={`rm-bed-card ${isAllocated ? "allocated" : "vacant"}`}
                                                >
                                                    <div className="rm-bed-top">
                                                        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                                            <RoomIcon name="bed-single" size={16} />
                                                            Bed {bedNo}
                                                        </span>
                                                        <span className="rm-bed-badge">
                                                            {isAllocated ? "Allocated" : "Vacant"}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {success && (
                                    <div className="rm-alert rm-alert-success" role="status">
                                        {success}
                                    </div>
                                )}
                                {error && (
                                    <div className="rm-alert rm-alert-error" role="alert">
                                        {error}
                                    </div>
                                )}

                                <div className="rm-form-actions">
                                    <button
                                        type="button"
                                        className="rm-btn-secondary"
                                        onClick={() => navigate("/admin/rooms")}
                                        disabled={submitting}
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="rm-btn-primary"
                                        disabled={submitting}
                                    >
                                        <span>{submitting ? "Updating Room..." : "Update Room"}</span>
                                    </button>
                                </div>
                            </div>
                        </form>
                    </>
                )}

                <footer className="rm-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
};

export default EditRoom;
