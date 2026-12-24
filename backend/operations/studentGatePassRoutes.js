const { number } = require("../config/model");
module.exports = {
  async readStudents38(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
          portal_restricted: { $ifNull: ["$students.portal_restricted", null] },
        },
      },
    ]);
  },
};
