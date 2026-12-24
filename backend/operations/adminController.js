const { model, number } = require("../config/model");
module.exports = {
  async readAdmins1(store, p, ctx, now) {
    return store.read("admins", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { admins: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$admins.id", null] },
          name: { $ifNull: ["$admins.name", null] },
          email: { $ifNull: ["$admins.email", null] },
          phone: { $ifNull: ["$admins.phone", null] },
          photo: { $ifNull: ["$admins.photo", null] },
        },
      },
    ]);
  },
  async updateAdmins1(store, p, ctx, now) {
    if (p.length === 4) p.splice(3, 0, undefined);
    return store.change(
      "admins",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        name: { $literal: p[0] },
        email: { $literal: p[1] },
        phone: { $literal: p[2] },
        photo: p[3] === undefined ? "$photo" : { $literal: p[3] },
      },
    );
  },
  async readAdmins2(store, p, ctx, now) {
    return store.read("admins", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { admins: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$admins.id", null] },
          name: { $ifNull: ["$admins.name", null] },
          email: { $ifNull: ["$admins.email", null] },
          phone: { $ifNull: ["$admins.phone", null] },
          photo: { $ifNull: ["$admins.photo", null] },
        },
      },
    ]);
  },
  async readAdmins3(store, p, ctx, now) {
    return store.read("admins", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { admins: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$admins.id", null] },
          password: { $ifNull: ["$admins.password", null] },
        },
      },
    ]);
  },
  async updateAdmins2(store, p, ctx, now) {
    return store.change(
      "admins",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { password: { $literal: p[0] } },
    );
  },
  async modelInfo1(store, p, ctx, now) {
    return model.fields(["students"]);
  },
  async readStudents1(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { students: "$$ROOT" } },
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
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $eq: [
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$students.created_at",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: now.slice(0, 10),
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                ],
                              },
                              {
                                $eq: [
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$students.created_at",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: now.slice(0, 10),
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                ],
                              },
                            ],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                students: { $first: "$students" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalStudents: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          newStudentsThisMonth: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readRooms1(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { r: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { room_allocation: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$room_allocation.status", "Allocated"] } } },
            {
              $group: {
                _id: ["$room_allocation.room_id"],
                total0: { $sum: 1 },
                room_allocation: { $first: "$room_allocation" },
              },
            },
            {
              $replaceWith: {
                room_id: { $ifNull: ["$room_allocation.room_id", null] },
                active_beds: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
              },
            },
            { $match: { $expr: { $eq: ["$room_id", "$$parent.r.id"] } } },
          ],
          as: "ra_counts",
        },
      },
      { $unwind: { path: "$ra_counts", preserveNullAndEmptyArrays: true } },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$r.id", null] }, null] }, 1, 0] } },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$r.status", "Maintenance"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$r.status", null] }, null] },
                                  { $ne: [{ $ifNull: ["Maintenance", null] }, null] },
                                  { $ne: ["$r.status", "Maintenance"] },
                                ],
                              },
                              {
                                $or: [
                                  {
                                    $and: [
                                      {
                                        $ne: [
                                          { $ifNull: [{ $ifNull: ["$ra_counts.active_beds", 0] }, null] },
                                          null,
                                        ],
                                      },
                                      { $ne: [{ $ifNull: [0, null] }, null] },
                                      { $gt: [{ $ifNull: ["$ra_counts.active_beds", 0] }, 0] },
                                    ],
                                  },
                                  { $eq: ["$r.status", "Occupied"] },
                                ],
                              },
                            ],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $and: [
                                  {
                                    $and: [
                                      { $ne: [{ $ifNull: ["$r.status", null] }, null] },
                                      { $ne: [{ $ifNull: ["Maintenance", null] }, null] },
                                      { $ne: ["$r.status", "Maintenance"] },
                                    ],
                                  },
                                  { $eq: [{ $ifNull: ["$ra_counts.active_beds", 0] }, 0] },
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$r.status", null] }, null] },
                                  { $ne: [{ $ifNull: ["Occupied", null] }, null] },
                                  { $ne: ["$r.status", "Occupied"] },
                                ],
                              },
                            ],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total4: { $sum: "$r.total_beds" },
                total5: { $sum: { $ifNull: ["$ra_counts.active_beds", 0] } },
                r: { $first: "$r" },
                ra_counts: { $first: "$ra_counts" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalRooms: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          maintenanceRooms: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          occupiedRooms: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          vacantRooms: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          totalBeds: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          allocatedBeds: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeePayments1(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$status", "Success"] } } },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: "$fee_payments.amount" },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $eq: [
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$fee_payments.payment_date",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: now.slice(0, 10),
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                ],
                              },
                              {
                                $eq: [
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$fee_payments.payment_date",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: now.slice(0, 10),
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                ],
                              },
                            ],
                          },
                          then: "$fee_payments.amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $eq: [
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$fee_payments.payment_date",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $year: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: {
                                                  $dateToString: {
                                                    format: "%Y-%m-%d %H:%M:%S",
                                                    date: {
                                                      $dateSubtract: {
                                                        startDate: {
                                                          $convert: {
                                                            input: now.slice(0, 10),
                                                            to: "date",
                                                            onError: null,
                                                            onNull: null,
                                                          },
                                                        },
                                                        unit: "month",
                                                        amount: 1,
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
                                        to: "date",
                                        onError: null,
                                        onNull: null,
                                      },
                                    },
                                  },
                                ],
                              },
                              {
                                $eq: [
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: "$fee_payments.payment_date",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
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
                                  },
                                  {
                                    $month: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d",
                                            date: {
                                              $convert: {
                                                input: {
                                                  $dateToString: {
                                                    format: "%Y-%m-%d %H:%M:%S",
                                                    date: {
                                                      $dateSubtract: {
                                                        startDate: {
                                                          $convert: {
                                                            input: now.slice(0, 10),
                                                            to: "date",
                                                            onError: null,
                                                            onNull: null,
                                                          },
                                                        },
                                                        unit: "month",
                                                        amount: 1,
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
                                        to: "date",
                                        onError: null,
                                        onNull: null,
                                      },
                                    },
                                  },
                                ],
                              },
                            ],
                          },
                          then: "$fee_payments.amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                fee_payments: { $first: "$fee_payments" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          collectedFees: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] },
          currentMonthCollected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          previousMonthCollected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeeInvoices1(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$status", "Cancelled"] },
            ],
          },
        },
      },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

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
                        {
                          case: {
                            $and: [
                              {
                                $in: [
                                  "$fee_invoices.status",
                                  ["Unpaid", "Pending", "Partially Paid", "Overdue"],
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$fee_invoices.balance_amount", null] }, null] },
                                  { $ne: [{ $ifNull: [0, null] }, null] },
                                  { $gt: ["$fee_invoices.balance_amount", 0] },
                                ],
                              },
                            ],
                          },
                          then: "$fee_invoices.balance_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total1: {
                  $sum: {
                    $cond: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $switch: {
                                  branches: [
                                    {
                                      case: {
                                        $and: [
                                          {
                                            $in: [
                                              "$fee_invoices.status",
                                              ["Unpaid", "Pending", "Partially Paid", "Overdue"],
                                            ],
                                          },
                                          {
                                            $and: [
                                              {
                                                $ne: [
                                                  { $ifNull: ["$fee_invoices.balance_amount", null] },
                                                  null,
                                                ],
                                              },
                                              { $ne: [{ $ifNull: [0, null] }, null] },
                                              { $gt: ["$fee_invoices.balance_amount", 0] },
                                            ],
                                          },
                                        ],
                                      },
                                      then: 1,
                                    },
                                  ],
                                  default: null,
                                },
                              },
                              null,
                            ],
                          },
                          null,
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
                fee_invoices: { $first: "$fee_invoices" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          pendingFees: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] },
          pendingInvoices: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeePayments2(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$status", "Success"] } } },
      { $replaceWith: { fp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.invoice_id"] } } }],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$fp.payment_date", order1: "$fp.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fp.id", null] },
          amount: { $ifNull: ["$fp.amount", null] },
          timestamp: { $ifNull: ["$fp.payment_date", null] },
          receipt_no: { $ifNull: ["$fp.receipt_no", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          student_id: { $ifNull: ["$s.id", null] },
          student_name: { $ifNull: ["$s.name", null] },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          invoice_no: { $ifNull: [{ $ifNull: ["$fi.invoice_no", "$fi.invoice_number"] }, null] },
        },
      },
    ]);
  },
  async readRooms2(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { rooms: "$$ROOT" } },
      { $set: { order0: "$rooms.created_at", order1: "$rooms.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rooms.id", null] },
          room_no: { $ifNull: ["$rooms.room_no", null] },
          block: { $ifNull: ["$rooms.block", null] },
          hostel: { $ifNull: ["$rooms.hostel", null] },
          total_beds: { $ifNull: ["$rooms.total_beds", null] },
          timestamp: { $ifNull: ["$rooms.created_at", null] },
        },
      },
    ]);
  },
  async readRoomAllocation1(store, p, ctx, now) {
    return store.read("room_allocation", [
      { $match: { $expr: { $eq: ["$status", "Allocated"] } } },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.room_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $set: { order0: "$ra.created_at", order1: "$ra.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          status: { $ifNull: ["$ra.status", null] },
          timestamp: { $ifNull: ["$ra.created_at", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          student_id: { $ifNull: ["$s.id", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async readAnnouncements10(store, p, ctx, now) {
    return store.read("announcements", [
      { $replaceWith: { announcements: "$$ROOT" } },
      { $set: { order0: "$announcements.announcement_date", order1: "$announcements.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$announcements.id", null] },
          title: { $ifNull: ["$announcements.title", null] },
          timestamp: { $ifNull: ["$announcements.announcement_date", null] },
        },
      },
    ]);
  },
  async readFeeInvoices2(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$status", "Cancelled"] },
            ],
          },
        },
      },
      { $replaceWith: { fi: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fi.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$fi.created_at", order1: "$fi.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fi.id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fi.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$fi.total_amount", null] },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          timestamp: { $ifNull: ["$fi.created_at", null] },
          student_id: { $ifNull: ["$s.id", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async readComplaints4(store, p, ctx, now) {
    return store.read("complaints", [
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$c.created_at", order1: "$c.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          subject: { $ifNull: ["$c.subject", null] },
          category: { $ifNull: ["$c.category", null] },
          timestamp: { $ifNull: ["$c.created_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async readGatePass1(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $replaceWith: { gp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.gp.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$gp.created_at", order1: "$gp.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$gp.id", null] },
          destination: { $ifNull: ["$gp.destination", null] },
          status: { $ifNull: ["$gp.rector", null] },
          timestamp: { $ifNull: ["$gp.created_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async readStaff1(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $not: [{ $eq: [{ $ifNull: ["$created_at", null] }, null] }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $set: { order0: "$staff.created_at", order1: "$staff.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          staff_id: { $ifNull: ["$staff.staff_id", null] },
          name: { $ifNull: ["$staff.name", null] },
          role: { $ifNull: ["$staff.role", null] },
          timestamp: { $ifNull: ["$staff.created_at", null] },
        },
      },
    ]);
  },
  async readStudents2(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $not: [{ $eq: [{ $ifNull: ["$created_at", null] }, null] }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $set: { order0: "$students.created_at", order1: "$students.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 25 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          registration_number: { $ifNull: [null, null] },
          timestamp: { $ifNull: ["$students.created_at", null] },
        },
      },
    ]);
  },
  async readHostelCancellationActivityLogs2(store, p, ctx, now) {
    return store.read("hostel_cancellation_activity_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.cancellation_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.r.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$l.id" } },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          title: { $ifNull: ["$l.title", null] },
          description: { $ifNull: ["$l.description", null] },
          status_badge: { $ifNull: ["$l.status_badge", null] },
          timestamp: { $ifNull: ["$l.created_at", null] },
          cancellation_code: { $ifNull: ["$r.cancellation_code", null] },
          student_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async readSalary1(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$payment_status", "paid"] } } },
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.s.person_type", "staff"] },
                    { $eq: ["$$parent.s.person_id", "$id"] },
                  ],
                },
              },
            },
          ],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.s.person_type", "rector"] },
                    { $eq: ["$$parent.s.person_id", "$id"] },
                  ],
                },
              },
            },
          ],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },

      { $set: { order0: { $ifNull: ["$s.paid_at", "$s.payment_date"] }, order1: "$s.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          late_compensation: { $ifNull: ["$s.late_compensation", null] },
          total_payable: { $ifNull: ["$s.total_payable", null] },
          receipt_number: { $ifNull: ["$s.receipt_number", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          timestamp: { $ifNull: [{ $ifNull: ["$s.paid_at", "$s.payment_date"] }, null] },
          person_name: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.name" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.name" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          person_code: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.staff_id" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.rector_id" },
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
