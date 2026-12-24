const { number } = require("../config/model");
module.exports = {
  async readRoomAllocation8(store, p, ctx, now) {
    return store.read("room_allocation", [
      { $match: { $expr: { $eq: ["$status", "Allocated"] } } },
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
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$r.block", order1: "$r.room_no", order2: "$ra.bed_no" } },
      { $sort: { order0: 1, order1: 1, order2: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          room_number: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
  async readRoomAllocation9(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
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
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          status: { $ifNull: ["$ra.status", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async updateRoomAllocation1(store, p, ctx, now) {
    return store.change(
      "room_allocation",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }] },
      { status: "Deallocated" },
    );
  },
  async readRoomAllocation10(store, p, ctx, now) {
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
  async updateRooms2(store, p, ctx, now) {
    return store.change("rooms", { $eq: ["$id", { $literal: number(p[1]) }] }, { status: { $literal: p[0] } });
  },
};
