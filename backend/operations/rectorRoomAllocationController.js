const { number } = require("../config/model");
module.exports = {
  async readStudents8(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $and: [{ $eq: ["$student_id", "$$parent.s.id"] }, { $eq: ["$status", "Allocated"] }] },
              },
            },
          ],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: { $eq: [{ $ifNull: ["$ra.id", null] }, null] } } },
      { $set: { order0: "$s.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          student_id: { $ifNull: ["$s.id", null] },
          email: { $ifNull: ["$s.email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
        },
      },
    ]);
  },
  async readRooms4(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { r: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$room_id", "$$parent.r.id"] } } }],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: ["$r.id", "$r.room_no", "$r.block", "$r.total_beds", "$r.status", "$r.hostel"],
          total0: {
            $sum: {
              $cond: [
                {
                  $ne: [
                    {
                      $ifNull: [
                        {
                          $switch: {
                            branches: [{ case: { $eq: ["$ra.status", "Allocated"] }, then: "$ra.id" }],
                            default: null,
                          },
                        },
                        null,
                      ],
                    },
                    null,
                  ],
                },
                1,
                0,
              ],
            },
          },
          total1: {
            $sum: {
              $cond: [
                {
                  $ne: [
                    {
                      $ifNull: [
                        {
                          $switch: {
                            branches: [{ case: { $eq: ["$ra.status", "Allocated"] }, then: "$ra.id" }],
                            default: null,
                          },
                        },
                        null,
                      ],
                    },
                    null,
                  ],
                },
                1,
                0,
              ],
            },
          },
          r: { $first: "$r" },
          ra: { $first: "$ra" },
        },
      },
      { $set: { order0: "$r.block", order1: "$r.room_no" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$r.id", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          status: { $ifNull: ["$r.status", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          allocated_beds: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          available_beds: {
            $ifNull: [{ $subtract: [{ $toInt: "$r.total_beds" }, { $ifNull: ["$total1", 0] }] }, null],
          },
        },
      },
    ]);
  },
  async readStudents9(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          student_id: { $ifNull: ["$students.id", null] },
        },
      },
    ]);
  },
  async readRoomAllocation3(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.room_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readRooms5(store, p, ctx, now) {
    return store.read("rooms", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rooms: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$rooms.id", null] },
          room_no: { $ifNull: ["$rooms.room_no", null] },
          block: { $ifNull: ["$rooms.block", null] },
          total_beds: { $ifNull: ["$rooms.total_beds", null] },
          status: { $ifNull: ["$rooms.status", null] },
          hostel: { $ifNull: ["$rooms.hostel", null] },
        },
      },
    ]);
  },
  async readRoomAllocation4(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$room_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { room_allocation: "$$ROOT" } },

      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, room_allocation: { $first: "$room_allocation" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { allocated_beds: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readRoomAllocation5(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$room_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { room_allocation: "$$ROOT" } },

      { $set: { order0: "$room_allocation.bed_no" } },
      { $sort: { order0: 1 } },
      { $replaceWith: { bed_no: { $ifNull: ["$room_allocation.bed_no", null] } } },
    ]);
  },
  async createRoomAllocation1(store, p, ctx, now) {
    return store.add(
      "room_allocation",
      [
        {
          student_id: number(p[0]),
          room_id: number(p[1]),
          bed_no: number(p[2]),
          allocation_date: now.slice(0, 10),
          status: "Allocated",
        },
      ],
      "insert",
      [],
    );
  },
  async updateRooms1(store, p, ctx, now) {
    return store.change("rooms", { $eq: ["$id", { $literal: number(p[1]) }] }, { status: { $literal: p[0] } });
  },
};
