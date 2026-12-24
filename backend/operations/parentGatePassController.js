const { number } = require("../config/model");
module.exports = {
  async readGatePass2(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { gp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.gp.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          student_id: { $ifNull: ["$gp.student_id", null] },
          purpose: { $ifNull: ["$gp.purpose", null] },
          destination: { $ifNull: ["$gp.destination", null] },
          out_date: { $ifNull: ["$gp.out_date", null] },
          return_date: { $ifNull: ["$gp.return_date", null] },
          out_time: { $ifNull: ["$gp.out_time", null] },
          return_time: { $ifNull: ["$gp.return_time", null] },
          rector: { $ifNull: ["$gp.rector", null] },
          created_at: { $ifNull: ["$gp.created_at", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
          student_name: { $ifNull: ["$s.name", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          photo: { $ifNull: ["$s.photo", null] },
        },
      },
    ]);
  },
  async readGatePass3(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          parent_otp: { $ifNull: ["$gate_pass.parent_otp", null] },
          otp_expiry: { $ifNull: ["$gate_pass.otp_expiry", null] },
          otp_attempts: { $ifNull: ["$gate_pass.otp_attempts", null] },
        },
      },
    ]);
  },
  async updateGatePass1(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { otp_attempts: { $add: [{ $ifNull: ["$otp_attempts", 0] }, 1] } },
    );
  },
  async updateGatePass2(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        parent_decision: "Approved",
        otp_verified: "Yes",
        otp_verified_at: now,
        parent_otp: null,
        otp_expiry: null,
        otp_attempts: 0,
      },
    );
  },
  async updateGatePass3(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { parent_decision: "Rejected", parent_otp: null, otp_expiry: null, otp_attempts: 0 },
    );
  },
};
