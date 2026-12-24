const { number, criteria } = require("../config/model");
module.exports = {
  async readStaff11(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          staff_id: { $ifNull: ["$staff.staff_id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          mobile: { $ifNull: ["$staff.mobile", null] },
          status: { $ifNull: ["$staff.status", null] },
          salary: { $ifNull: ["$staff.salary", null] },
        },
      },
    ]);
  },
  async readRectors14(store, p, ctx, now) {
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
          salary: { $ifNull: ["$rectors.salary", null] },
        },
      },
    ]);
  },
  async readSalary9(store, p, ctx, now) {
    return store.read("salary", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$person_id", { $literal: number(p[0]) }] },
                      { $eq: ["$person_type", { $literal: p[1] }] },
                    ],
                  },
                  { $eq: ["$salary_month", { $literal: number(p[2]) }] },
                ],
              },
              { $eq: ["$salary_year", { $literal: number(p[3]) }] },
            ],
          },
        },
      },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$salary.id", null] } } },
    ]);
  },
  async createSalary1(store, p, ctx, now) {
    return store.add(
      "salary",
      [
        {
          person_id: number(p[0]),
          person_type: p[1],
          salary_month: number(p[2]),
          salary_year: number(p[3]),
          monthly_salary: number(p[4]),
          payment_status: "pending",
          remarks: p[5],
        },
      ],
      "insert",
      [],
    );
  },
  async createSalaryNotifications1(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          salary_id: number(p[0]),
          person_id: number(p[1]),
          person_type: p[2],
          notification_type: "due",
          title: p[3],
          message: p[4],
        },
      ],
      "ignore",
      ["id"],
    );
  },
  async readSalary10(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        person_type: [1, (args) => ({ $eq: ["$s.person_type", { $literal: args[0] }] })],
        payment_status: [1, (args) => ({ $eq: ["$s.payment_status", { $literal: args[0] }] })],
        salary_month: [1, (args) => ({ $eq: ["$s.salary_month", { $literal: number(args[0]) }] })],
        salary_year: [1, (args) => ({ $eq: ["$s.salary_year", { $literal: number(args[0]) }] })],
      },
      false,
    );
    return store.read("salary", [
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
      { $match: { $expr: { $and: [{ $eq: [1, 1] }, filters] } } },
      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$s.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          razorpay_payout_id: { $ifNull: ["$s.razorpay_payout_id", null] },
          razorpay_status: { $ifNull: ["$s.razorpay_status", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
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
  async readSalary11(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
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

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$s",
            {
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
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readSalary12(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$salary", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateSalary7(store, p, ctx, now) {
    return store.change(
      "salary",
      { $eq: ["$id", { $literal: number(p[6]) }] },
      {
        payment_status: "paid",
        payment_date: { $literal: p[0] },
        payment_method: { $literal: p[1] },
        transaction_reference: { $literal: p[2] },
        razorpay_payout_id: { $literal: p[3] },
        razorpay_status: { $literal: p[4] },
        remarks: { $literal: p[5] },
      },
    );
  },
  async createSalaryNotifications2(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          salary_id: number(p[0]),
          person_id: number(p[1]),
          person_type: p[2],
          notification_type: "paid",
          title: p[3],
          message: p[4],
        },
      ],
      "ignore",
      ["id"],
    );
  },
  async readSalary13(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$salary", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readSalary14(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$salary.id", null] } } },
    ]);
  },
  async removeSalary1(store, p, ctx, now) {
    return store.remove("salary", { $eq: ["$id", { $literal: number(p[0]) }] });
  },
  async readSalary15(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        salary_month_560: [1, (args) => ({ $eq: ["$s.salary_month", { $literal: number(args[0]) }] })],
        salary_year_565: [1, (args) => ({ $eq: ["$s.salary_year", { $literal: number(args[0]) }] })],
        payment_status_570: [1, (args) => ({ $eq: ["$s.payment_status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("salary", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.s.person_id", "$id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: false } },
      { $match: { $expr: { $and: [{ $eq: ["$s.person_type", "staff"] }, filters] } } },
      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$st.name" } },
      { $sort: { order0: -1, order1: -1, order2: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          razorpay_payout_id: { $ifNull: ["$s.razorpay_payout_id", null] },
          razorpay_status: { $ifNull: ["$s.razorpay_status", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
          person_code: { $ifNull: ["$st.staff_id", null] },
          person_name: { $ifNull: ["$st.name", null] },
          email: { $ifNull: ["$st.email", null] },
          mobile: { $ifNull: ["$st.mobile", null] },
          person_status: { $ifNull: ["$st.status", null] },
        },
      },
    ]);
  },
  async readSalary16(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        salary_month_641: [1, (args) => ({ $eq: ["$s.salary_month", { $literal: number(args[0]) }] })],
        salary_year_646: [1, (args) => ({ $eq: ["$s.salary_year", { $literal: number(args[0]) }] })],
        payment_status_651: [1, (args) => ({ $eq: ["$s.payment_status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("salary", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.s.person_id", "$id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },
      { $match: { $expr: { $and: [{ $eq: ["$s.person_type", "rector"] }, filters] } } },
      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$r.name" } },
      { $sort: { order0: -1, order1: -1, order2: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          razorpay_payout_id: { $ifNull: ["$s.razorpay_payout_id", null] },
          razorpay_status: { $ifNull: ["$s.razorpay_status", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
          person_code: { $ifNull: ["$r.rector_id", null] },
          person_name: { $ifNull: ["$r.name", null] },
          email: { $ifNull: ["$r.email", null] },
          phone: { $ifNull: ["$r.phone", null] },
          person_status: { $ifNull: ["$r.status", null] },
        },
      },
    ]);
  },
  async readSalary17(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        person_type_737: [1, (args) => ({ $eq: ["$s.person_type", { $literal: args[0] }] })],
        salary_month_742: [1, (args) => ({ $eq: ["$s.salary_month", { $literal: number(args[0]) }] })],
        salary_year_747: [1, (args) => ({ $eq: ["$s.salary_year", { $literal: number(args[0]) }] })],
      },
      false,
    );
    return store.read("salary", [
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
      { $match: { $expr: { $and: [{ $eq: ["$s.payment_status", "pending"] }, filters] } } },
      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$s.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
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
        },
      },
    ]);
  },
  async readSalary18(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        person_type_837: [1, (args) => ({ $eq: ["$s.person_type", { $literal: args[0] }] })],
        salary_month_842: [1, (args) => ({ $eq: ["$s.salary_month", { $literal: number(args[0]) }] })],
        salary_year_847: [1, (args) => ({ $eq: ["$s.salary_year", { $literal: number(args[0]) }] })],
        payment_method: [1, (args) => ({ $eq: ["$s.payment_method", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("salary", [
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
      { $match: { $expr: { $and: [{ $eq: ["$s.payment_status", "paid"] }, filters] } } },
      { $set: { order0: "$s.payment_date", order1: "$s.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          razorpay_payout_id: { $ifNull: ["$s.razorpay_payout_id", null] },
          razorpay_status: { $ifNull: ["$s.razorpay_status", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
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
        },
      },
    ]);
  },
  async readSalary19(store, p, ctx, now) {
    return store.read("salary", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$salary_month", { $literal: number(p[0]) }] },
              { $eq: ["$salary_year", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { salary: "$$ROOT" } },

      {
        $group: {
          _id: ["$salary.person_type"],
          total0: { $sum: 1 },
          total1: { $sum: "$salary.monthly_salary" },
          total2: {
            $sum: {
              $switch: {
                branches: [
                  { case: { $eq: ["$salary.payment_status", "paid"] }, then: "$salary.monthly_salary" },
                ],
                default: 0,
              },
            },
          },
          total3: {
            $sum: {
              $switch: {
                branches: [
                  { case: { $eq: ["$salary.payment_status", "pending"] }, then: "$salary.monthly_salary" },
                ],
                default: 0,
              },
            },
          },
          salary: { $first: "$salary" },
        },
      },
      { $set: { order0: "$salary.person_type" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          person_type: { $ifNull: ["$salary.person_type", null] },
          total_records: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_salary: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] },
          total_paid: { $ifNull: [{ $ifNull: ["$total2", 0] }, null] },
          total_pending: { $ifNull: [{ $ifNull: ["$total3", 0] }, null] },
        },
      },
    ]);
  },
  async readSalary20(store, p, ctx, now) {
    return store.read("salary", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$salary_month", { $literal: number(p[0]) }] },
              { $eq: ["$salary_year", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { salary: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: { $sum: "$salary.monthly_salary" },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$salary.payment_status", "paid"] }, then: "$salary.monthly_salary" },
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
                          case: { $eq: ["$salary.payment_status", "pending"] },
                          then: "$salary.monthly_salary",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                salary: { $first: "$salary" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          total_records: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_salary: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] },
          total_paid: { $ifNull: [{ $ifNull: ["$total2", 0] }, null] },
          total_pending: { $ifNull: [{ $ifNull: ["$total3", 0] }, null] },
        },
      },
    ]);
  },
};
