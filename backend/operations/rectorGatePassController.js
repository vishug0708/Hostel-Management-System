const { number } = require("../config/model");
module.exports = {
  async readGatePass4(store, p, ctx, now) {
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
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.gp.approved_by_rector_id", "$id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$gp.created_at", order1: "$gp.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          student_id: { $ifNull: ["$gp.student_id", null] },
          purpose: { $ifNull: ["$gp.purpose", null] },
          destination: { $ifNull: ["$gp.destination", null] },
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
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
          rector_name: { $ifNull: ["$r.name", null] },
          rector_mobile: { $ifNull: ["$r.phone", null] },
        },
      },
    ]);
  },
  async readGatePass5(store, p, ctx, now) {
    return store.read("gate_pass", [
      {
        $match: {
          $expr: { $and: [{ $eq: ["$rector", "Pending"] }, { $eq: ["$parent_decision", "Approved"] }] },
        },
      },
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
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.gp.approved_by_rector_id", "$id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$gp.created_at", order1: "$gp.id" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          student_id: { $ifNull: ["$gp.student_id", null] },
          purpose: { $ifNull: ["$gp.purpose", null] },
          destination: { $ifNull: ["$gp.destination", null] },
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
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          rector_name: { $ifNull: ["$r.name", null] },
          rector_mobile: { $ifNull: ["$r.phone", null] },
        },
      },
    ]);
  },
  async readGatePass6(store, p, ctx, now) {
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
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.gp.approved_by_rector_id", "$id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          student_id: { $ifNull: ["$gp.student_id", null] },
          purpose: { $ifNull: ["$gp.purpose", null] },
          destination: { $ifNull: ["$gp.destination", null] },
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
          otp_verified_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$gp.otp_verified_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rector: { $ifNull: ["$gp.rector", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
          rector_name: { $ifNull: ["$r.name", null] },
          rector_mobile: { $ifNull: ["$r.phone", null] },
        },
      },
    ]);
  },
  async readRectors11(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          phone: { $ifNull: ["$rectors.phone", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async readGatePass7(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gate_pass.id", null] },
          rector: { $ifNull: ["$gate_pass.rector", null] },
          otp_verified: { $ifNull: ["$gate_pass.otp_verified", null] },
          parent_decision: { $ifNull: ["$gate_pass.parent_decision", null] },
          qr_code: { $ifNull: ["$gate_pass.qr_code", null] },
        },
      },
    ]);
  },
  async updateGatePass4(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { rector: "Approved", qr_code: { $literal: p[0] }, approved_by_rector_id: { $literal: number(p[1]) } },
    );
  },
  async readGatePass8(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gate_pass.id", null] },
          rector: { $ifNull: ["$gate_pass.rector", null] },
        },
      },
    ]);
  },
  async updateGatePass5(store, p, ctx, now) {
    return store.change("gate_pass", { $eq: ["$id", { $literal: number(p[0]) }] }, { rector: "Rejected" });
  },
};
