const { number } = require("../config/model");
module.exports = {
  async readStudents36(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          email: { $ifNull: ["$students.email", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
          hostel: { $ifNull: ["$students.hostel", null] },
          photo: { $ifNull: ["$students.photo", null] },
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
          portal_restricted: { $ifNull: ["$students.portal_restricted", null] },
          session_version: { $ifNull: ["$students.session_version", null] },
        },
      },
    ]);
  },
  async readStudents37(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          email: { $ifNull: ["$students.email", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
          hostel: { $ifNull: ["$students.hostel", null] },
          photo: { $ifNull: ["$students.photo", null] },
        },
      },
    ]);
  },
  async readRectors18(store, p, ctx, now) {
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
          status: { $ifNull: ["$rectors.status", null] },
          photo: { $ifNull: ["$rectors.photo", null] },
        },
      },
    ]);
  },
  async readSecurity3(store, p, ctx, now) {
    return store.read("security", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { security: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$security.id", null] },
          name: { $ifNull: ["$security.name", null] },
          email: { $ifNull: ["$security.email", null] },
          mobile: { $ifNull: ["$security.mobile", null] },
          hostel_name: { $ifNull: ["$security.hostel_name", null] },
          shift: { $ifNull: ["$security.shift", null] },
          status: { $ifNull: ["$security.status", null] },
          photo: { $ifNull: ["$security.photo", null] },
        },
      },
    ]);
  },
};
