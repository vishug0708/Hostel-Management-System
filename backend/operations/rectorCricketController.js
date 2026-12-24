const { number, criteria } = require("../config/model");
module.exports = {
  async readRectors10(store, p, ctx, now) {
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
          status: { $ifNull: ["$rectors.status", null] },
          photo: { $ifNull: ["$rectors.photo", null] },
        },
      },
    ]);
  },
  async readCricketBookings5(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $replaceWith: { cricket_bookings: "$$ROOT" } },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$cricket_bookings.booking_status", "Pending Approval"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cricket_bookings.booking_status", "Confirmed"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cricket_bookings.booking_status", "Rejected"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cricket_bookings.booking_status", "Completed"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                cricket_bookings: { $first: "$cricket_bookings" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          pendingApproval: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] },
          confirmed: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          rejected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          completed: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketBookings6(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      { booking_status: [1, (args) => ({ $eq: ["$cb.booking_status", { $literal: args[0] }] })] },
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
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      {
        $set: {
          order0: {
            $switch: {
              branches: [
                { case: { $eq: ["$cb.booking_status", "Pending Approval"] }, then: 1 },
                { case: { $eq: ["$cb.booking_status", "Confirmed"] }, then: 2 },
                { case: { $eq: ["$cb.booking_status", "Completed"] }, then: 3 },
                { case: { $eq: ["$cb.booking_status", "Rejected"] }, then: 4 },
              ],
              default: 5,
            },
          },
          order1: "$cb.booking_date",
          order2: "$cb.start_time",
          order3: "$cb.id",
        },
      },
      { $sort: { order0: 1, order1: 1, order2: 1, order3: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: { $ifNull: ["$cb.booking_date", null] },
          start_time: { $ifNull: ["$cb.start_time", null] },
          end_time: { $ifNull: ["$cb.end_time", null] },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          rector_remark: { $ifNull: ["$cb.rector_remark", null] },
          approved_at: { $ifNull: ["$cb.approved_at", null] },
          rejected_at: { $ifNull: ["$cb.rejected_at", null] },
          created_at: { $ifNull: ["$cb.created_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          paid_at: { $ifNull: ["$cp.paid_at", null] },
        },
      },
    ]);
  },
  async readCricketBookings7(store, p, ctx, now) {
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
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: { $ifNull: ["$cb.booking_date", null] },
          start_time: { $ifNull: ["$cb.start_time", null] },
          end_time: { $ifNull: ["$cb.end_time", null] },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          rector_remark: { $ifNull: ["$cb.rector_remark", null] },
          approved_at: { $ifNull: ["$cb.approved_at", null] },
          rejected_at: { $ifNull: ["$cb.rejected_at", null] },
          created_at: { $ifNull: ["$cb.created_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          ground_description: { $ifNull: ["$cg.description", null] },
          ground_capacity: { $ifNull: ["$cg.capacity", null] },
          price_per_hour: { $ifNull: ["$cg.price_per_hour", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          paid_at: { $ifNull: ["$cp.paid_at", null] },
          refunded_at: { $ifNull: ["$cp.refunded_at", null] },
        },
      },
    ]);
  },
  async readCricketBookingPlayers1(store, p, ctx, now) {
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
  async readCricketBookings8(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cricket_bookings: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_bookings.id", null] },
          student_id: { $ifNull: ["$cricket_bookings.student_id", null] },
          ground_id: { $ifNull: ["$cricket_bookings.ground_id", null] },
          booking_date: { $ifNull: ["$cricket_bookings.booking_date", null] },
          start_time: { $ifNull: ["$cricket_bookings.start_time", null] },
          end_time: { $ifNull: ["$cricket_bookings.end_time", null] },
          total_amount: { $ifNull: ["$cricket_bookings.total_amount", null] },
          booking_status: { $ifNull: ["$cricket_bookings.booking_status", null] },
          payment_status: { $ifNull: ["$cricket_bookings.payment_status", null] },
        },
      },
    ]);
  },
  async readCricketBookings9(store, p, ctx, now) {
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
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$id", null] }, null] },
                      { $ne: [{ $ifNull: [{ $literal: number(p[4]) }, null] }, null] },
                      { $ne: ["$id", { $literal: number(p[4]) }] },
                    ],
                  },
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
  async updateCricketBookings1(store, p, ctx, now) {
    return store.change(
      "cricket_bookings",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { booking_status: "Confirmed", rector_remark: { $literal: p[0] }, approved_at: now, rejected_at: null },
    );
  },
  async updateCricketBookings2(store, p, ctx, now) {
    return store.change(
      "cricket_bookings",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { booking_status: "Rejected", rector_remark: { $literal: p[0] }, rejected_at: now, approved_at: null },
    );
  },
};
