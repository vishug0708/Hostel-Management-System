const { number } = require("../config/model");
module.exports = {
  async readSalaryNotifications3(store, p, ctx, now) {
    return store.read("salary_notifications", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$person_id", { $literal: number(p[0]) }] }, { $eq: ["$person_type", "staff"] }],
          },
        },
      },
      { $replaceWith: { salary_notifications: "$$ROOT" } },

      { $set: { order0: "$salary_notifications.created_at", order1: "$salary_notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_notifications.id", null] },
          salary_id: { $ifNull: ["$salary_notifications.salary_id", null] },
          notification_type: { $ifNull: ["$salary_notifications.notification_type", null] },
          title: { $ifNull: ["$salary_notifications.title", null] },
          message: { $ifNull: ["$salary_notifications.message", null] },
          is_read: { $ifNull: ["$salary_notifications.is_read", null] },
          created_at: { $ifNull: ["$salary_notifications.created_at", null] },
        },
      },
    ]);
  },
  async updateSalaryNotifications2(store, p, ctx, now) {
    return store.change(
      "salary_notifications",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$person_id", { $literal: number(p[1]) }] },
            ],
          },
          { $eq: ["$person_type", "staff"] },
        ],
      },
      { is_read: 1 },
    );
  },
  async readRectors15(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async readSalaryNotifications4(store, p, ctx, now) {
    return store.read("salary_notifications", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$person_id", { $literal: number(p[0]) }] }, { $eq: ["$person_type", "rector"] }],
          },
        },
      },
      { $replaceWith: { salary_notifications: "$$ROOT" } },

      { $set: { order0: "$salary_notifications.created_at", order1: "$salary_notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_notifications.id", null] },
          salary_id: { $ifNull: ["$salary_notifications.salary_id", null] },
          notification_type: { $ifNull: ["$salary_notifications.notification_type", null] },
          title: { $ifNull: ["$salary_notifications.title", null] },
          message: { $ifNull: ["$salary_notifications.message", null] },
          is_read: { $ifNull: ["$salary_notifications.is_read", null] },
          created_at: { $ifNull: ["$salary_notifications.created_at", null] },
        },
      },
    ]);
  },
  async readRectors16(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async updateSalaryNotifications3(store, p, ctx, now) {
    return store.change(
      "salary_notifications",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$person_id", { $literal: number(p[1]) }] },
            ],
          },
          { $eq: ["$person_type", "rector"] },
        ],
      },
      { is_read: 1 },
    );
  },
};
