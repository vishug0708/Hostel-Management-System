const { number } = require("../config/model");
module.exports = {
  async readRooms6(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { r: "$$ROOT" } },
      { $set: { order0: "$r.block", order1: "$r.room_no" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$r.id", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readRoomAllocation6(store, p, ctx, now) {
    return store.read("room_allocation", [
      { $match: { $expr: { $eq: ["$status", "Allocated"] } } },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$ra.room_id", order1: "$ra.bed_no" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
  async readRooms7(store, p, ctx, now) {
    return store.read("rooms", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { r: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$r.id", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readRoomAllocation7(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$room_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$ra.bed_no" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
};
