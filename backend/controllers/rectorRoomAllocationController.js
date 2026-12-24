const operations = require("../operations/rectorRoomAllocationController");
const db = require("../config/database");

// =====================================================
// GET STUDENTS WHO ARE NOT ALLOCATED
// =====================================================

const getAvailableStudents = async (req, res) => {
  try {
    const [students] = await db.run(operations.readStudents8, []);

    return res.status(200).json({
      success: true,
      students,
    });
  } catch (error) {
    console.error("Get Available Students Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch available students.",
      error: error.message,
    });
  }
};

// =====================================================
// GET ROOMS WITH BED AVAILABILITY
// =====================================================

const getAvailableRooms = async (req, res) => {
  try {
    const [rooms] = await db.run(operations.readRooms4, []);

    const formattedRooms = rooms.map((room) => {
      const totalBeds = Number(room.total_beds);

      const allocatedBeds = Number(room.allocated_beds);

      const availableBeds = Math.max(totalBeds - allocatedBeds, 0);

      let roomStatus = "Available";

      if (room.status === "Maintenance") {
        roomStatus = "Maintenance";
      } else if (availableBeds <= 0) {
        roomStatus = "Occupied";
      }

      return {
        ...room,
        total_beds: totalBeds,
        allocated_beds: allocatedBeds,
        available_beds: availableBeds,
        status: roomStatus,
      };
    });

    return res.status(200).json({
      success: true,
      rooms: formattedRooms,
    });
  } catch (error) {
    console.error("Get Available Rooms Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch rooms.",
      error: error.message,
    });
  }
};

// =====================================================
// ALLOCATE ROOM TO STUDENT
// =====================================================

const allocateRoom = async (req, res) => {
  let connection;

  try {
    const { student_id, room_id } = req.body;

    // -------------------------------------------------
    // VALIDATION
    // -------------------------------------------------

    if (!student_id || !room_id) {
      return res.status(400).json({
        success: false,
        message: "Student and room are required.",
      });
    }

    connection = await db.getConnection();

    await connection.beginTransaction();

    // -------------------------------------------------
    // CHECK STUDENT
    // -------------------------------------------------

    const [studentRows] = await connection.run(operations.readStudents9, [student_id]);

    if (studentRows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const student = studentRows[0];

    // -------------------------------------------------
    // CHECK IF STUDENT ALREADY ALLOCATED
    // -------------------------------------------------

    const [existingAllocation] = await connection.run(operations.readRoomAllocation3, [student_id]);

    if (existingAllocation.length > 0) {
      await connection.rollback();

      const existing = existingAllocation[0];

      return res.status(409).json({
        success: false,
        message: `${student.name} is already allocated to Room ${existing.room_no} (Block ${existing.block}).`,
      });
    }

    // -------------------------------------------------
    // LOCK ROOM ROW
    // -------------------------------------------------

    const [roomRows] = await connection.run(operations.readRooms5, [room_id]);

    if (roomRows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Room not found.",
      });
    }

    const room = roomRows[0];

    // -------------------------------------------------
    // CHECK ROOM STATUS
    // -------------------------------------------------

    if (room.status === "Maintenance") {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: `Room ${room.room_no} is under maintenance.`,
      });
    }

    // -------------------------------------------------
    // COUNT CURRENT ALLOCATIONS
    // -------------------------------------------------

    const [countRows] = await connection.run(operations.readRoomAllocation4, [room_id]);

    const allocatedBeds = Number(countRows[0].allocated_beds);

    const totalBeds = Number(room.total_beds);

    const availableBeds = totalBeds - allocatedBeds;

    // -------------------------------------------------
    // FIND NEXT AVAILABLE BED
    // -------------------------------------------------

    const [bedRows] = await connection.run(operations.readRoomAllocation5, [room_id]);

    const occupiedBeds = bedRows.map((row) => Number(row.bed_no));

    let nextBedNo = 1;

    for (let i = 1; i <= totalBeds; i++) {
      if (!occupiedBeds.includes(i)) {
        nextBedNo = i;
        break;
      }
    }

    // -------------------------------------------------
    // ROOM FULL
    // -------------------------------------------------

    if (availableBeds <= 0) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: `Room ${room.room_no} is already full.`,
      });
    }

    // -------------------------------------------------
    // CREATE ALLOCATION
    // -------------------------------------------------

    await connection.run(operations.createRoomAllocation1, [student_id, room_id, nextBedNo]);

    // -------------------------------------------------
    // UPDATE ROOM STATUS
    // -------------------------------------------------

    const newAllocatedBeds = allocatedBeds + 1;

    const newRoomStatus = newAllocatedBeds >= totalBeds ? "Occupied" : "Available";

    await connection.run(operations.updateRooms1, [newRoomStatus, room_id]);

    await connection.commit();

    // -------------------------------------------------
    // SUCCESS
    // -------------------------------------------------

    return res.status(201).json({
      success: true,
      message: `Room ${room.room_no} allocated successfully to ${student.name}.`,
      allocation: {
        student_id: student.id,
        student_name: student.name,
        room_id: room.id,
        room_no: room.room_no,
        block: room.block,
        total_beds: totalBeds,
        allocated_beds: newAllocatedBeds,
        available_beds: totalBeds - newAllocatedBeds,
        status: newRoomStatus,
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

    console.error("Allocate Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to allocate room.",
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
  getAvailableStudents,
  getAvailableRooms,
  allocateRoom,
};
