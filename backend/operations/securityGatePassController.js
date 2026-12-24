const { number } = require("../config/model");
module.exports = {
  async readGatePass14(store, p, ctx, now) {
    return store.read("gate_pass", [
      {
        $match: {
          $expr: {
            $or: [
              { $eq: ["$verification_code", { $literal: p[0] }] },
              { $eq: ["$qr_code", { $literal: p[1] }] },
            ],
          },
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
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$gp.id" } },
      { $sort: { order0: -1 } },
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
          security_exit_time: {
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
          security_entry_time: {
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
          approved_by_rector_id: { $ifNull: ["$gp.approved_by_rector_id", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          exit_verified_by: { $ifNull: ["$gp.exit_verified_by", null] },
          entry_verified_by: { $ifNull: ["$gp.entry_verified_by", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
          rector_name: { $ifNull: ["$rec.name", null] },
          rector_mobile: { $ifNull: ["$rec.phone", null] },
        },
      },
    ]);
  },
  async readGatePass15(store, p, ctx, now) {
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
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },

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
          security_exit_time: {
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
          security_entry_time: {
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
          approved_by_rector_id: { $ifNull: ["$gp.approved_by_rector_id", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          exit_verified_by: { $ifNull: ["$gp.exit_verified_by", null] },
          entry_verified_by: { $ifNull: ["$gp.entry_verified_by", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          parent_email: { $ifNull: ["$s.parent_email", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
          rector_name: { $ifNull: ["$rec.name", null] },
          rector_mobile: { $ifNull: ["$rec.phone", null] },
        },
      },
    ]);
  },
  async readGatePass16(store, p, ctx, now) {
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
          rector: { $ifNull: ["$gp.rector", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
        },
      },
    ]);
  },
  async updateGatePass6(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      {
        $and: [
          { $and: [{ $eq: ["$id", { $literal: number(p[1]) }] }, { $eq: ["$security_exit", "No"] }] },
          { $eq: ["$security_entry", "No"] },
        ],
      },
      {
        security_exit: "Yes",
        exit_datetime: now,
        security_exit_time: now,
        exit_verified_by: { $literal: p[0] },
      },
    );
  },
  async readGatePass17(store, p, ctx, now) {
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
          rector: { $ifNull: ["$gp.rector", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          verification_code: { $ifNull: ["$gp.verification_code", null] },
          qr_code: { $ifNull: ["$gp.qr_code", null] },
        },
      },
    ]);
  },
  async readInfo2(store, p, ctx, now) {
    return store.read("_sequences", [
      { $limit: 1 },
      { $facet: { seed: [{ $limit: 1 }] } },
      { $replaceWith: { row: "$$ROOT" } },
      {
        $replaceWith: {
          utc_iso: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: now, to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async updateGatePass7(store, p, ctx, now) {
    return store.change(
      "gate_pass",
      {
        $and: [
          { $and: [{ $eq: ["$id", { $literal: number(p[4]) }] }, { $eq: ["$security_exit", "Yes"] }] },
          { $eq: ["$security_entry", "No"] },
        ],
      },
      {
        security_entry: "Yes",
        entry_datetime: now,
        security_entry_time: now,
        is_late_return: { $literal: number(p[0]) },
        late_duration_minutes: { $literal: number(p[1]) },
        late_duration_text: { $literal: p[2] },
        entry_verified_by: { $literal: p[3] },
      },
    );
  },
  async readGatePass18(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$security_exit", "Yes"] } } },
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

      { $set: { order0: { $ifNull: ["$gp.exit_datetime", "$gp.security_exit_time"] }, order1: "$gp.id" } },
      { $sort: { order0: -1, order1: -1 } },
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
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          rector: { $ifNull: ["$gp.rector", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          name: { $ifNull: ["$s.name", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
        },
      },
    ]);
  },
  async readGatePass19(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$security_entry", "Yes"] } } },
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

      { $set: { order0: { $ifNull: ["$gp.entry_datetime", "$gp.security_entry_time"] }, order1: "$gp.id" } },
      { $sort: { order0: -1, order1: -1 } },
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
          security_exit: { $ifNull: ["$gp.security_exit", null] },
          security_entry: { $ifNull: ["$gp.security_entry", null] },
          rector: { $ifNull: ["$gp.rector", null] },
          parent_decision: { $ifNull: ["$gp.parent_decision", null] },
          otp_verified: { $ifNull: ["$gp.otp_verified", null] },
          is_late_return: { $ifNull: ["$gp.is_late_return", null] },
          late_duration_minutes: { $ifNull: ["$gp.late_duration_minutes", null] },
          late_duration_text: { $ifNull: ["$gp.late_duration_text", null] },
          name: { $ifNull: ["$s.name", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$rm.room_no", null] },
          block: { $ifNull: ["$rm.block", null] },
        },
      },
    ]);
  },
};
