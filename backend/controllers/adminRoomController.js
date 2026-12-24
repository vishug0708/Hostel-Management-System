const db = require("../config/records");

// =====================================================
// GET ALL ROOMS
// =====================================================

const getRooms = async (req, res) => {
  try {
    const rooms = await db.rooms();

    const formattedRooms = rooms.map((room) => {
      const totalBeds = Number(room.total_beds || 0);
      const allocatedBeds = Number(room.allocated_beds || 0);

      const vacantBeds = Math.max(totalBeds - allocatedBeds, 0);

      let roomStatus = room.status || "Available";

      if (room.status !== "Maintenance") {
        if (allocatedBeds >= totalBeds && totalBeds > 0) {
          roomStatus = "Occupied";
        } else {
          roomStatus = "Available";
        }
      }

      return {
        ...room,
        total_beds: totalBeds,
        allocated_beds: allocatedBeds,
        vacant_beds: vacantBeds,
        status: roomStatus,
      };
    });

    return res.status(200).json({
      success: true,
      rooms: formattedRooms,
    });
  } catch (error) {
    console.error("Get Rooms Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch rooms",
      error: error.message,
    });
  }
};

// =====================================================
// GET SINGLE ROOM
// =====================================================

const getRoomById = async (req, res) => {
  try {
    const { id } = req.params;

    const rooms = await db.find(
      "rooms",
      { _id: Number(id) },
      "id block room_no total_beds status hostel created_at",
    );

    if (rooms.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    const room = rooms[0];

    // ==========================================
    // GET ACTIVE ALLOCATIONS + STUDENT DETAILS
    // ==========================================

    const allocations = await db.occupants(id);

    // ==========================================
    // BED COUNTS
    // ==========================================

    const totalBeds = Number(room.total_beds || 0);

    const allocatedBeds = allocations.length;

    const vacantBeds = Math.max(totalBeds - allocatedBeds, 0);

    // ==========================================
    // ROOM STATUS
    // ==========================================

    let roomStatus = room.status || "Available";

    if (room.status !== "Maintenance") {
      if (totalBeds > 0 && allocatedBeds >= totalBeds) {
        roomStatus = "Occupied";
      } else {
        roomStatus = "Available";
      }
    }

    // ==========================================
    // FINAL RESPONSE
    // ==========================================

    return res.status(200).json({
      success: true,
      room: {
        id: room.id,
        block: room.block,
        room_no: room.room_no,
        total_beds: totalBeds,
        status: roomStatus,
        hostel: room.hostel,
        allocated_beds: allocatedBeds,
        vacant_beds: vacantBeds,
      },

      allocations: allocations.map((allocation) => ({
        id: allocation.id,

        student_id: allocation.student_id,

        student_name: allocation.student_name || "Unknown Student",

        student_email: allocation.student_email || "",

        room_id: allocation.room_id,

        bed_no: Number(allocation.bed_no || 0),

        allocation_date: allocation.allocation_date,

        status: allocation.status,
      })),
    });
  } catch (error) {
    console.error("Get Room By ID Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch room",
      error: error.message,
    });
  }
};

// =====================================================
// ADD ROOM
// =====================================================

const addRoom = async (req, res) => {
  try {
    const { block, room_no, total_beds, status, hostel } = req.body;

    // =================================================
    // VALIDATION
    // =================================================

    if (!block || !room_no || !total_beds || !hostel) {
      return res.status(400).json({
        success: false,
        message: "Block, room number, total beds and hostel are required",
      });
    }

    const cleanBlock = String(block).trim().toUpperCase();

    const cleanRoomNo = String(room_no).trim().toUpperCase();

    const beds = Number(total_beds);

    const cleanHostel = String(hostel).trim();

    // =================================================
    // VALID BLOCK
    // =================================================

    const validBlocks = ["A", "B", "C", "D", "E", "F", "G", "H"];

    if (!validBlocks.includes(cleanBlock)) {
      return res.status(400).json({
        success: false,
        message: "Invalid block. Allowed blocks are A to H.",
      });
    }

    // =================================================
    // VALID BEDS
    // =================================================

    if (!Number.isInteger(beds) || beds <= 0) {
      return res.status(400).json({
        success: false,
        message: "Total beds must be a positive number",
      });
    }

    // =================================================
    // ROOM NUMBER VALIDATION
    // =================================================

    const roomPattern = new RegExp(`^${cleanBlock}\\d+$`);

    if (!roomPattern.test(cleanRoomNo)) {
      return res.status(400).json({
        success: false,
        message: `Room number must start with block ${cleanBlock}. Example: ${cleanBlock}101`,
      });
    }

    // =================================================
    // CHECK DUPLICATE ROOM
    // =================================================

    const existingRooms = await db.find("rooms", { room_no: cleanRoomNo }, "id");

    if (existingRooms.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Room number already exists",
      });
    }

    // =================================================
    // STATUS
    // =================================================

    const allowedStatuses = ["Available", "Occupied", "Maintenance"];

    const cleanStatus = allowedStatuses.includes(status) ? status : "Available";

    // =================================================
    // INSERT ROOM
    // =================================================

    const result = await db.write("rooms", {
      insert: {
        block: cleanBlock,
        room_no: cleanRoomNo,
        total_beds: beds,
        status: cleanStatus,
        hostel: cleanHostel,
      },
    });

    // =================================================
    // SUCCESS
    // =================================================

    return res.status(201).json({
      success: true,
      message: "Room added successfully",
      room: {
        id: result.insertId,
        block: cleanBlock,
        room_no: cleanRoomNo,
        total_beds: beds,
        status: cleanStatus,
        hostel: cleanHostel,
      },
    });
  } catch (error) {
    console.error("Add Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to add room",
      error: error.message,
    });
  }
};

// =====================================================
// UPDATE ROOM
// =====================================================

const updateRoom = async (req, res) => {
  try {
    const { id } = req.params;

    const { block, room_no, total_beds, status, hostel } = req.body;

    if (!block || !room_no || !total_beds || !hostel) {
      return res.status(400).json({
        success: false,
        message: "Block, room number, total beds and hostel are required",
      });
    }

    const cleanBlock = String(block).trim().toUpperCase();

    const cleanRoomNo = String(room_no).trim().toUpperCase();

    const beds = Number(total_beds);

    const cleanHostel = String(hostel).trim();

    const validBlocks = ["A", "B", "C", "D", "E", "F", "G", "H"];

    if (!validBlocks.includes(cleanBlock)) {
      return res.status(400).json({
        success: false,
        message: "Invalid block",
      });
    }

    if (!Number.isInteger(beds) || beds <= 0) {
      return res.status(400).json({
        success: false,
        message: "Total beds must be a positive number",
      });
    }

    const roomPattern = new RegExp(`^${cleanBlock}\\d+$`);

    if (!roomPattern.test(cleanRoomNo)) {
      return res.status(400).json({
        success: false,
        message: `Room number must start with block ${cleanBlock}`,
      });
    }

    // =================================================
    // CHECK ROOM EXISTS
    // =================================================

    const roomRows = await db.find("rooms", { _id: Number(id) }, "id");

    if (roomRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    // =================================================
    // CHECK DUPLICATE ROOM NUMBER
    // =================================================

    const duplicateRows = await db.find("rooms", { _id: { $ne: Number(id) }, room_no: cleanRoomNo }, "id");

    if (duplicateRows.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Room number already exists",
      });
    }

    const allowedStatuses = ["Available", "Occupied", "Maintenance"];

    const cleanStatus = allowedStatuses.includes(status) ? status : "Available";

    // =================================================
    // UPDATE
    // =================================================

    await db.write("rooms", {
      id,
      update: {
        block: cleanBlock,
        room_no: cleanRoomNo,
        total_beds: beds,
        status: cleanStatus,
        hostel: cleanHostel,
      },
    });

    return res.status(200).json({
      success: true,
      message: "Room updated successfully",
    });
  } catch (error) {
    console.error("Update Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update room",
      error: error.message,
    });
  }
};

// =====================================================
// DELETE ROOM
// =====================================================

const deleteRoom = async (req, res) => {
  try {
    const { id } = req.params;

    // =================================================
    // CHECK ALLOCATION
    // =================================================

    const allocations = await db.find("room_allocation", { room_id: Number(id) }, "id");

    if (allocations.length > 0) {
      return res.status(400).json({
        success: false,
        message: "This room cannot be deleted because allocation records exist",
      });
    }

    const result = await db.write("rooms", { id, remove: true });
    if (result.blocked) return res.status(400).json({ success: false, message: "Room has allocations" });

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Room not found",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Room deleted successfully",
    });
  } catch (error) {
    console.error("Delete Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete room",
      error: error.message,
    });
  }
};

// =====================================================
// GET ROOM STATISTICS
// =====================================================

const getRoomStats = async (req, res) => {
  try {
    const stats = await db.stats();

    return res.status(200).json({
      success: true,
      stats: stats[0],
    });
  } catch (error) {
    console.error("Room Stats Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch room statistics",
      error: error.message,
    });
  }
};

// =====================================================
// GET BLOCKS
// =====================================================

const getBlocks = async (req, res) => {
  try {
    const blocks = ["A", "B", "C", "D", "E", "F", "G", "H"];

    return res.status(200).json({
      success: true,
      blocks,
    });
  } catch (error) {
    console.error("Get Blocks Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch blocks",
    });
  }
};

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  getRooms,
  getRoomById,
  addRoom,
  updateRoom,
  deleteRoom,
  getRoomStats,
  getBlocks,
};
