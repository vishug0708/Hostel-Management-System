import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "./AddGround.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function ArrowLeftIcon() {
    return (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m12 19-7-7 7-7" />
            <path d="M19 12H5" />
        </svg>
    );
}

function AddGround() {
    const navigate = useNavigate();

    const [formData, setFormData] = useState({
        name: "",
        location: "",
        description: "",
        capacity: "",
        price_per_hour: "",
        opening_time: "",
        closing_time: "",
        slot_duration: "60",
        status: "Active"
    });

    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
        setError("");
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (!formData.name.trim()) {
            setError("Ground name is required.");
            return;
        }
        if (formData.price_per_hour === "" || Number(formData.price_per_hour) < 0) {
            setError("Please enter a valid price per hour.");
            return;
        }
        if (formData.capacity !== "" && Number(formData.capacity) <= 0) {
            setError("Capacity must be greater than 0.");
            return;
        }
        if (formData.opening_time && formData.closing_time && formData.opening_time >= formData.closing_time) {
            setError("Closing time must be after opening time.");
            return;
        }

        try {
            setLoading(true);
            setError("");

            const response = await fetch(`${API_URL}/api/admin/cricket-grounds`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    name: formData.name.trim(),
                    location: formData.location.trim(),
                    description: formData.description.trim(),
                    capacity: formData.capacity === "" ? null : Number(formData.capacity),
                    price_per_hour: Number(formData.price_per_hour),
                    opening_time: formData.opening_time || null,
                    closing_time: formData.closing_time || null,
                    slot_duration: Number(formData.slot_duration),
                    status: formData.status
                })
            });

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.message || "Unable to add cricket ground.");
            }

            alert("Cricket ground added successfully.");
            navigate("/admin/cricket-box");
        } catch (err) {
            console.error("Add Ground Error:", err);
            setError(err.message || "Cannot connect to backend server.");
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    return (
        <div className="add-ground-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="add-ground-main">
                <header className="add-ground-header">
                    <div>
                        <span className="add-ground-eyebrow">CRICKET BOX MANAGEMENT</span>
                        <h1>Add Cricket Ground</h1>
                        <p>Add a new cricket box for student bookings.</p>
                    </div>

                    <button
                        type="button"
                        className="add-ground-back"
                        onClick={() => navigate("/admin/cricket-box")}
                    >
                        <ArrowLeftIcon />
                        <span>Back to Grounds</span>
                    </button>
                </header>

                <form className="add-ground-card" onSubmit={handleSubmit}>
                    <div className="add-ground-banner">
                        <h2>New Cricket Ground</h2>
                        <p>Configure ground details, pricing, booking timings and availability.</p>
                    </div>

                    <div className="add-ground-body">
                        <div>
                            <h3 className="add-ground-section-title">Basic Information</h3>
                            <div className="add-ground-grid">
                                <div className="add-ground-field">
                                    <label htmlFor="ag-name">Ground / Box Name *</label>
                                    <input
                                        id="ag-name"
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        placeholder="e.g. Turf Box A"
                                        required
                                    />
                                </div>
                                <div className="add-ground-field">
                                    <label htmlFor="ag-location">Location</label>
                                    <input
                                        id="ag-location"
                                        type="text"
                                        name="location"
                                        value={formData.location}
                                        onChange={handleChange}
                                        placeholder="e.g. North Hostel Complex"
                                    />
                                </div>
                                <div className="add-ground-field full">
                                    <label htmlFor="ag-desc">Description</label>
                                    <textarea
                                        id="ag-desc"
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        placeholder="Describe turf surface, lighting, or facilities..."
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="add-ground-section-title">Capacity and Pricing</h3>
                            <div className="add-ground-grid">
                                <div className="add-ground-field">
                                    <label htmlFor="ag-capacity">Capacity (Players)</label>
                                    <input
                                        id="ag-capacity"
                                        type="number"
                                        name="capacity"
                                        min="1"
                                        value={formData.capacity}
                                        onChange={handleChange}
                                        placeholder="e.g. 12"
                                    />
                                </div>
                                <div className="add-ground-field">
                                    <label htmlFor="ag-price">Price Per Hour (₹) *</label>
                                    <input
                                        id="ag-price"
                                        type="number"
                                        name="price_per_hour"
                                        min="0"
                                        step="0.01"
                                        value={formData.price_per_hour}
                                        onChange={handleChange}
                                        placeholder="e.g. 500"
                                        required
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="add-ground-section-title">Booking Timings</h3>
                            <div className="add-ground-grid">
                                <div className="add-ground-field">
                                    <label htmlFor="ag-open">Opening Time</label>
                                    <input
                                        id="ag-open"
                                        type="time"
                                        name="opening_time"
                                        value={formData.opening_time}
                                        onChange={handleChange}
                                    />
                                </div>
                                <div className="add-ground-field">
                                    <label htmlFor="ag-close">Closing Time</label>
                                    <input
                                        id="ag-close"
                                        type="time"
                                        name="closing_time"
                                        value={formData.closing_time}
                                        onChange={handleChange}
                                    />
                                </div>
                                <div className="add-ground-field">
                                    <label htmlFor="ag-duration">Slot Duration</label>
                                    <select
                                        id="ag-duration"
                                        name="slot_duration"
                                        value={formData.slot_duration}
                                        onChange={handleChange}
                                    >
                                        <option value="30">30 Minutes</option>
                                        <option value="60">60 Minutes</option>
                                        <option value="90">90 Minutes</option>
                                        <option value="120">120 Minutes</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div>
                            <h3 className="add-ground-section-title">Ground Status</h3>
                            <div className="add-ground-status-grid">
                                {["Active", "Inactive"].map((statusOption) => (
                                    <label
                                        key={statusOption}
                                        className={`add-ground-radio-card ${
                                            formData.status === statusOption ? "selected" : ""
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="status"
                                            value={statusOption}
                                            checked={formData.status === statusOption}
                                            onChange={handleChange}
                                        />
                                        <div>
                                            <strong>{statusOption}</strong>
                                            <span>
                                                {statusOption === "Active"
                                                    ? "Available for student slot bookings"
                                                    : "Temporarily closed for bookings"}
                                            </span>
                                        </div>
                                    </label>
                                ))}
                            </div>
                        </div>

                        {error && (
                            <div className="add-ground-error" role="alert">
                                {error}
                            </div>
                        )}

                        <div className="add-ground-actions">
                            <button
                                type="button"
                                className="add-ground-cancel"
                                onClick={() => navigate("/admin/cricket-box")}
                                disabled={loading}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="add-ground-submit"
                                disabled={loading}
                            >
                                {loading ? "Adding Ground..." : "Add Ground"}
                            </button>
                        </div>
                    </div>
                </form>

                <footer className="add-ground-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default AddGround;
