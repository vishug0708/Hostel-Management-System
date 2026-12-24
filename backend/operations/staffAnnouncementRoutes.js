const { number } = require("../config/model");
module.exports = {
  async readStaff21(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$staff.id", null] }, status: { $ifNull: ["$staff.status", null] } } },
    ]);
  },
};
