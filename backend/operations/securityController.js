const { number } = require("../config/model");
module.exports = {
  async readSecurity1(store, p, ctx, now) {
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
          hostel: { $ifNull: ["$security.hostel", null] },
        },
      },
    ]);
  },
  async readSecurity2(store, p, ctx, now) {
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
  async readGatePass9(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $replaceWith: { gate_pass: "$$ROOT" } },
      {
        $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, gate_pass: { $first: "$gate_pass" } } }] },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readGatePass10(store, p, ctx, now) {
    return store.read("gate_pass", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$rector", "Approved"] }, { $eq: ["$security_exit", "No"] }],
          },
        },
      },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      {
        $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, gate_pass: { $first: "$gate_pass" } } }] },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readGatePass11(store, p, ctx, now) {
    return store.read("gate_pass", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$security_exit", "Yes"] }, { $eq: ["$security_entry", "No"] }],
          },
        },
      },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      {
        $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, gate_pass: { $first: "$gate_pass" } } }] },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readGatePass12(store, p, ctx, now) {
    return store.read("gate_pass", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$security_exit", "Yes"] }, { $eq: ["$security_entry", "Yes"] }],
          },
        },
      },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      {
        $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, gate_pass: { $first: "$gate_pass" } } }] },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readVisitorMembers3(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "visitor_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.visitor_request_id", "$id"] } } }],
          as: "vr",
        },
      },
      { $unwind: { path: "$vr", preserveNullAndEmptyArrays: false } },
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$vm.actual_entry_time", null] }, null] }] },
                  { $eq: [{ $ifNull: ["$vm.actual_exit_time", null] }, null] },
                ],
              },
              { $eq: ["$vr.rector_status", "Approved"] },
            ],
          },
        },
      },
      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, vm: { $first: "$vm" }, vr: { $first: "$vr" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readVisitorMembers4(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "visitor_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.visitor_request_id", "$id"] } } }],
          as: "vr",
        },
      },
      { $unwind: { path: "$vr", preserveNullAndEmptyArrays: false } },
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$vr.rector_status", "Approved"] },
                  { $eq: [{ $ifNull: ["$vm.actual_entry_time", null] }, null] },
                ],
              },
              {
                $or: [
                  { $eq: [{ $ifNull: ["$vr.qr_valid_until", null] }, null] },
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$vr.qr_valid_until", null] }, null] },
                      { $ne: [{ $ifNull: [now, null] }, null] },
                      { $gte: ["$vr.qr_valid_until", now] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, vm: { $first: "$vm" }, vr: { $first: "$vr" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readHostelCancellationCheckout5(store, p, ctx, now) {
    return store.read("hostel_cancellation_checkout", [
      { $replaceWith: { chk: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.chk.cancellation_id"] } } }],
          as: "hc",
        },
      },
      { $unwind: { path: "$hc", preserveNullAndEmptyArrays: false } },
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$chk.qr_status", "Active"] },
                  { $eq: ["$hc.security_checkout_status", "Awaiting Checkout"] },
                ],
              },
              { $eq: ["$hc.admin_approval_status", "Approved"] },
            ],
          },
        },
      },
      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, chk: { $first: "$chk" }, hc: { $first: "$hc" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readGatePass13(store, p, ctx, now) {
    return store.read("gate_pass", [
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
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $and: [{ $eq: ["$student_id", "$$parent.s.id"] }, { $eq: ["$status", "Allocated"] }] },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
          ],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.ra.room_id", "$id"] } } }],
          as: "rm",
        },
      },
      { $unwind: { path: "$rm", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$gp.created_at" } },
      { $sort: { order0: -1 } },
      { $limit: 50 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          student_id: { $ifNull: ["$gp.student_id", null] },
          destination: { $ifNull: ["$gp.destination", null] },
          purpose: { $ifNull: ["$gp.purpose", null] },
          out_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$gp.out_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          return_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$gp.return_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          out_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%H:%M:%S",
                  date: { $convert: { input: "$gp.out_time", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          return_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%H:%M:%S",
                  date: { $convert: { input: "$gp.return_time", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          exit_datetime: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gp.exit_datetime", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$gp.exit_datetime", to: "date", onError: null, onNull: null },
                          },
                          onNull: null,
                        },
                      },
                    },
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gp.security_exit_time", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: {
                                $dateToString: {
                                  format: "%Y-%m-%d %H:%M:%S",
                                  date: {
                                    $dateAdd: {
                                      startDate: {
                                        $convert: {
                                          input: "$gp.security_exit_time",
                                          to: "date",
                                          onError: null,
                                          onNull: null,
                                        },
                                      },
                                      unit: "minute",
                                      amount: -330,
                                    },
                                  },
                                  onNull: null,
                                },
                              },
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          entry_datetime: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gp.security_entry_time", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$gp.security_entry_time",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gp.entry_datetime", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: {
                                $dateToString: {
                                  format: "%Y-%m-%d %H:%M:%S",
                                  date: {
                                    $dateAdd: {
                                      startDate: {
                                        $convert: {
                                          input: "$gp.entry_datetime",
                                          to: "date",
                                          onError: null,
                                          onNull: null,
                                        },
                                      },
                                      unit: "minute",
                                      amount: -330,
                                    },
                                  },
                                  onNull: null,
                                },
                              },
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          created_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$gp.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rector: { $ifNull: ["$gp.rector", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
        },
      },
    ]);
  },
};
