const { model, number, array, criteria, pattern } = require("../config/model");
module.exports = {
  async modelInfo3(store, p, ctx, now) {
    return model.fields(["cricket_bookings", "cricket_booking_qr", "cricket_booking_qr_logs"]);
  },
  async createCricketBookingQrLogs1(store, p, ctx, now) {
    return store.add(
      "cricket_booking_qr_logs",
      [
        {
          booking_id: number(p[0]),
          qr_id: number(p[1]),
          scanned_by: number(p[2]),
          ground_id: number(p[3]),
          scan_status: p[4],
          attempted_action: p[5],
          ip_address: p[6],
          remarks: p[7],
        },
      ],
      "insert",
      [],
    );
  },
  async createCricketBookingQrLogs2(store, p, ctx, now) {
    return store.add(
      "cricket_booking_qr_logs",
      [
        {
          booking_id: number(p[0]),
          qr_id: number(p[1]),
          scanned_by: number(p[2]),
          scan_status: p[3],
          remarks: p[4],
        },
      ],
      "insert",
      [],
    );
  },
  async readCricketBookingPlayers2(store, p, ctx, now) {
    return store.read("cricket_booking_players", [
      { $match: { $expr: { $eq: ["$booking_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_booking_players: "$$ROOT" } },

      { $set: { order0: "$cricket_booking_players.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_booking_players.id", null] },
          booking_id: { $ifNull: ["$cricket_booking_players.booking_id", null] },
          student_name: { $ifNull: ["$cricket_booking_players.student_name", null] },
          student_id: { $ifNull: ["$cricket_booking_players.student_id", null] },
          mobile: { $ifNull: ["$cricket_booking_players.mobile", null] },
        },
      },
    ]);
  },
  async readCricketBookingQr1(store, p, ctx, now) {
    return store.read("cricket_booking_qr", [
      {
        $match: {
          $expr: {
            $or: [{ $eq: ["$qr_token", { $literal: p[0] }] }, { $eq: ["$qr_token_hash", { $literal: p[1] }] }],
          },
        },
      },
      { $replaceWith: { q: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.q.booking_id"] } } }],
          as: "b",
        },
      },
      { $unwind: { path: "$b", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.b.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$id", { $ifNull: ["$$parent.b.qr_verified_by", "$$parent.q.scanned_by"] }] },
              },
            },
          ],
          as: "vs",
        },
      },
      { $unwind: { path: "$vs", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          qr_id: { $ifNull: ["$q.id", null] },
          booking_id: { $ifNull: ["$q.booking_id", null] },
          qr_status: { $ifNull: ["$q.qr_status", null] },
          used_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$q.used_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$q.used_at", to: "date", onError: null, onNull: null } },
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
          scanned_by: { $ifNull: ["$q.scanned_by", null] },
          scan_count: { $ifNull: ["$q.scan_count", null] },
          student_db_id: { $ifNull: ["$b.student_id", null] },
          ground_id: { $ifNull: ["$b.ground_id", null] },
          booking_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$b.booking_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          start_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$b.start_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$b.start_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          end_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$b.end_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$b.end_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$b.total_amount", null] },
          booking_status: { $ifNull: ["$b.booking_status", null] },
          payment_status: { $ifNull: ["$b.payment_status", null] },
          qr_verified_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$b.qr_verified_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$b.qr_verified_at", to: "date", onError: null, onNull: null },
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
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          paid_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cp.paid_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$cp.paid_at", to: "date", onError: null, onNull: null } },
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
          verified_by_name: { $ifNull: ["$vs.name", null] },
        },
      },
    ]);
  },
  async readCricketBookings10(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              { $in: ["$ground_id", { $literal: array(p[0], true) }] },
              { $eq: ["$booking_date", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$id", { $ifNull: ["$$parent.cb.qr_verified_by", "$$parent.q.scanned_by"] }] },
              },
            },
          ],
          as: "vs",
        },
      },
      { $unwind: { path: "$vs", preserveNullAndEmptyArrays: true } },

      {
        $lookup: {
          from: "cricket_booking_players",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { cbp: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$cbp.booking_id", "$$parent.cb.id"] } } },
            { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, cbp: { $first: "$cbp" } } }] } },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      { $set: { order0: "$cb.start_time", order1: "$cb.id" } },
      { $sort: { order0: 1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          booking_id: { $ifNull: ["$cb.id", null] },
          student_db_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          start_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.start_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.start_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          end_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.end_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.end_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          qr_verified_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.qr_verified_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.qr_verified_at", to: "date", onError: null, onNull: null },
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
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          qr_status: { $ifNull: ["$q.qr_status", null] },
          used_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$q.used_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$q.used_at", to: "date", onError: null, onNull: null } },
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
          verified_by_name: { $ifNull: ["$vs.name", null] },
          player_count: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketBookingQrLogs1(store, p, ctx, now) {
    return store.read("cricket_booking_qr_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.booking_id"] } } }],
          as: "b",
        },
      },
      { $unwind: { path: "$b", preserveNullAndEmptyArrays: true } },
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $or: [
                      { $in: ["$b.ground_id", { $literal: array(p[0], true) }] },
                      {
                        $and: [
                          { $eq: [{ $ifNull: ["$l.booking_id", null] }, null] },
                          { $eq: ["$l.scanned_by", { $literal: number(p[1]) }] },
                        ],
                      },
                    ],
                  },
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$l.scanned_at", null] }, null] },
                      { $ne: [{ $ifNull: [{ $literal: p[2] }, null] }, null] },
                      { $gte: ["$l.scanned_at", { $literal: p[2] }] },
                    ],
                  },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$l.scanned_at", null] }, null] },
                  { $ne: [{ $ifNull: [{ $literal: p[3] }, null] }, null] },
                  { $lt: ["$l.scanned_at", { $literal: p[3] }] },
                ],
              },
            ],
          },
        },
      },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$l.scan_status", "Valid"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: { $in: ["$l.scan_status", ["Expired", "Invalid", "Already Used", "Rejected"]] },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                l: { $first: "$l" },
                b: { $first: "$b" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          scannedToday: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          validToday: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          rejectedToday: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketBookingQrLogs2(store, p, ctx, now) {
    return store.read("cricket_booking_qr_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.booking_id"] } } }],
          as: "b",
        },
      },
      { $unwind: { path: "$b", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.scanned_by"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },
      {
        $match: {
          $expr: {
            $or: [
              { $in: ["$b.ground_id", { $literal: array(p[0], true) }] },
              {
                $and: [
                  { $eq: [{ $ifNull: ["$l.booking_id", null] }, null] },
                  { $eq: ["$l.scanned_by", { $literal: number(p[1]) }] },
                ],
              },
            ],
          },
        },
      },
      { $set: { order0: "$l.scanned_at", order1: "$l.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 8 },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          booking_id: { $ifNull: ["$l.booking_id", null] },
          scan_status: { $ifNull: ["$l.scan_status", null] },
          remarks: { $ifNull: ["$l.remarks", null] },
          scanned_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$l.scanned_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$l.scanned_at", to: "date", onError: null, onNull: null },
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
          student_name: { $ifNull: ["$s.name", null] },
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          scanned_by_name: { $ifNull: ["$st.name", null] },
        },
      },
    ]);
  },
  async updateCricketBookingQr1(store, p, ctx, now) {
    return store.change(
      "cricket_booking_qr",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$qr_status", "Active"] }] },
      { qr_status: "Expired" },
    );
  },
  async updateCricketBookingQr2(store, p, ctx, now) {
    return store.change(
      "cricket_booking_qr",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[3]) }] },
              { $in: ["$qr_status", ["Active", "Expired"]] },
            ],
          },
          { $eq: [{ $ifNull: ["$used_at", null] }, null] },
        ],
      },
      {
        qr_status: "Used",
        used_at: { $literal: p[0] },
        scanned_by: { $literal: number(p[1]) },
        verified_ground_id: { $literal: number(p[2]) },
        scan_count: { $add: [{ $ifNull: ["$scan_count", 0] }, 1] },
      },
    );
  },
  async updateCricketBookingQr3(store, p, ctx, now) {
    return store.change(
      "cricket_booking_qr",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[2]) }] },
              { $in: ["$qr_status", ["Active", "Expired"]] },
            ],
          },
          { $eq: [{ $ifNull: ["$used_at", null] }, null] },
        ],
      },
      {
        qr_status: "Used",
        used_at: { $literal: p[0] },
        scanned_by: { $literal: number(p[1]) },
        scan_count: { $add: [{ $ifNull: ["$scan_count", 0] }, 1] },
      },
    );
  },
  async updateCricketBookings3(store, p, ctx, now) {
    return store.change(
      "cricket_bookings",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        qr_verified_at: { $literal: p[0] },
        qr_verified_by: { $literal: p[1] },
        verified_ground_id: { $literal: number(p[2]) },
      },
    );
  },
  async readCricketBookings11(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        ground_id: [1, (args) => ({ $in: ["$cb.ground_id", { $literal: array(args[0], true) }] })],
        from_booking_date: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$cb.booking_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $gte: ["$cb.booking_date", { $literal: args[0] }] },
            ],
          }),
        ],
        to_booking_date: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$cb.booking_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $lte: ["$cb.booking_date", { $literal: args[0] }] },
            ],
          }),
        ],
        search: [
          5,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          {
                            $regexMatch: {
                              input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                              regex: { $literal: pattern(args[0]) },
                              options: "i",
                            },
                          },
                          {
                            $regexMatch: {
                              input: {
                                $convert: {
                                  input: {
                                    $concat: [
                                      { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                                      { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                                    ],
                                  },
                                  to: "string",
                                  onNull: "",
                                  onError: "",
                                },
                              },
                              regex: { $literal: pattern(args[1]) },
                              options: "i",
                            },
                          },
                        ],
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[2]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$cb.id", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[3]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$cg.name", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[4]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("cricket_bookings", [
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$id", { $ifNull: ["$$parent.cb.qr_verified_by", "$$parent.q.scanned_by"] }] },
              },
            },
          ],
          as: "vs",
        },
      },
      { $unwind: { path: "$vs", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      {
        $lookup: {
          from: "cricket_booking_players",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { cbp: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$cbp.booking_id", "$$parent.cb.id"] } } },
            { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, cbp: { $first: "$cbp" } } }] } },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      { $set: { order0: "$cb.booking_date", order1: "$cb.start_time", order2: "$cb.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      { $limit: 250 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          booking_id: { $ifNull: ["$cb.id", null] },
          student_db_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          start_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.start_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.start_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          end_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.end_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.end_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          created_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.created_at", to: "date", onError: null, onNull: null },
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
          qr_verified_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.qr_verified_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.qr_verified_at", to: "date", onError: null, onNull: null },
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
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          paid_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cp.paid_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$cp.paid_at", to: "date", onError: null, onNull: null } },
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
          qr_status: { $ifNull: ["$q.qr_status", null] },
          used_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$q.used_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$q.used_at", to: "date", onError: null, onNull: null } },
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
          verified_by_name: { $ifNull: ["$vs.name", null] },
          player_count: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketBookings12(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ["$id", { $ifNull: ["$$parent.cb.qr_verified_by", "$$parent.q.scanned_by"] }] },
              },
            },
          ],
          as: "vs",
        },
      },
      { $unwind: { path: "$vs", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          booking_id: { $ifNull: ["$cb.id", null] },
          student_db_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          start_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.start_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.start_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          end_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.end_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.end_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          rector_remark: { $ifNull: ["$cb.rector_remark", null] },
          qr_verified_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.qr_verified_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.qr_verified_at", to: "date", onError: null, onNull: null },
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
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          paid_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cp.paid_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$cp.paid_at", to: "date", onError: null, onNull: null } },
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
          qr_status: { $ifNull: ["$q.qr_status", null] },
          used_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$q.used_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$q.used_at", to: "date", onError: null, onNull: null } },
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
          verified_by_name: { $ifNull: ["$vs.name", null] },
        },
      },
    ]);
  },
  async readCricketBookingQrLogs3(store, p, ctx, now) {
    return store.read("cricket_booking_qr_logs", [
      { $match: { $expr: { $eq: ["$booking_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.scanned_by"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$l.scanned_at", order1: "$l.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          scan_status: { $ifNull: ["$l.scan_status", null] },
          remarks: { $ifNull: ["$l.remarks", null] },
          scanned_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$l.scanned_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$l.scanned_at", to: "date", onError: null, onNull: null },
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
          scanned_by_name: { $ifNull: ["$st.name", null] },
        },
      },
    ]);
  },
  async readCricketBookingQrLogs4(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        ground_id_booking_id_scanned_by: [
          2,
          (args) => ({
            $or: [
              { $in: ["$b.ground_id", { $literal: array(args[0], true) }] },
              {
                $and: [
                  { $eq: [{ $ifNull: ["$l.booking_id", null] }, null] },
                  { $eq: ["$l.scanned_by", { $literal: number(args[1]) }] },
                ],
              },
            ],
          }),
        ],
        scanned_by: [1, (args) => ({ $eq: ["$l.scanned_by", { $literal: number(args[0]) }] })],
        scan_status: [1, (args) => ({ $eq: ["$l.scan_status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("cricket_booking_qr_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.booking_id"] } } }],
          as: "b",
        },
      },
      { $unwind: { path: "$b", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.b.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.scanned_by"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      { $set: { order0: "$l.scanned_at", order1: "$l.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 200 },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          booking_id: { $ifNull: ["$l.booking_id", null] },
          qr_id: { $ifNull: ["$l.qr_id", null] },
          scanned_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$l.scanned_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$l.scanned_at", to: "date", onError: null, onNull: null },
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
          scan_status: { $ifNull: ["$l.scan_status", null] },
          remarks: { $ifNull: ["$l.remarks", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_identifier: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "STU-", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          scanned_by_name: { $ifNull: ["$st.name", null] },
        },
      },
    ]);
  },
  async readStaffAttendance10(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        staff_id: [1, (args) => ({ $eq: ["$staff_attendance.staff_id", { $literal: number(args[0]) }] })],
        attendance_date_m: [
          1,
          (args) => ({
            $eq: [
              {
                $dateToString: {
                  format: "%Y-%m",
                  date: {
                    $convert: {
                      input: "$staff_attendance.attendance_date",
                      to: "date",
                      onError: null,
                      onNull: null,
                    },
                  },
                  onNull: null,
                },
              },
              { $literal: args[0] },
            ],
          }),
        ],
        from_attendance_date: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$staff_attendance.attendance_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $gte: ["$staff_attendance.attendance_date", { $literal: args[0] }] },
            ],
          }),
        ],
        to_attendance_date: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$staff_attendance.attendance_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $lte: ["$staff_attendance.attendance_date", { $literal: args[0] }] },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("staff_attendance", [
      { $replaceWith: { staff_attendance: "$$ROOT" } },
      { $match: { $expr: { $and: [filters, { $eq: ["$staff_attendance.person_type", "staff"] }] } } },
      {
        $set: {
          order0: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: {
                $convert: {
                  input: "$staff_attendance.attendance_date",
                  to: "date",
                  onError: null,
                  onNull: null,
                },
              },
              onNull: null,
            },
          },
          order1: "$staff_attendance.id",
        },
      },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 120 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff_attendance.id", null] },
          staff_id: { $ifNull: ["$staff_attendance.staff_id", null] },
          attendance_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: {
                      input: "$staff_attendance.attendance_date",
                      to: "date",
                      onError: null,
                      onNull: null,
                    },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          status: { $ifNull: ["$staff_attendance.status", null] },
          check_in_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$staff_attendance.check_in_time", null] }, null] },
                  {
                    $substrBytes: [
                      {
                        $convert: {
                          input: "$staff_attendance.check_in_time",
                          to: "string",
                          onNull: "",
                          onError: "",
                        },
                      },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          check_out_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$staff_attendance.check_out_time", null] }, null] },
                  {
                    $substrBytes: [
                      {
                        $convert: {
                          input: "$staff_attendance.check_out_time",
                          to: "string",
                          onNull: "",
                          onError: "",
                        },
                      },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          remarks: { $ifNull: ["$staff_attendance.remarks", null] },
          created_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$staff_attendance.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$staff_attendance.created_at",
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
        },
      },
    ]);
  },
};
