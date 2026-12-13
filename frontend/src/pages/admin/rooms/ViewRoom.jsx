import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchRoomByIdCached,
    formatReadableDate,
    getCachedRoomById
} from "./roomCache";
import { RoomIcon, RoomStudentAvatar } from "./roomUi";
import "./RoomManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const ViewRoom = () => {
    const navigate = useNavigate();
    const { id } = useParams();

    const initial = useMemo(() => getCachedRoomById(id), [id]);
    const [room, setRoom] = useState(() => initial.data?.room || null);
    const [allocations, setAllocations] = useState(() => initial.data?.allocations || []);
    const [loading, setLoading] = useState(() => !initial.data?.room);
    const [error, setError] = useState("");

    const loadRoomDetails = useCallback(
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
                setRoom(payload.room);
                setAllocations(payload.allocations || []);
                setError("");
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                console.error("View Room Error:", err);
                if (!background || !room) {
                    setError(err.message || "Unable to load room details.");
                }
            } finally {
                setLoading(false);
            }
        },
        [id, navigate, room]
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            if (initial.data?.room) {
                loadRoomDetails({ background: true });
            } else {
                loadRoomDetails({ background: false });
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [initial.data?.room, loadRoomDetails]);

    const getRoomStatus = () => {
        if (!room) return "Available";
        if (room.status === "Reserved") return "Reserved";
        if (room.status === "Not In Use") return "Not In Use";
        const total = Number(room.total_beds || 0);
        const alloc = Number(room.allocated_beds || 0);
        if (total > 0 && alloc >= total) return "Occupied";
        return "Available";
    };

    const roomStatus = getRoomStatus();
    const statusClass =
        roomStatus === "Occupied"
            ? "rm-status-occupied"
            : roomStatus === "Reserved"
            ? "rm-status-reserved"
            : roomStatus === "Not In Use"
            ? "rm-status-inactive"
            : "rm-status-available";

    const totalBeds = Number(room?.total_beds || 0);
    const allocatedBeds = Number(room?.allocated_beds || 0);
    const vacantBeds = Math.max(0, totalBeds - allocatedBeds);

    const getStudentForBed = (bedNo) =>
        allocations.find(
            (a) => Number(a.bed_no) === bedNo && a.status === "Allocated"
        );

    const activeAllocations = allocations.filter((a) => a.status === "Allocated");

    return (
        <div className="rm-page">
            <AdminSidebar showMobileBar />

            <main className="rm-main">
                <header className="rm-topbar">
                    <div>
                        <span className="rm-eyebrow">ROOM MANAGEMENT</span>
                        <h1>Room Details</h1>
                        <p>Live bed occupancy, room specifications, and current student allocations.</p>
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
                        {room && (
                            <button
                                type="button"
                                className="rm-btn-primary"
                                onClick={() => navigate(`/admin/rooms/edit/${room.id}`)}
                            >
                                <RoomIcon name="edit" size={16} />
                                <span>Edit Room</span>
                            </button>
                        )}
                    </div>
                </header>

                {error && !room ? (
                    <section className="rm-card">
                        <div className="rm-card-body">
                            <div className="rm-alert rm-alert-error" role="alert">
                                {error}
                            </div>
                        </div>
                    </section>
                ) : loading && !room ? (
                    <section className="rm-card">
                        <div className="rm-card-body">
                            <div className="rm-kv-grid">
                                {[1, 2, 3, 4, 5, 6].map((n) => (
                                    <div key={n} className="rm-kv-item">
                                        <div className="rm-skeleton-line" style={{ width: "40%", marginBottom: 8 }} />
                                        <div className="rm-skeleton-line" style={{ width: "75%" }} />
                                    </div>
                                ))}
                            </div>
                        </div>
                    </section>
                ) : (
                    <>
                        {/* ROOM OVERVIEW BANNER */}
                        <section className="rm-card">
                            <div className="rm-banner">
                                <div className="rm-banner-left">
                                    <div className="rm-banner-icon">
                                        <RoomIcon name="building" size={26} />
                                    </div>
                                    <div>
                                        <h2>Room {room.room_no}</h2>
                                        <p>
                                            Block {room.block || "—"} · {room.hostel || "Virtuous Hostel"}
                                        </p>
                                    </div>
                                </div>
                                <span className={`rm-status-pill ${statusClass}`}>
                                    {roomStatus}
                                </span>
                            </div>
                        </section>

                        {/* STATISTICS */}
                        <section className="rm-stats-grid" aria-label="Bed statistics">
                            <div className="rm-stat-card">
                                <div className="rm-stat-icon">
                                    <RoomIcon name="bed-double" size={22} />
                                </div>
                                <div className="rm-stat-body">
                                    <strong>{totalBeds}</strong>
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

                        {/* ROOM INFORMATION */}
                        <section className="rm-card">
                            <div className="rm-card-body">
                                <div>
                                    <h3 className="rm-section-title">Room Information</h3>
                                    <div className="rm-kv-grid">
                                        <div className="rm-kv-item">
                                            <span>Room Number</span>
                                            <strong>{room.room_no || "—"}</strong>
                                        </div>
                                        <div className="rm-kv-item">
                                            <span>Block</span>
                                            <strong>Block {room.block || "—"}</strong>
                                        </div>
                                        <div className="rm-kv-item">
                                            <span>Hostel Name</span>
                                            <strong>{room.hostel || "Virtuous Hostel"}</strong>
                                        </div>
                                        <div className="rm-kv-item">
                                            <span>Room Type</span>
                                            <strong>{room.room_type || "Standard"}</strong>
                                        </div>
                                        <div className="rm-kv-item">
                                            <span>Room Fees</span>
                                            <strong>
                                                {room.fees !== null && room.fees !== undefined
                                                    ? `₹${Number(room.fees).toLocaleString("en-IN")}`
                                                    : "—"}
                                            </strong>
                                        </div>
                                        <div className="rm-kv-item">
                                            <span>Occupancy Status</span>
                                            <strong>{roomStatus}</strong>
                                        </div>
                                    </div>
                                </div>

                                {/* BED STATUS */}
                                <div>
                                    <h3 className="rm-section-title">Bed Status</h3>
                                    <div className="rm-beds-grid">
                                        {Array.from({ length: totalBeds }).map((_, idx) => {
                                            const bedNo = idx + 1;
                                            const occupant = getStudentForBed(bedNo);
                                            const isAllocated = Boolean(occupant) || idx < allocatedBeds;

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
                                                    <div className="rm-bed-student">
                                                        {occupant ? (
                                                            <>
                                                                <strong>{occupant.student_name || occupant.name}</strong>
                                                                <span>
                                                                    STU-{String(occupant.student_id).padStart(4, "0")}
                                                                </span>
                                                            </>
                                                        ) : isAllocated ? (
                                                            <span>Occupied</span>
                                                        ) : (
                                                            <span>Available for allocation</span>
                                                        )}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* CURRENT ALLOCATIONS */}
                                <div>
                                    <h3 className="rm-section-title">Current Allocations</h3>
                                    {activeAllocations.length === 0 ? (
                                        <div className="rm-empty">
                                            No students are currently allocated to this room.
                                        </div>
                                    ) : (
                                        <div className="rm-table-wrap">
                                            <table className="rm-table">
                                                <thead>
                                                    <tr>
                                                        <th>Bed No</th>
                                                        <th>Student</th>
                                                        <th>Student ID</th>
                                                        <th>Allocation Date</th>
                                                        <th>Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {activeAllocations.map((alloc) => (
                                                        <tr key={alloc.id || `${alloc.student_id}-${alloc.bed_no}`}>
                                                            <td><strong>Bed {alloc.bed_no}</strong></td>
                                                            <td>
                                                                <div className="rm-student-cell">
                                                                    <RoomStudentAvatar
                                                                        photo={alloc.student_photo || alloc.photo}
                                                                        name={alloc.student_name || alloc.name}
                                                                        size={34}
                                                                    />
                                                                    <strong>{alloc.student_name || alloc.name}</strong>
                                                                </div>
                                                            </td>
                                                            <td>
                                                                STU-{String(alloc.student_id).padStart(4, "0")}
                                                            </td>
                                                            <td>
                                                                {formatReadableDate(alloc.allocation_date || alloc.created_at)}
                                                            </td>
                                                            <td>
                                                                <span className="rm-status-pill rm-status-available">
                                                                    {alloc.status}
                                                                </span>
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </section>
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

export default ViewRoom;
