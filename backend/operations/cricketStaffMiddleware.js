const { number } = require("../config/model");
module.exports = {
  async readCricketStaffGrounds2(store, p, ctx, now) {
    return store.read("cricket_staff_grounds", [
      { $match: { $expr: { $eq: ["$staff_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { csg: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.csg.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },

      { $set: { order0: "$cg.name" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cg.id", null] },
          name: { $ifNull: ["$cg.name", null] },
          location: { $ifNull: ["$cg.location", null] },
          status: { $ifNull: ["$cg.status", null] },
        },
      },
    ]);
  },
  async readStaff20(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          staff_id: { $ifNull: ["$staff.staff_id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          mobile: { $ifNull: ["$staff.mobile", null] },
          role: { $ifNull: ["$staff.role", null] },
          status: { $ifNull: ["$staff.status", null] },
          photo: { $ifNull: ["$staff.photo", null] },
          salary: { $ifNull: ["$staff.salary", null] },
          created_at: { $ifNull: ["$staff.created_at", null] },
        },
      },
    ]);
  },
};
