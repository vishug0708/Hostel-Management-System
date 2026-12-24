const { number, criteria } = require("../config/model");
module.exports = {
  async readSalary2(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        is_archived: [0, (args) => ({ $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] })],
        person_type_staff_id_rector: [
          0,
          (args) => ({
            $or: [
              {
                $and: [
                  { $eq: ["$s.person_type", "staff"] },
                  { $not: [{ $eq: [{ $ifNull: ["$st.id", null] }, null] }] },
                ],
              },
              {
                $and: [
                  { $eq: ["$s.person_type", "rector"] },
                  { $not: [{ $eq: [{ $ifNull: ["$r.id", null] }, null] }] },
                ],
              },
            ],
          }),
        ],
        person_type: [1, (args) => ({ $eq: ["$s.person_type", { $literal: args[0] }] })],
        payment_status: [1, (args) => ({ $eq: ["$s.payment_status", { $literal: args[0] }] })],
        monthly_salary: [
          0,
          (args) => ({
            $and: [
              { $ne: [{ $ifNull: [{ $ifNull: ["$s.monthly_salary", 0] }, null] }, null] },
              { $ne: [{ $ifNull: [0, null] }, null] },
              { $gt: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
            ],
          }),
        ],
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
      { $match: { $expr: filters } },
      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$s.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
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
          email: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.email" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.email" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          person_photo: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.photo" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.photo" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          person_role: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: { $ifNull: ["$st.role", "Staff"] } },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "Rector" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          is_orphaned: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: {
                        $and: [
                          { $eq: ["$s.person_type", "staff"] },
                          { $eq: [{ $ifNull: ["$st.id", null] }, null] },
                        ],
                      },
                      then: 1,
                    },
                    {
                      case: {
                        $and: [
                          { $eq: ["$s.person_type", "rector"] },
                          { $eq: [{ $ifNull: ["$r.id", null] }, null] },
                        ],
                      },
                      then: 1,
                    },
                  ],
                  default: 0,
                },
              },
              null,
            ],
          },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          scheduled_working_days: { $ifNull: ["$s.scheduled_working_days", null] },
          present_days: { $ifNull: ["$s.present_days", null] },
          paid_leave_days: { $ifNull: ["$s.paid_leave_days", null] },
          unpaid_leave_days: { $ifNull: ["$s.unpaid_leave_days", null] },
          absent_days: { $ifNull: ["$s.absent_days", null] },
          half_day_deductions: { $ifNull: ["$s.half_day_deductions", null] },
          per_day_salary: { $ifNull: ["$s.per_day_salary", null] },
          attendance_deduction: { $ifNull: ["$s.attendance_deduction", null] },
          overdue_days: { $ifNull: ["$s.overdue_days", null] },
          late_compensation: { $ifNull: ["$s.late_compensation", null] },
          total_payable: { $ifNull: ["$s.total_payable", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          paid_at: { $ifNull: ["$s.paid_at", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          receipt_number: { $ifNull: ["$s.receipt_number", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
        },
      },
    ]);
  },
  async readSalary3(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: [{ $ifNull: ["$is_archived", 0] }, 1] } } },
      { $replaceWith: { salary: "$$ROOT" } },

      { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, salary: { $first: "$salary" } } }] } },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { cnt: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readSalary4(store, p, ctx, now) {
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
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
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
          email: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.email" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.email" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          person_photo: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.photo" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.photo" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          person_role: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: { $ifNull: ["$st.role", "Staff"] } },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "Rector" },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          is_orphaned: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: {
                        $and: [
                          { $eq: ["$s.person_type", "staff"] },
                          { $eq: [{ $ifNull: ["$st.id", null] }, null] },
                        ],
                      },
                      then: 1,
                    },
                    {
                      case: {
                        $and: [
                          { $eq: ["$s.person_type", "rector"] },
                          { $eq: [{ $ifNull: ["$r.id", null] }, null] },
                        ],
                      },
                      then: 1,
                    },
                  ],
                  default: 0,
                },
              },
              null,
            ],
          },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          scheduled_working_days: { $ifNull: ["$s.scheduled_working_days", null] },
          present_days: { $ifNull: ["$s.present_days", null] },
          paid_leave_days: { $ifNull: ["$s.paid_leave_days", null] },
          unpaid_leave_days: { $ifNull: ["$s.unpaid_leave_days", null] },
          absent_days: { $ifNull: ["$s.absent_days", null] },
          half_day_deductions: { $ifNull: ["$s.half_day_deductions", null] },
          per_day_salary: { $ifNull: ["$s.per_day_salary", null] },
          attendance_deduction: { $ifNull: ["$s.attendance_deduction", null] },
          overdue_days: { $ifNull: ["$s.overdue_days", null] },
          late_compensation: { $ifNull: ["$s.late_compensation", null] },
          total_payable: { $ifNull: ["$s.total_payable", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          payment_date: { $ifNull: ["$s.payment_date", null] },
          paid_at: { $ifNull: ["$s.paid_at", null] },
          payment_method: { $ifNull: ["$s.payment_method", null] },
          transaction_reference: { $ifNull: ["$s.transaction_reference", null] },
          receipt_number: { $ifNull: ["$s.receipt_number", null] },
          remarks: { $ifNull: ["$s.remarks", null] },
          created_at: { $ifNull: ["$s.created_at", null] },
        },
      },
    ]);
  },
  async readSalary5(store, p, ctx, now) {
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

      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          attendance_deduction: { $ifNull: ["$s.attendance_deduction", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          resolved_pk: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.id" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.id" },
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
  async updateSalary1(store, p, ctx, now) {
    return store.change(
      "salary",
      { $and: [{ $eq: ["$id", { $literal: number(p[7]) }] }, { $eq: ["$payment_status", "pending"] }] },
      {
        payment_status: "paid",
        payment_date: { $literal: p[0] },
        paid_at: now,
        overdue_days: { $literal: number(p[1]) },
        late_compensation: { $literal: p[2] },
        total_payable: { $literal: p[3] },
        payment_method: "Simulated Payment",
        transaction_reference: { $literal: p[4] },
        receipt_number: { $literal: p[5] },
        remarks: { $literal: p[6] },
      },
    );
  },
  async readSalaryNotifications1(store, p, ctx, now) {
    return store.read("salary_notifications", [
      { $match: { $expr: { $eq: ["$person_type", "admin"] } } },
      { $replaceWith: { salary_notifications: "$$ROOT" } },

      { $set: { order0: "$salary_notifications.created_at", order1: "$salary_notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_notifications.id", null] },
          notification_type: { $ifNull: ["$salary_notifications.notification_type", null] },
          title: { $ifNull: ["$salary_notifications.title", null] },
          message: { $ifNull: ["$salary_notifications.message", null] },
          link: { $ifNull: ["$salary_notifications.link", null] },
          period_key: { $ifNull: ["$salary_notifications.period_key", null] },
          is_read: { $ifNull: ["$salary_notifications.is_read", null] },
          created_at: { $ifNull: ["$salary_notifications.created_at", null] },
        },
      },
    ]);
  },
  async updateSalaryNotifications1(store, p, ctx, now) {
    return store.change(
      "salary_notifications",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$person_type", "admin"] }] },
      { is_read: 1 },
    );
  },
  async readSalary6(store, p, ctx, now) {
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

      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          person_id: { $ifNull: ["$s.person_id", null] },
          person_type: { $ifNull: ["$s.person_type", null] },
          salary_month: { $ifNull: ["$s.salary_month", null] },
          salary_year: { $ifNull: ["$s.salary_year", null] },
          monthly_salary: { $ifNull: ["$s.monthly_salary", null] },
          attendance_deduction: { $ifNull: ["$s.attendance_deduction", null] },
          payment_status: { $ifNull: ["$s.payment_status", null] },
          resolved_pk: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    { case: { $eq: ["$s.person_type", "staff"] }, then: "$st.id" },
                    { case: { $eq: ["$s.person_type", "rector"] }, then: "$r.id" },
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
  async updateSalary2(store, p, ctx, now) {
    return store.change(
      "salary",
      { $and: [{ $eq: ["$id", { $literal: number(p[7]) }] }, { $eq: ["$payment_status", "pending"] }] },
      {
        payment_status: "paid",
        payment_date: { $literal: p[0] },
        paid_at: now,
        overdue_days: { $literal: number(p[1]) },
        late_compensation: { $literal: p[2] },
        total_payable: { $literal: p[3] },
        payment_method: "Simulated Payment",
        transaction_reference: { $literal: p[4] },
        receipt_number: { $literal: p[5] },
        razorpay_payout_id: { $literal: p[6] },
        razorpay_status: "processed",
        remarks: "Razorpay Test Checkout (Simulated Payment)",
      },
    );
  },
};
