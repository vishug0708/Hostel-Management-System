const { number } = require("../config/model");
module.exports = {
  async readStudents34(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
          portal_restricted: { $ifNull: ["$students.portal_restricted", null] },
          session_version: { $ifNull: ["$students.session_version", null] },
        },
      },
    ]);
  },
  async readStudents35(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
};
