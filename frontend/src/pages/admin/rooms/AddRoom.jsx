import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { fetchRoomsCached, getCachedRooms, invalidateRoomCache } from "./roomCache";
import { RoomIcon } from "./roomUi";
import "./RoomManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const BLOCKS = ["A", "B", "C", "D", "E", "F", "G", "H"];

const AddRoom = () => {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        block: "",
        room_no: "",
        total_beds: "8",
        status: "Available",
        hostel: "Virtuous Hostel"
    });

    const [submitting, setSubmitting] = useState(false);
    const [generating, setGenerating] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        setError("");
        setSuccess("");
    };

    const generateRoomNumber = async () => {
        if (!formData.block) {
            setError("Please select a block first.");
            return;
        }

        try {
            setGenerating(true);
            setError("");
            const token = localStorage.getItem("adminToken");
            const cached = getCachedRooms();
            const rooms = cached.data && !cached.isStale
                ? cached.data
                : await fetchRoomsCached({ apiUrl: API_URL, token });

            const blockRooms = rooms.filter(
                (r) => String(r.block || "").toUpperCase() === formData.block
            );

            let highestNumber = 0;
            blockRooms.forEach((r) => {
                const match = String(r.room_no || "").match(new RegExp(`^${formData.block}(\\d+)$`, "i"));
                if (match) {
                    const num = parseInt(match[1], 10);
                    if (num > highestNumber) highestNumber = num;
                }
            });

            const nextNumber = highestNumber === 0 ? 101 : highestNumber + 1;
            setFormData((prev) => ({
                ...prev,
                room_no: `${formData.block}${nextNumber}`
            }));
        } catch (err) {
            console.error("Generate Room Error:", err);
            setError(err.message || "Unable to generate room number.");
        } finally {
            setGenerating(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        setError("");
        setSuccess("");

        if (!formData.block) {
            setError("Please select a block.");
            return;
        }
        if (!formData.room_no.trim()) {
            setError("Please enter room number.");
            return;
        }
        const totalBeds = Number(formData.total_beds);
        if (!Number.isInteger(totalBeds) || totalBeds <= 0) {
            setError("Total beds must be a positive integer.");
            return;
        }
        if (!formData.hostel.trim()) {
            setError("Please enter hostel name.");
            return;
        }

        try {
            setSubmitting(true);
            const token = localStorage.getItem("adminToken");
            const response = await fetch(`${API_URL}/api/admin/rooms`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    block: formData.block,
                    room_no: formData.room_no.trim().toUpperCase(),
                    total_beds: totalBeds,
                    status: formData.status,
                    hostel: formData.hostel.trim()
                })
            });

            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Failed to add room.");
            }

            invalidateRoomCache();
            setSuccess("Room added successfully.");
            navigate("/admin/rooms");
        } catch (err) {
            console.error("Add Room Error:", err);
            setError(err.message || "Unable to add room.");
        } finally {
            setSubmitting(false);
        }
    };

    const previewRoomNo = formData.room_no.trim().toUpperCase() || (formData.block ? `${formData.block}101` : "—");
    const previewStatusClass =
        formData.status === "Reserved"
            ? "rm-status-reserved"
            : formData.status === "Not In Use"
            ? "rm-status-inactive"
            : "rm-status-available";

    return (
        <div className="rm-page">
            <AdminSidebar showMobileBar />

            <main className="rm-main">
                <header className="rm-topbar">
                    <div>
                        <span className="rm-eyebrow">ROOM MANAGEMENT</span>
                        <h1>Add New Room</h1>
                        <p>Create a new hostel room and configure its bed capacity.</p>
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

                <form className="rm-card" onSubmit={handleSubmit}>
                    <div className="rm-banner">
                        <div className="rm-banner-left">
                            <div className="rm-banner-icon">
                                <RoomIcon name="bed-double" size={26} />
                            </div>
                            <div>
                                <h2>New Hostel Room</h2>
                                <p>Configure block, room number, capacity, and availability status</p>
                            </div>
                        </div>
                    </div>

                    <div className="rm-card-body">
                        <div className="rm-form-grid">
                            <div className="rm-field">
                                <label htmlFor="ar-block">Block *</label>
                                <select
                                    id="ar-block"
                                    name="block"
                                    className="rm-select"
                                    value={formData.block}
                                    onChange={handleChange}
                                    required
                                >
                                    <option value="">Select Block</option>
                                    {BLOCKS.map((b) => (
                                        <option key={b} value={b}>
                                            Block {b}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="rm-field">
                                <label htmlFor="ar-room-no">Room Number *</label>
                                <div className="rm-input-group">
                                    <input
                                        id="ar-room-no"
                                        type="text"
                                        name="room_no"
                                        className="rm-input"
                                        value={formData.room_no}
                                        onChange={handleChange}
                                        placeholder="e.g. A101"
                                        required
                                    />
                                    <button
                                        type="button"
                                        className="rm-btn-secondary"
                                        onClick={generateRoomNumber}
                                        disabled={generating}
                                    >
                                        <RoomIcon name="sparkles" size={15} />
                                        <span>{generating ? "Generating..." : "Generate"}</span>
                                    </button>
                                </div>
                            </div>

                            <div className="rm-field">
                                <label htmlFor="ar-beds">Total Beds *</label>
                                <input
                                    id="ar-beds"
                                    type="number"
                                    name="total_beds"
                                    min="1"
                                    max="30"
                                    className="rm-input"
                                    value={formData.total_beds}
                                    onChange={handleChange}
                                    required
                                />
                            </div>

                            <div className="rm-field">
                                <label htmlFor="ar-status">Room Status *</label>
                                <select
                                    id="ar-status"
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
                                <label htmlFor="ar-hostel">Hostel Name *</label>
                                <input
                                    id="ar-hostel"
                                    type="text"
                                    name="hostel"
                                    className="rm-input"
                                    value={formData.hostel}
                                    onChange={handleChange}
                                    placeholder="Enter hostel name"
                                    required
                                />
                            </div>
                        </div>

                        <div>
                            <h3 className="rm-section-title">Live Room Preview</h3>
                            <div className="rm-preview-box">
                                <div className="rm-preview-info">
                                    <strong>
                                        Room {previewRoomNo} {formData.block ? `(Block ${formData.block})` : ""}
                                    </strong>
                                    <span>
                                        {formData.hostel.trim() || "Virtuous Hostel"} · {Number(formData.total_beds || 0)} Beds
                                    </span>
                                </div>
                                <span className={`rm-status-pill ${previewStatusClass}`}>
                                    {formData.status}
                                </span>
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
                                <RoomIcon name="plus" size={16} />
                                <span>{submitting ? "Adding Room..." : "Add Room"}</span>
                            </button>
                        </div>
                    </div>
                </form>

                <footer className="rm-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
};

export default AddRoom;
