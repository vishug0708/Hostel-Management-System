const { number } = require("../config/model");
module.exports = {
  async readRectors12(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async readSalary8(store, p, ctx, now) {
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
                      { $eq: ["$person_type", "rector"] },
                    ],
                  },
                  { $eq: [{ $ifNull: ["$is_archived", 0] }, 0] },
                ],
              },
              {
                $not: [
                  {
                    $and: [
                      { $eq: ["$payment_status", "pending"] },
                      {
                        $and: [
                          { $ne: [{ $ifNull: [{ $ifNull: ["$monthly_salary", 0] }, null] }, null] },
                          { $ne: [{ $ifNull: [0, null] }, null] },
                          { $lte: [{ $ifNull: ["$monthly_salary", 0] }, 0] },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.s.person_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },

      { $set: { order0: "$s.salary_year", order1: "$s.salary_month", order2: "$s.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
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
          person_name: { $ifNull: ["$r.name", null] },
          person_code: { $ifNull: ["$r.rector_id", null] },
          person_role: { $ifNull: ["Rector", null] },
        },
      },
    ]);
  },
  async readSalaryNotifications2(store, p, ctx, now) {
    return store.read("salary_notifications", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$person_id", { $literal: number(p[0]) }] }, { $eq: ["$person_type", "rector"] }],
          },
        },
      },
      { $replaceWith: { salary_notifications: "$$ROOT" } },

      { $set: { order0: "$salary_notifications.created_at", order1: "$salary_notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_notifications.id", null] },
          salary_id: { $ifNull: ["$salary_notifications.salary_id", null] },
          notification_type: { $ifNull: ["$salary_notifications.notification_type", null] },
          title: { $ifNull: ["$salary_notifications.title", null] },
          message: { $ifNull: ["$salary_notifications.message", null] },
          link: { $ifNull: ["$salary_notifications.link", null] },
          is_read: { $ifNull: ["$salary_notifications.is_read", null] },
          created_at: { $ifNull: ["$salary_notifications.created_at", null] },
        },
      },
    ]);
  },
};
