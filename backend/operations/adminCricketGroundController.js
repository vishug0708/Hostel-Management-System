const { number } = require("../config/model");
module.exports = {
  async readCricketGrounds1(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $replaceWith: { cricket_grounds: "$$ROOT" } },
      { $set: { order0: "$cricket_grounds.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_grounds.id", null] },
          name: { $ifNull: ["$cricket_grounds.name", null] },
          location: { $ifNull: ["$cricket_grounds.location", null] },
          description: { $ifNull: ["$cricket_grounds.description", null] },
          capacity: { $ifNull: ["$cricket_grounds.capacity", null] },
          price_per_hour: { $ifNull: ["$cricket_grounds.price_per_hour", null] },
          opening_time: { $ifNull: ["$cricket_grounds.opening_time", null] },
          closing_time: { $ifNull: ["$cricket_grounds.closing_time", null] },
          slot_duration: { $ifNull: ["$cricket_grounds.slot_duration", null] },
          status: { $ifNull: ["$cricket_grounds.status", null] },
          created_at: { $ifNull: ["$cricket_grounds.created_at", null] },
        },
      },
    ]);
  },
  async readCricketGrounds2(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_grounds: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_grounds.id", null] },
          name: { $ifNull: ["$cricket_grounds.name", null] },
          location: { $ifNull: ["$cricket_grounds.location", null] },
          description: { $ifNull: ["$cricket_grounds.description", null] },
          capacity: { $ifNull: ["$cricket_grounds.capacity", null] },
          price_per_hour: { $ifNull: ["$cricket_grounds.price_per_hour", null] },
          opening_time: { $ifNull: ["$cricket_grounds.opening_time", null] },
          closing_time: { $ifNull: ["$cricket_grounds.closing_time", null] },
          slot_duration: { $ifNull: ["$cricket_grounds.slot_duration", null] },
          status: { $ifNull: ["$cricket_grounds.status", null] },
          created_at: { $ifNull: ["$cricket_grounds.created_at", null] },
        },
      },
    ]);
  },
  async createCricketGrounds1(store, p, ctx, now) {
    return store.add(
      "cricket_grounds",
      [
        {
          name: p[0],
          location: p[1],
          description: p[2],
          capacity: number(p[3]),
          price_per_hour: number(p[4]),
          opening_time: p[5],
          closing_time: p[6],
          slot_duration: number(p[7]),
          status: p[8],
        },
      ],
      "insert",
      [],
    );
  },
  async updateCricketGrounds1(store, p, ctx, now) {
    return store.change(
      "cricket_grounds",
      { $eq: ["$id", { $literal: number(p[9]) }] },
      {
        name: { $literal: p[0] },
        location: { $literal: p[1] },
        description: { $literal: p[2] },
        capacity: { $literal: number(p[3]) },
        price_per_hour: { $literal: number(p[4]) },
        opening_time: { $literal: p[5] },
        closing_time: { $literal: p[6] },
        slot_duration: { $literal: number(p[7]) },
        status: { $literal: p[8] },
      },
    );
  },
  async removeCricketGrounds1(store, p, ctx, now) {
    return store.remove("cricket_grounds", { $eq: ["$id", { $literal: number(p[0]) }] });
  },
};
