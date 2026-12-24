const { number } = require("../config/model");
module.exports = {
  async readRectors1(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          rector_id: { $ifNull: ["$rectors.rector_id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          phone: { $ifNull: ["$rectors.phone", null] },
          password: { $ifNull: ["$rectors.password", null] },
          status: { $ifNull: ["$rectors.status", null] },
          photo: { $ifNull: ["$rectors.photo", null] },
          salary: { $ifNull: ["$rectors.salary", null] },
        },
      },
    ]);
  },
  async readRectors2(store, p, ctx, now) {
    return store.read("rectors", [
      { $replaceWith: { rectors: "$$ROOT" } },
      { $set: { order0: "$rectors.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          rector_id: { $ifNull: ["$rectors.rector_id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          phone: { $ifNull: ["$rectors.phone", null] },
          status: { $ifNull: ["$rectors.status", null] },
          photo: { $ifNull: ["$rectors.photo", null] },
          salary: { $ifNull: ["$rectors.salary", null] },
        },
      },
    ]);
  },
  async readRectors3(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$rector_id", { $literal: p[0] }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$rectors.id", null] } } },
    ]);
  },
  async createRectors1(store, p, ctx, now) {
    return store.add(
      "rectors",
      [
        {
          rector_id: p[0],
          name: p[1],
          email: p[2],
          phone: p[3],
          password: p[4],
          status: p[5],
          photo: p[6],
          salary: number(p[7]),
        },
      ],
      "insert",
      [],
    );
  },
  async readRectors4(store, p, ctx, now) {
    return store.read("rectors", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$rector_id", { $literal: p[0] }] },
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
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$rectors.id", null] } } },
    ]);
  },
  async updateRectors1(store, p, ctx, now) {
    return store.change(
      "rectors",
      { $eq: ["$id", { $literal: number(p[8]) }] },
      {
        rector_id: { $literal: p[0] },
        name: { $literal: p[1] },
        email: { $literal: p[2] },
        phone: { $literal: p[3] },
        password: { $literal: p[4] },
        status: { $literal: p[5] },
        photo: { $literal: p[6] },
        salary: { $literal: number(p[7]) },
      },
    );
  },
  async updateRectors2(store, p, ctx, now) {
    return store.change(
      "rectors",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { status: { $literal: p[0] } },
    );
  },
};
