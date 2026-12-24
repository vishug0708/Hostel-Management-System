import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchRoomsCached,
    getCachedRooms,
    invalidateRoomCache
} from "./roomCache";
import { RoomIcon } from "./roomUi";
import "./ManageRooms.css";

const API_URL = API_ORIGIN;

const ManageRooms = () => {
    const navigate = useNavigate();
    const initialCache = useMemo(() => getCachedRooms(), []);
    const [rooms, setRooms] = useState(() => initialCache.data || []);
    const [loading, setLoading] = useState(() => !initialCache.data);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [selectedBlock, setSelectedBlock] = useState("All");
    const [deletingId, setDeletingId] = useState(null);

    const fetchRooms = useCallback(async ({ background = false } = {}) => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }
        try {
            if (!background) setError("");
            const list = await fetchRoomsCached({
                apiUrl: API_URL,
                token,
                forceRefresh: background
            });
            setRooms(list);
            setError("");
        } catch (err) {
            if (err.status === 401 || err.status === 403) {
                navigate("/admin/login", { replace: true });
                return;
            }
            console.error("Fetch Rooms Error:", err);
            if (!background || rooms.length === 0) {
                setError(err.message || "Unable to load rooms.");
            }
        } finally {
            setLoading(false);
        }
    }, [navigate, rooms.length]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (initialCache.data) {
                if (initialCache.isStale) {
                    fetchRooms({ background: true });
                }
            } else {
                fetchRooms({ background: false });
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [fetchRooms, initialCache.data, initialCache.isStale]);

    const blocks = useMemo(() => {
        const uniqueBlocks = [
            ...new Set(
                rooms
                    .map(
                        (room) =>
                            room.block
                    )
                    .filter(Boolean)
            )
        ];

        return uniqueBlocks.sort();
    }, [rooms]);

    const filteredRooms = useMemo(() => {
        return rooms.filter((room) => {

            const matchesBlock =
                selectedBlock === "All" ||
                String(room.block)
                    .toUpperCase() ===
                    String(selectedBlock)
                        .toUpperCase();

            const searchText =
                search
                    .trim()
                    .toLowerCase();

            const matchesSearch =
                !searchText ||
                String(
                    room.room_no || ""
                )
                    .toLowerCase()
                    .includes(searchText) ||
                String(
                    room.block || ""
                )
                    .toLowerCase()
                    .includes(searchText) ||
                String(
                    room.room_type || ""
                )
                    .toLowerCase()
                    .includes(searchText) ||
                String(
                    room.hostel || ""
                )
                    .toLowerCase()
                    .includes(searchText);

            return (
                matchesBlock &&
                matchesSearch
            );
        });
    }, [
        rooms,
        selectedBlock,
        search
    ]);

    const overallStats = useMemo(() => {

        const totalRooms =
            filteredRooms.length;

        const totalBeds =
            filteredRooms.reduce(
                (sum, room) =>
                    sum +
                    Number(
                        room.total_beds || 0
                    ),
                0
            );

        const allocatedBeds =
            filteredRooms.reduce(
                (sum, room) =>
                    sum +
                    Number(
                        room.allocated_beds ||
                        0
                    ),
                0
            );

        const vacantBeds =
            Math.max(
                totalBeds -
                allocatedBeds,
                0
            );

        const occupiedRooms =
            filteredRooms.filter(
                (room) =>
                    Number(
                        room.allocated_beds ||
                        0
                    ) >=
                    Number(
                        room.total_beds ||
                        0
                    ) &&
                    Number(
                        room.total_beds ||
                        0
                    ) > 0
            ).length;

        return {
            totalRooms,
            totalBeds,
            allocatedBeds,
            vacantBeds,
            occupiedRooms
        };
    }, [filteredRooms]);

    const getRoomStatus = (room) => {

        const allocated =
            Number(
                room.allocated_beds || 0
            );

        const total =
            Number(
                room.total_beds || 0
            );

        if (
            room.status === "Reserved"
        ) {
            return "Reserved";
        }

        if (
            room.status === "Not In Use"
        ) {
            return "Not In Use";
        }

        if (
            total > 0 &&
            allocated >= total
        ) {
            return "Occupied";
        }

        return "Available";
    };

    const handleDelete = async (room) => {

        const confirmed =
            window.confirm(
                `Are you sure you want to delete Room ${room.room_no}?`
            );

        if (!confirmed) {
            return;
        }

        try {
            setDeletingId(room.id);
            setError("");

            const token =
                localStorage.getItem(
                    "adminToken"
                );

            const response = await fetch(
                `${API_URL}/api/admin/rooms/${room.id}`,
                {
                    method: "DELETE",
                    headers: {
                        Authorization:
                            `Bearer ${token}`
                    }
                }
            );

            const data =
                await response.json();

            if (
                !response.ok ||
                !data.success
            ) {
                throw new Error(
                    data.message ||
                    "Failed to delete room."
                );
            }

            invalidateRoomCache(room.id);
            setRooms((prev) =>
                prev.filter(
                    (item) =>
                        item.id !==
                        room.id
                )
            );

        } catch (err) {
            console.error(
                "Delete Room Error:",
                err
            );

            setError(
                err.message ||
                "Unable to delete room."
            );
        } finally {
            setDeletingId(null);
        }
    };

    const renderBeds = (room) => {

        const totalBeds =
            Number(
                room.total_beds || 0
            );

        const allocatedBeds =
            Number(
                room.allocated_beds || 0
            );

        return (
            <div className="manage-room-beds">

                {Array.from({
                    length: totalBeds
                }).map(
                    (_, index) => {

                        const isAllocated =
                            index <
                            allocatedBeds;

                        return (
                            <div
                                key={
                                    index
                                }
                                className={`manage-room-bed ${
                                    isAllocated
                                        ? "allocated"
                                        : "vacant"
                                }`}
                                title={
                                    isAllocated
                                        ? `Bed ${index + 1} - Allocated`
                                        : `Bed ${index + 1} - Vacant`
                                }
                            >
                                <span>
                                    {index + 1}
                                </span>
                            </div>
                        );
                    }
                )}

            </div>
        );
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    return (
        <div className="admin-dashboard manage-rooms-dashboard">
            <AdminSidebar
                showMobileBar
                onLogout={handleLogout}
            />

            <div className="manage-rooms-main">
                <main className="manage-rooms-page">

            {/* HEADER */}

            <div className="manage-rooms-header">

                <div>

                    <span className="manage-rooms-label">
                        HOSTEL MANAGEMENT
                    </span>

                    <h1>
                        Manage Rooms
                    </h1>

                    <p>
                        Manage hostel rooms, blocks, and bed allocation.
                    </p>

                </div>

                <button
                    type="button"
                    className="manage-rooms-add-btn"
                    onClick={() => navigate("/admin/rooms/add")}
                >
                    <RoomIcon name="plus" size={17} />
                    <span>Add Room</span>
                </button>

            </div>

            {/* ERROR */}

            {error && (
                <div className="manage-rooms-alert" role="alert">
                    <p>{error}</p>
                    <button
                        type="button"
                        onClick={() => setError("")}
                        aria-label="Dismiss error"
                    >
                        ×
                    </button>
                </div>
            )}

            {/* STATISTICS */}

            <div className="manage-rooms-stats">

                <div className="manage-room-stat-card">
                    <div className="manage-room-stat-icon">
                        <RoomIcon name="building" size={21} />
                    </div>
                    <div>
                        <span>TOTAL ROOMS</span>
                        <strong>{overallStats.totalRooms}</strong>
                    </div>
                </div>

                <div className="manage-room-stat-card">
                    <div className="manage-room-stat-icon">
                        <RoomIcon name="bed-double" size={21} />
                    </div>
                    <div>
                        <span>TOTAL BEDS</span>
                        <strong>{overallStats.totalBeds}</strong>
                    </div>
                </div>

                <div className="manage-room-stat-card">
                    <div className="manage-room-stat-icon allocated">
                        <RoomIcon name="user-check" size={21} />
                    </div>
                    <div>
                        <span>ALLOCATED</span>
                        <strong>{overallStats.allocatedBeds}</strong>
                    </div>
                </div>

                <div className="manage-room-stat-card">
                    <div className="manage-room-stat-icon vacant">
                        <RoomIcon name="check-circle" size={21} />
                    </div>
                    <div>
                        <span>VACANT</span>
                        <strong>{overallStats.vacantBeds}</strong>
                    </div>
                </div>

                <div className="manage-room-stat-card">
                    <div className="manage-room-stat-icon occupied">
                        <RoomIcon name="lock" size={21} />
                    </div>
                    <div>
                        <span>FULL ROOMS</span>
                        <strong>{overallStats.occupiedRooms}</strong>
                    </div>
                </div>

            </div>

            {/* FILTERS */}

            <div className="manage-rooms-filter-card">

                <div className="manage-rooms-search">

                    <span>
                        🔍
                    </span>

                    <input
                        type="text"
                        placeholder="Search room, block, type or hostel..."
                        value={search}
                        onChange={(e) =>
                            setSearch(
                                e.target.value
                            )
                        }
                    />

                </div>

                <div className="manage-rooms-block-filter">

                    <span>
                        BLOCK
                    </span>

                    <button
                        className={
                            selectedBlock ===
                            "All"
                                ? "active"
                                : ""
                        }
                        onClick={() =>
                            setSelectedBlock(
                                "All"
                            )
                        }
                    >
                        All
                    </button>

                    {blocks.map(
                        (block) => (
                            <button
                                key={
                                    block
                                }
                                className={
                                    selectedBlock ===
                                    block
                                        ? "active"
                                        : ""
                                }
                                onClick={() =>
                                    setSelectedBlock(
                                        block
                                    )
                                }
                            >
                                {block}
                            </button>
                        )
                    )}

                </div>

                <button
                    type="button"
                    className="manage-rooms-filter-add-btn"
                    onClick={() => navigate("/admin/rooms/add")}
                >
                    + Add Room
                </button>

            </div>

            {/* ROOM LIST */}

            <div className="manage-rooms-content">

                <div className="manage-rooms-content-header">

                    <div>

                        <span>
                            ROOM DIRECTORY
                        </span>

                        <h2>
                            {selectedBlock ===
                            "All"
                                ? "All Blocks"
                                : `Block ${selectedBlock}`}
                        </h2>

                    </div>

                    <strong>
                        {
                            filteredRooms.length
                        } Rooms
                    </strong>

                </div>

                {loading ? (

                    <div className="manage-rooms-state">

                        <div>
                            ⏳
                        </div>

                        <h3>
                            Loading Rooms...
                        </h3>

                        <p>
                            Please wait while
                            room information
                            is being loaded.
                        </p>

                    </div>

                ) : filteredRooms.length ===
                  0 ? (

                    <div className="manage-rooms-state">

                        <div>
                            🛏️
                        </div>

                        <h3>
                            No Rooms Found
                        </h3>

                        <p>
                            No rooms match your
                            current search or
                            block filter.
                        </p>

                        <button
                            onClick={() => {
                                setSearch("");
                                setSelectedBlock(
                                    "All"
                                );
                            }}
                        >
                            Clear Filters
                        </button>

                    </div>

                ) : (

                    <div className="manage-rooms-grid">

                        {filteredRooms.map(
                            (room) => {

                                const status =
                                    getRoomStatus(
                                        room
                                    );

                                const totalBeds =
                                    Number(
                                        room.total_beds ||
                                        0
                                    );

                                const allocatedBeds =
                                    Number(
                                        room.allocated_beds ||
                                        0
                                    );

                                const vacantBeds =
                                    Math.max(
                                        totalBeds -
                                        allocatedBeds,
                                        0
                                    );

                                return (
                                    <div
                                        className="manage-room-card"
                                        key={
                                            room.id
                                        }
                                    >

                                        {/* CARD HEADER */}

                                        <div className="manage-room-card-header">

                                            <div>

                                                <span className="manage-room-block">
                                                    BLOCK{" "}
                                                    {
                                                        room.block
                                                    }
                                                </span>

                                                <h3>
                                                    Room{" "}
                                                    {
                                                        room.room_no
                                                    }
                                                </h3>

                                                <p>
                                                    {
                                                        room.room_type ||
                                                        "Room"
                                                    }
                                                </p>

                                            </div>

                                            <span
                                                className={`manage-room-status ${status
                                                    .toLowerCase()
                                                    .replace(
                                                        /\s+/g,
                                                        "-"
                                                    )}`}
                                            >
                                                {status}
                                            </span>

                                        </div>

                                        {/* BED STATUS */}

                                        <div className="manage-room-bed-section">

                                            <div className="manage-room-bed-section-header">

                                                <span>
                                                    BED STATUS
                                                </span>

                                                <strong>
                                                    {
                                                        allocatedBeds
                                                    }
                                                    /
                                                    {
                                                        totalBeds
                                                    }
                                                </strong>

                                            </div>

                                            {renderBeds(
                                                room
                                            )}

                                            <div className="manage-room-bed-summary">

                                                <span>
                                                    🔴{" "}
                                                    {
                                                        allocatedBeds
                                                    }{" "}
                                                    Allocated
                                                </span>

                                                <span>
                                                    🟢{" "}
                                                    {
                                                        vacantBeds
                                                    }{" "}
                                                    Vacant
                                                </span>

                                            </div>

                                        </div>

                                        {/* ROOM INFO */}

                                        <div className="manage-room-info">

                                            <div>

                                                <span>
                                                    HOSTEL
                                                </span>

                                                <strong>
                                                    {
                                                        room.hostel ||
                                                        "—"
                                                    }
                                                </strong>

                                            </div>

                                            <div>

                                                <span>
                                                    FEES
                                                </span>

                                                <strong>
                                                    ₹{" "}
                                                    {Number(
                                                        room.fees ||
                                                        0
                                                    ).toLocaleString(
                                                        "en-IN"
                                                    )}
                                                </strong>

                                            </div>

                                        </div>

                                        {/* ACTIONS */}

                                        <div className="manage-room-actions">

                                            <button
                                                className="manage-room-view-btn"
                                                onClick={() =>
                                                    navigate(
                                                        `/admin/rooms/view/${room.id}`
                                                    )
                                                }
                                            >
                                                👁 View
                                            </button>

                                            <button
                                                className="manage-room-edit-btn"
                                                onClick={() =>
                                                    navigate(
                                                        `/admin/rooms/edit/${room.id}`
                                                    )
                                                }
                                            >
                                                ✏ Edit
                                            </button>

                                            <button
                                                className="manage-room-delete-btn"
                                                onClick={() =>
                                                    handleDelete(
                                                        room
                                                    )
                                                }
                                                disabled={
                                                    deletingId ===
                                                    room.id
                                                }
                                            >
                                                {deletingId ===
                                                room.id
                                                    ? "..."
                                                    : "🗑 Delete"}
                                            </button>

                                        </div>

                                    </div>
                                );
                            }
                        )}

                    </div>

                )}

            </div>

                </main>
            </div>
        </div>
    );
};

export default ManageRooms;