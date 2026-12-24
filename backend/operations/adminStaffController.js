const { number, array } = require("../config/model");
module.exports = {
  async readCricketStaffGrounds1(store, p, ctx, now) {
    return store.read("cricket_staff_grounds", [
      { $match: { $expr: { $in: ["$staff_id", { $literal: array(p[0], true) }] } } },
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
          staff_id: { $ifNull: ["$csg.staff_id", null] },
          id: { $ifNull: ["$cg.id", null] },
          name: { $ifNull: ["$cg.name", null] },
          location: { $ifNull: ["$cg.location", null] },
          status: { $ifNull: ["$cg.status", null] },
        },
      },
    ]);
  },
  async modelInfo2(store, p, ctx, now) {
    return [{ cnt: 1 }];
  },
  async removeCricketStaffGrounds1(store, p, ctx, now) {
    return store.remove("cricket_staff_grounds", { $eq: ["$staff_id", { $literal: number(p[0]) }] });
  },
  async readCricketGrounds5(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $match: { $expr: { $in: ["$id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { cricket_grounds: "$$ROOT" } },

      { $replaceWith: { id: { $ifNull: ["$cricket_grounds.id", null] } } },
    ]);
  },
  async createCricketStaffGrounds1(store, p, ctx, now) {
    return store.add(
      "cricket_staff_grounds",
      p[0].map(([staff_id, ground_id, assigned_by]) => ({
        staff_id: number(staff_id),
        ground_id: number(ground_id),
        assigned_by: number(assigned_by),
      })),
      "insert",
      [],
    );
  },
  async readStaff2(store, p, ctx, now) {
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
  async readStaff3(store, p, ctx, now) {
    return store.read("staff", [
      { $replaceWith: { staff: "$$ROOT" } },
      { $set: { order0: "$staff.id" } },
      { $sort: { order0: -1 } },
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
  async readStaff4(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$staff_id", { $literal: p[0] }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$staff.id", null] } } },
    ]);
  },
  async createStaff1(store, p, ctx, now) {
    return store.add(
      "staff",
      [
        {
          staff_id: p[0],
          name: p[1],
          email: p[2],
          mobile: p[3],
          password: p[4],
          role: p[5],
          status: p[6],
          photo: p[7],
          salary: number(p[8]),
        },
      ],
      "insert",
      [],
    );
  },
  async readStaff5(store, p, ctx, now) {
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$staff_id", { $literal: p[0] }] },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$id", null] }, null] },
                  { $ne: [{ $ifNull: [{ $literal: number(p[1]) }, null] }, null] },
                  { $ne: ["$id", { $literal: number(p[1]) }] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$staff.id", null] } } },
    ]);
  },
  async readStaff6(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { password: { $ifNull: ["$staff.password", null] } } },
    ]);
  },
  async updateStaff1(store, p, ctx, now) {
    return store.change(
      "staff",
      { $eq: ["$id", { $literal: number(p[9]) }] },
      {
        staff_id: { $literal: p[0] },
        name: { $literal: p[1] },
        email: { $literal: p[2] },
        mobile: { $literal: p[3] },
        password: { $literal: p[4] },
        role: { $literal: p[5] },
        status: { $literal: p[6] },
        photo: { $literal: p[7] },
        salary: { $literal: number(p[8]) },
      },
    );
  },
  async updateStaff2(store, p, ctx, now) {
    return store.change("staff", { $eq: ["$id", { $literal: number(p[1]) }] }, { status: { $literal: p[0] } });
  },
};
