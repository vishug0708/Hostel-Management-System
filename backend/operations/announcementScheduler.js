const { number } = require("../config/model");
module.exports = {
  async updateAnnouncements7(store, p, ctx, now) {
    return store.change(
      "announcements",
      {
        $and: [
          {
            $and: [
              {
                $and: [{ $eq: ["$status", "Published"] }, { $eq: [{ $ifNull: ["$deleted_at", null] }, null] }],
              },
              { $not: [{ $eq: [{ $ifNull: ["$expires_at", null] }, null] }] },
            ],
          },
          {
            $and: [
              { $ne: [{ $ifNull: ["$expires_at", null] }, null] },
              { $ne: [{ $ifNull: [now, null] }, null] },
              { $lte: ["$expires_at", now] },
            ],
          },
        ],
      },
      { status: "Expired" },
    );
  },
  async updateAnnouncements8(store, p, ctx, now) {
    return store.claimAnnouncements(p[0]);
  },
  async readAnnouncements12(store, p, ctx, now) {
    return store.read("announcements", [
      { $match: { $expr: { $eq: ["$scheduler_claim_token", { $literal: p[0] }] } } },
      { $replaceWith: { announcements: "$$ROOT" } },

      { $set: { order0: "$announcements.publish_at", order1: "$announcements.id" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$announcements.id", null] },
          send_email: { $ifNull: ["$announcements.send_email", null] },
        },
      },
    ]);
  },
  async updateAnnouncements9(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { scheduler_claim_token: null },
    );
  },
};
