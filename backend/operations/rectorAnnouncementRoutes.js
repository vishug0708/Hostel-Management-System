const { number } = require("../config/model");
module.exports = {
  async readRectors19(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
};
