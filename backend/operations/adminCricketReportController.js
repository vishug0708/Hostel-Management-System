const { number, criteria } = require("../config/model");
module.exports = {
  async readCricketBookings2(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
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
        ground_id: [1, (args) => ({ $eq: ["$cb.ground_id", { $literal: number(args[0]) }] })],
        booking_status: [1, (args) => ({ $eq: ["$cb.booking_status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("cricket_bookings", [
      { $replaceWith: { cb: "$$ROOT" } },
      { $match: { $expr: filters } },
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
                      branches: [{ case: { $eq: ["$cb.booking_status", "Confirmed"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cb.booking_status", "Pending Approval"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cb.booking_status", "Completed"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total4: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$cb.booking_status", "Rejected"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total5: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                              { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                              { $ne: ["$cb.booking_status", "Rejected"] },
                            ],
                          },
                          then: { $ifNull: ["$cb.total_amount", 0] },
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total6: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              { $eq: ["$cb.payment_status", "Paid"] },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                                  { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                                  { $ne: ["$cb.booking_status", "Rejected"] },
                                ],
                              },
                            ],
                          },
                          then: { $ifNull: ["$cb.total_amount", 0] },
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                cb: { $first: "$cb" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalBookings: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          confirmedBookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          pendingBookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          completedBookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          rejectedBookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          totalRevenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
          paidRevenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total6", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketGrounds3(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        ground_id_id: [0, (args) => ({ $eq: ["$ground_id", "$$parent.cg.id"] })],
        from_booking_date_203: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$booking_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $gte: ["$booking_date", { $literal: args[0] }] },
            ],
          }),
        ],
        to_booking_date_208: [
          1,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: ["$booking_date", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              { $lte: ["$booking_date", { $literal: args[0] }] },
            ],
          }),
        ],
        booking_status_213: [1, (args) => ({ $eq: ["$booking_status", { $literal: args[0] }] })],
      },
      false,
    );
    const ground = criteria(
      ctx.flags,
      p,
      { id: [1, (args) => ({ $eq: ["$cg.id", { $literal: number(args[0]) }] })] },
      false,
    );
    return store.read("cricket_grounds", [
      { $replaceWith: { cg: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_bookings",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: filters } }],
          as: "cb",
        },
      },
      { $unwind: { path: "$cb", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: ground } },
      {
        $group: {
          _id: ["$cg.id", "$cg.name", "$cg.location", "$cg.status"],
          total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$cb.id", null] }, null] }, 1, 0] } },
          total1: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Confirmed"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total2: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Pending Approval"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total3: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Completed"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total4: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $not: [{ $eq: [{ $ifNull: ["$cb.id", null] }, null] }] },
                        {
                          $and: [
                            { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                            { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                            { $ne: ["$cb.booking_status", "Rejected"] },
                          ],
                        },
                      ],
                    },
                    then: { $ifNull: ["$cb.total_amount", 0] },
                  },
                ],
                default: 0,
              },
            },
          },
          total5: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        {
                          $and: [
                            { $not: [{ $eq: [{ $ifNull: ["$cb.id", null] }, null] }] },
                            { $eq: ["$cb.payment_status", "Paid"] },
                          ],
                        },
                        {
                          $and: [
                            { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                            { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                            { $ne: ["$cb.booking_status", "Rejected"] },
                          ],
                        },
                      ],
                    },
                    then: { $ifNull: ["$cb.total_amount", 0] },
                  },
                ],
                default: 0,
              },
            },
          },
          cg: { $first: "$cg" },
          cb: { $first: "$cb" },
        },
      },
      { $set: { order0: { $ifNull: ["$total0", 0] }, order1: "$cg.name" } },
      { $sort: { order0: -1, order1: 1 } },
      {
        $replaceWith: {
          ground_id: { $ifNull: ["$cg.id", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          location: { $ifNull: ["$cg.location", null] },
          ground_status: { $ifNull: ["$cg.status", null] },
          total_bookings: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          confirmed_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          pending_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          completed_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          total_revenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          paid_revenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketBookings3(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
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
        ground_id: [1, (args) => ({ $eq: ["$cb.ground_id", { $literal: number(args[0]) }] })],
        booking_status: [1, (args) => ({ $eq: ["$cb.booking_status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("cricket_bookings", [
      { $replaceWith: { cb: "$$ROOT" } },
      { $match: { $expr: filters } },
      {
        $group: {
          _id: [
            {
              $dateToString: {
                format: "%Y-%m-%d",
                date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
                onNull: null,
              },
            },
          ],
          total0: { $sum: 1 },
          total1: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Confirmed"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total2: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Pending Approval"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total3: {
            $sum: {
              $switch: {
                branches: [{ case: { $eq: ["$cb.booking_status", "Completed"] }, then: 1 }],
                default: 0,
              },
            },
          },
          total4: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                        { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                        { $ne: ["$cb.booking_status", "Rejected"] },
                      ],
                    },
                    then: { $ifNull: ["$cb.total_amount", 0] },
                  },
                ],
                default: 0,
              },
            },
          },
          total5: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $eq: ["$cb.payment_status", "Paid"] },
                        {
                          $and: [
                            { $ne: [{ $ifNull: ["$cb.booking_status", null] }, null] },
                            { $ne: [{ $ifNull: ["Rejected", null] }, null] },
                            { $ne: ["$cb.booking_status", "Rejected"] },
                          ],
                        },
                      ],
                    },
                    then: { $ifNull: ["$cb.total_amount", 0] },
                  },
                ],
                default: 0,
              },
            },
          },
          cb: { $first: "$cb" },
        },
      },
      {
        $set: {
          order0: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
              onNull: null,
            },
          },
        },
      },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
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
          total_bookings: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          confirmed_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          pending_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          completed_bookings: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          total_revenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          paid_revenue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readCricketGrounds4(store, p, ctx, now) {
    return store.read("cricket_grounds", [
      { $replaceWith: { cricket_grounds: "$$ROOT" } },
      { $set: { order0: "$cricket_grounds.name" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cricket_grounds.id", null] },
          name: { $ifNull: ["$cricket_grounds.name", null] },
          status: { $ifNull: ["$cricket_grounds.status", null] },
        },
      },
    ]);
  },
};
