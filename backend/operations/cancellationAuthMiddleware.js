const { number } = require("../config/model");
module.exports = {
  async readAdmins4(store, p, ctx, now) {
    return store.read("admins", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { admins: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$admins.id", null] },
          name: { $ifNull: ["$admins.name", null] },
          email: { $ifNull: ["$admins.email", null] },
          phone: { $ifNull: ["$admins.phone", null] },
          photo: { $ifNull: ["$admins.photo", null] },
        },
      },
    ]);
  },
};
