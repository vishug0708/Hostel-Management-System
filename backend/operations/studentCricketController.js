const { model, number, pattern } = require("../config/model");
module.exports = {
  async modelInfo4(store, p, ctx, now) {
    return model.fields(["cricket_bookings", "cricket_booking_qr"]);
  },
  async readCricketGrounds6(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $match: { $expr: { $eq: ["$status", "Active"] } } },
      { $replaceWith: { cricket_grounds: "$$ROOT" } },

      { $set: { order0: "$cricket_grounds.name" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_grounds.id", null] },
          name: { $ifNull: ["$cricket_grounds.name", null] },
          location: { $ifNull: ["$cricket_grounds.location", null] },
          description: { $ifNull: ["$cricket_grounds.description", null] },
          capacity: { $ifNull: ["$cricket_grounds.capacity", null] },
          price_per_hour: { $ifNull: ["$cricket_grounds.price_per_hour", null] },
          opening_time: { $ifNull: ["$cricket_grounds.opening_time", null] },
          closing_time: { $ifNull: ["$cricket_grounds.closing_time", null] },
          slot_duration: { $ifNull: ["$cricket_grounds.slot_duration", null] },
          status: { $ifNull: ["$cricket_grounds.status", null] },
        },
      },
    ]);
  },
  async readCricketGrounds7(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_grounds: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_grounds.id", null] },
          name: { $ifNull: ["$cricket_grounds.name", null] },
          location: { $ifNull: ["$cricket_grounds.location", null] },
          description: { $ifNull: ["$cricket_grounds.description", null] },
          capacity: { $ifNull: ["$cricket_grounds.capacity", null] },
          price_per_hour: { $ifNull: ["$cricket_grounds.price_per_hour", null] },
          opening_time: { $ifNull: ["$cricket_grounds.opening_time", null] },
          closing_time: { $ifNull: ["$cricket_grounds.closing_time", null] },
          slot_duration: { $ifNull: ["$cricket_grounds.slot_duration", null] },
          status: { $ifNull: ["$cricket_grounds.status", null] },
        },
      },
    ]);
  },
  async readCricketSlots1(store, p, ctx, now) {
    return store.read("cricket_slots", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$ground_id", { $literal: number(p[1]) }] }, { $eq: ["$status", "Active"] }],
          },
        },
      },
      { $replaceWith: { cs: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cs.ground_id"] } } }],
          as: "ground",
        },
      },
      { $unwind: { path: "$ground", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $and: [
                        {
                          $and: [
                            {
                              $and: [
                                { $eq: ["$ground_id", "$$parent.cs.ground_id"] },
                                { $eq: ["$booking_date", { $literal: p[0] }] },
                              ],
                            },
                            { $eq: ["$start_time", "$$parent.cs.start_time"] },
                          ],
                        },
                        { $eq: ["$end_time", "$$parent.cs.end_time"] },
                      ],
                    },
                    { $in: ["$booking_status", ["Pending Approval", "Confirmed"]] },
                  ],
                },
              },
            },
          ],
          as: "cb",
        },
      },
      { $unwind: { path: "$cb", preserveNullAndEmptyArrays: true } },

      {
        $set: {
          order0: {
            $switch: {
              branches: [
                {
                  case: {
                    $and: [
                      { $ne: [{ $ifNull: ["$cs.start_time", null] }, null] },
                      { $ne: [{ $ifNull: ["$ground.opening_time", null] }, null] },
                      { $lt: ["$cs.start_time", "$ground.opening_time"] },
                    ],
                  },
                  then: {
                    $add: [
                      {
                        $reduce: {
                          input: {
                            $split: [
                              { $convert: { input: "$cs.start_time", to: "string", onNull: "", onError: "" } },
                              ":",
                            ],
                          },
                          initialValue: 0,
                          in: { $add: [{ $multiply: ["$$value", 60] }, { $toInt: "$$this" }] },
                        },
                      },
                      86400,
                    ],
                  },
                },
              ],
              default: {
                $reduce: {
                  input: {
                    $split: [
                      { $convert: { input: "$cs.start_time", to: "string", onNull: "", onError: "" } },
                      ":",
                    ],
                  },
                  initialValue: 0,
                  in: { $add: [{ $multiply: ["$$value", 60] }, { $toInt: "$$this" }] },
                },
              },
            },
          },
        },
      },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cs.id", null] },
          ground_id: { $ifNull: ["$cs.ground_id", null] },
          slot_name: { $ifNull: ["$cs.slot_name", null] },
          start_time: { $ifNull: ["$cs.start_time", null] },
          end_time: { $ifNull: ["$cs.end_time", null] },
          price: { $ifNull: ["$cs.price", null] },
          status: { $ifNull: ["$cs.status", null] },
          is_available: {
            $ifNull: [
              {
                $switch: {
                  branches: [{ case: { $eq: [{ $ifNull: ["$cb.id", null] }, null] }, then: 1 }],
                  default: 0,
                },
              },
              null,
            ],
          },
          availability_status: {
            $ifNull: [
              {
                $switch: {
                  branches: [{ case: { $eq: [{ $ifNull: ["$cb.id", null] }, null] }, then: "Available" }],
                  default: "Unavailable",
                },
              },
              null,
            ],
          },
          unavailable_reason: {
            $ifNull: [
              {
                $switch: {
                  branches: [{ case: { $eq: [{ $ifNull: ["$cb.id", null] }, null] }, then: null }],
                  default: "This slot is already booked.",
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readCricketSlots2(store, p, ctx, now) {
    return store.read("cricket_slots", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cs: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cs.ground_id", "$id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cs.id", null] },
          ground_id: { $ifNull: ["$cs.ground_id", null] },
          slot_name: { $ifNull: ["$cs.slot_name", null] },
          start_time: { $ifNull: ["$cs.start_time", null] },
          end_time: { $ifNull: ["$cs.end_time", null] },
          price: { $ifNull: ["$cs.price", null] },
          status: { $ifNull: ["$cs.status", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          ground_capacity: { $ifNull: ["$cg.capacity", null] },
        },
      },
    ]);
  },
  async readStudents24(store, p, ctx, now) {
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
        },
      },
    ]);
  },
  async readCricketSlots3(store, p, ctx, now) {
    return store.read("cricket_slots", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$ground_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { cs: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cs.ground_id", "$id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cs.id", null] },
          ground_id: { $ifNull: ["$cs.ground_id", null] },
          slot_name: { $ifNull: ["$cs.slot_name", null] },
          start_time: { $ifNull: ["$cs.start_time", null] },
          end_time: { $ifNull: ["$cs.end_time", null] },
          price: { $ifNull: ["$cs.price", null] },
          slot_status: { $ifNull: ["$cs.status", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          capacity: { $ifNull: ["$cg.capacity", null] },
          ground_status: { $ifNull: ["$cg.status", null] },
        },
      },
    ]);
  },
  async readCricketBookings14(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      {
                        $and: [
                          { $eq: ["$ground_id", { $literal: number(p[0]) }] },
                          { $eq: ["$booking_date", { $literal: p[1] }] },
                        ],
                      },
                      { $eq: ["$start_time", { $literal: p[2] }] },
                    ],
                  },
                  { $eq: ["$end_time", { $literal: p[3] }] },
                ],
              },
              { $in: ["$booking_status", ["Pending Approval", "Confirmed"]] },
            ],
          },
        },
      },
      { $replaceWith: { cricket_bookings: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$cricket_bookings.id", null] } } },
    ]);
  },
  async readCricketBookings15(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      {
                        $and: [
                          { $eq: ["$student_id", { $literal: number(p[0]) }] },
                          { $eq: ["$booking_date", { $literal: p[1] }] },
                        ],
                      },
                      { $eq: ["$start_time", { $literal: p[2] }] },
                    ],
                  },
                  { $eq: ["$end_time", { $literal: p[3] }] },
                ],
              },
              { $in: ["$booking_status", ["Pending Approval", "Confirmed"]] },
            ],
          },
        },
      },
      { $replaceWith: { cricket_bookings: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$cricket_bookings.id", null] } } },
    ]);
  },
  async createCricketBookings1(store, p, ctx, now) {
    return store.add(
      "cricket_bookings",
      [
        {
          student_id: number(p[0]),
          ground_id: number(p[1]),
          booking_date: p[2],
          start_time: p[3],
          end_time: p[4],
          total_amount: number(p[5]),
          booking_status: "Pending Approval",
          payment_status: "Pending",
        },
      ],
      "insert",
      [],
    );
  },
  async createCricketBookingPlayers1(store, p, ctx, now) {
    return store.add(
      "cricket_booking_players",
      [{ booking_id: number(p[0]), student_name: p[1], student_id: number(p[2]), mobile: p[3] }],
      "insert",
      [],
    );
  },
  async readStudents25(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
        },
      },
    ]);
  },
  async createCricketBookingPlayers2(store, p, ctx, now) {
    return store.add(
      "cricket_booking_players",
      [{ booking_id: number(p[0]), student_name: p[1], student_id: number(p[2]), mobile: p[3] }],
      "insert",
      [],
    );
  },
  async readCricketBookings16(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.ground_id", "$id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$cb.created_at", order1: "$cb.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          booking_id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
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
          approved_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.approved_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.approved_at", to: "date", onError: null, onNull: null },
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
          rejected_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.rejected_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.rejected_at", to: "date", onError: null, onNull: null },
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
          ground_name: { $ifNull: ["$cg.name", null] },
          location: { $ifNull: ["$cg.location", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          qr_id: { $ifNull: ["$q.id", null] },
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
          scan_count: { $ifNull: ["$q.scan_count", null] },
        },
      },
    ]);
  },
  async readCricketBookings17(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.ground_id", "$id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.id", "$booking_id"] } } }],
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
          id: { $ifNull: ["$cb.id", null] },
          booking_id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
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
          approved_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.approved_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.approved_at", to: "date", onError: null, onNull: null },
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
          rejected_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.rejected_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.rejected_at", to: "date", onError: null, onNull: null },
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
          qr_verified_by: { $ifNull: ["$cb.qr_verified_by", null] },
          student_db_id: { $ifNull: ["$s.id", null] },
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
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_hostel: { $ifNull: ["$s.hostel", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          location: { $ifNull: ["$cg.location", null] },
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
          refunded_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cp.refunded_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cp.refunded_at", to: "date", onError: null, onNull: null },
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
          qr_id: { $ifNull: ["$q.id", null] },
          stored_qr_token: { $ifNull: ["$q.qr_token", null] },
          stored_qr_status: { $ifNull: ["$q.qr_status", null] },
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
          scan_count: { $ifNull: ["$q.scan_count", null] },
          verified_by_name: { $ifNull: ["$vs.name", null] },
          verified_by_staff_id: { $ifNull: ["$vs.staff_id", null] },
        },
      },
    ]);
  },
  async readCricketBookingPlayers3(store, p, ctx, now) {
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
  async readCricketBookings18(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { cricket_bookings: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$cricket_bookings.id", null] } } },
    ]);
  },
  async readCricketBookingPlayers4(store, p, ctx, now) {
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
          created_at: { $ifNull: ["$cricket_booking_players.created_at", null] },
        },
      },
    ]);
  },
  async readCricketBookings19(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.id", "$booking_id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          booking_id: { $ifNull: ["$cb.id", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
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
          qr_id: { $ifNull: ["$q.id", null] },
          stored_qr_token: { $ifNull: ["$q.qr_token", null] },
          stored_qr_status: { $ifNull: ["$q.qr_status", null] },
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
          scan_count: { $ifNull: ["$q.scan_count", null] },
        },
      },
    ]);
  },
  async readStudents26(store, p, ctx, now) {
    return store.read("students", [
      {
        $match: {
          $expr: {
            $regexMatch: {
              input: { $convert: { input: "$name", to: "string", onNull: "", onError: "" } },
              regex: { $literal: pattern(p[0]) },
              options: "i",
            },
          },
        },
      },
      { $replaceWith: { students: "$$ROOT" } },

      { $set: { order0: "$students.name" } },
      { $sort: { order0: 1 } },
      { $limit: 10 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          student_id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
        },
      },
    ]);
  },
  async readCricketBookings20(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
        },
      },
    ]);
  },
  async readCricketBookings21(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { cb: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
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
        },
      },
    ]);
  },
  async readCricketPayments1(store, p, ctx, now) {
    return store.read("cricket_payments", [
      { $match: { $expr: { $eq: ["$booking_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_payments: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_payments.id", null] },
          transaction_id: { $ifNull: ["$cricket_payments.transaction_id", null] },
        },
      },
    ]);
  },
  async updateCricketPayments1(store, p, ctx, now) {
    return store.change(
      "cricket_payments",
      { $eq: ["$booking_id", { $literal: number(p[4]) }] },
      {
        student_id: { $literal: number(p[0]) },
        amount: { $literal: number(p[1]) },
        transaction_id: { $literal: p[2] },
        payment_method: { $literal: p[3] },
        paid_at: now,
      },
    );
  },
  async createCricketPayments1(store, p, ctx, now) {
    return store.add(
      "cricket_payments",
      [
        {
          booking_id: number(p[0]),
          student_id: number(p[1]),
          amount: number(p[2]),
          transaction_id: p[3],
          payment_method: "Razorpay",
          paid_at: now,
        },
      ],
      "insert",
      [],
    );
  },
  async updateCricketBookings4(store, p, ctx, now) {
    return store.change(
      "cricket_bookings",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $eq: ["$student_id", { $literal: number(p[1]) }] },
        ],
      },
      { payment_status: "Paid" },
    );
  },
  async readCricketBookingQr2(store, p, ctx, now) {
    return store.read("cricket_booking_qr", [
      { $match: { $expr: { $eq: ["$booking_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_booking_qr: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_booking_qr.id", null] },
          qr_token: { $ifNull: ["$cricket_booking_qr.qr_token", null] },
          qr_status: { $ifNull: ["$cricket_booking_qr.qr_status", null] },
          expires_at: { $ifNull: ["$cricket_booking_qr.expires_at", null] },
        },
      },
    ]);
  },
  async updateCricketBookingQr4(store, p, ctx, now) {
    return store.change(
      "cricket_booking_qr",
      { $eq: ["$booking_id", { $literal: number(p[3]) }] },
      {
        qr_status: "Active",
        qr_token_hash: { $ifNull: ["$qr_token_hash", { $literal: p[0] }] },
        activates_at: { $literal: p[1] },
        expires_at: { $literal: p[2] },
      },
    );
  },
  async updateCricketBookingQr5(store, p, ctx, now) {
    return store.change(
      "cricket_booking_qr",
      { $eq: ["$booking_id", { $literal: number(p[1]) }] },
      { qr_status: "Active", expires_at: { $literal: p[0] } },
    );
  },
  async createCricketBookingQr1(store, p, ctx, now) {
    return store.add(
      "cricket_booking_qr",
      [
        {
          booking_id: number(p[0]),
          qr_token: p[1],
          qr_token_hash: p[2],
          qr_status: "Active",
          activates_at: p[3],
          expires_at: p[4],
        },
      ],
      "insert",
      [],
    );
  },
  async createCricketBookingQr2(store, p, ctx, now) {
    return store.add(
      "cricket_booking_qr",
      [{ booking_id: number(p[0]), qr_token: p[1], qr_status: "Active", expires_at: p[2] }],
      "insert",
      [],
    );
  },
};
