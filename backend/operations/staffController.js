const { number } = require("../config/model");
module.exports = {
  async readStaff13(store, p, ctx, now) {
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
  async readStaff14(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          mobile: { $ifNull: ["$staff.mobile", null] },
          photo: { $ifNull: ["$staff.photo", null] },
          role: { $ifNull: ["$staff.role", null] },
          salary: { $ifNull: ["$staff.salary", null] },
          status: { $ifNull: ["$staff.status", null] },
        },
      },
    ]);
  },
  async updateStaff3(store, p, ctx, now) {
    return store.change(
      "staff",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        name: { $literal: p[0] },
        email: { $literal: p[1] },
        mobile: { $literal: p[2] },
        photo: { $literal: p[3] },
      },
    );
  },
  async readStaff15(store, p, ctx, now) {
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
  async readStaff16(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { password: { $ifNull: ["$staff.password", null] } } },
    ]);
  },
  async updateStaff4(store, p, ctx, now) {
    return store.change(
      "staff",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { password: { $literal: p[0] } },
    );
  },
};
