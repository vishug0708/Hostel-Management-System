const operations = require("../operations/rectorRoomDeAllocationController");
const db = require("../config/database");

// =====================================================
// GET ALL ACTIVE ROOM ALLOCATIONS
// =====================================================

const getRectorRoomAllocations = async (req, res) => {
  try {
    const [allocations] = await db.run(operations.readRoomAllocation8, []);

    return res.status(200).json({
      success: true,
      message: "Room allocations fetched successfully.",
      allocations: allocations.map((allocation) => ({
        id: allocation.id,
        student_id: allocation.student_id,
        student_name: allocation.student_name || "Unknown Student",
        student_email: allocation.student_email || "",
        room_id: allocation.room_id,
        room_number: allocation.room_number,
        block: allocation.block,
        bed_no: Number(allocation.bed_no || 0),
        total_beds: Number(allocation.total_beds || 0),
        hostel: allocation.hostel || "Virtuous Hostel",
        allocation_date: allocation.allocation_date,
        status: allocation.status,
      })),
    });
  } catch (error) {
    console.error("Rector Get Room Allocations Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch room allocations.",
      error: error.message,
    });
  }
};

// =====================================================
// DEALLOCATE STUDENT FROM ROOM
// =====================================================

const deallocateRoom = async (req, res) => {
  let connection;

  try {
    const { allocation_id } = req.body;

    // -------------------------------------------------
    // VALIDATION
    // -------------------------------------------------

    if (!allocation_id) {
      return res.status(400).json({
        success: false,
        message: "Allocation ID is required.",
      });
    }

    connection = await db.getConnection();

    await connection.beginTransaction();

    // -------------------------------------------------
    // GET ACTIVE ALLOCATION
    // -------------------------------------------------

    const [allocationRows] = await connection.run(operations.readRoomAllocation9, [allocation_id]);

    // -------------------------------------------------
    // ALLOCATION NOT FOUND
    // -------------------------------------------------

    if (allocationRows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Active room allocation not found.",
      });
    }

    const allocation = allocationRows[0];

    // -------------------------------------------------
    // DEALLOCATE
    // -------------------------------------------------

    await connection.run(operations.updateRoomAllocation1, [allocation_id]);

    // -------------------------------------------------
    // COUNT REMAINING ACTIVE ALLOCATIONS
    // -------------------------------------------------

    const [countRows] = await connection.run(operations.readRoomAllocation10, [allocation.room_id]);

    const allocatedBeds = Number(countRows[0].allocated_beds || 0);

    const totalBeds = Number(allocation.total_beds || 0);

    // -------------------------------------------------
    // UPDATE ROOM STATUS
    // -------------------------------------------------

    let newRoomStatus = "Available";

    if (totalBeds > 0 && allocatedBeds >= totalBeds) {
      newRoomStatus = "Occupied";
    } else {
      newRoomStatus = "Available";
    }

    await connection.run(operations.updateRooms2, [newRoomStatus, allocation.room_id]);

    // -------------------------------------------------
    // COMMIT
    // -------------------------------------------------

    await connection.commit();

    return res.status(200).json({
      success: true,
      message: `${allocation.student_name || "Student"} has been deallocated from Room ${allocation.room_no}.`,
      deallocation: {
        allocation_id: allocation.id,
        student_id: allocation.student_id,
        student_name: allocation.student_name,
        room_id: allocation.room_id,
        room_no: allocation.room_no,
        block: allocation.block,
        bed_no: Number(allocation.bed_no || 0),
        allocated_beds: allocatedBeds,
        vacant_beds: Math.max(totalBeds - allocatedBeds, 0),
        room_status: newRoomStatus,
      },
    });
  } catch (error) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackError) {
        console.error("Rollback Error:", rollbackError);
      }
    }

    console.error("Rector Deallocate Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to deallocate student.",
      error: error.message,
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
  getRectorRoomAllocations,
  deallocateRoom,
};
