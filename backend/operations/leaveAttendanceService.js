const { number } = require("../config/model");
module.exports = {
  async createEmployeeLeavePolicies1(store, p, ctx, now) {
    return store.add("employee_leave_policies", [{ id: 1 }], "ignore", []);
  },
  async readEmployeeLeavePolicies1(store, p, ctx, now) {
    return store.read("employee_leave_policies", [
      { $match: { $expr: { $eq: ["$id", 1] } } },
      { $replaceWith: { employee_leave_policies: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$employee_leave_policies", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readEmployeeSchedules2(store, p, ctx, now) {
    return store.read("employee_schedules", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$person_type", { $literal: p[0] }] },
              { $eq: ["$person_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { employee_schedules: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$employee_schedules", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readEmployeeHolidays2(store, p, ctx, now) {
    return store.read("employee_holidays", [
      {
        $match: {
          $expr: {
            $and: [
              { $gte: ["$holiday_date", { $literal: p[0] }] },
              { $lte: ["$holiday_date", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { employee_holidays: "$$ROOT" } },

      {
        $replaceWith: {
          hd: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: {
                      input: "$employee_holidays.holiday_date",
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
          title: { $ifNull: ["$employee_holidays.title", null] },
        },
      },
    ]);
  },
  async createEmployeeLeaveBalances1(store, p, ctx, now) {
    return store.add(
      "employee_leave_balances",
      [
        {
          person_type: p[0],
          person_id: number(p[1]),
          leave_year: number(p[2]),
          casual_allocated: p[3],
          sick_allocated: p[4],
        },
      ],
      "ignore",
      [],
    );
  },
  async readEmployeeLeaveBalances1(store, p, ctx, now) {
    return store.read("employee_leave_balances", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$person_type", { $literal: p[0] }] },
                  { $eq: ["$person_id", { $literal: number(p[1]) }] },
                ],
              },
              { $eq: ["$leave_year", { $literal: number(p[2]) }] },
            ],
          },
        },
      },
      { $replaceWith: { employee_leave_balances: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$employee_leave_balances", {}] } },
      { $unset: "_id" },
    ]);
  },
  async createSalaryNotifications3(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          person_id: number(p[0]),
          person_type: p[1],
          salary_id: null,
          notification_type: p[2],
          title: p[3],
          message: p[4],
          link: p[5],
          period_key: p[6],
        },
      ],
      "ignore",
      [],
    );
  },
  async readSalary22(store, p, ctx, now) {
    return store.read("salary", [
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
                          { $eq: ["$person_type", { $literal: p[0] }] },
                          { $eq: ["$person_id", { $literal: number(p[1]) }] },
                        ],
                      },
                      { $eq: ["$salary_month", { $literal: number(p[2]) }] },
                    ],
                  },
                  { $eq: ["$salary_year", { $literal: number(p[3]) }] },
                ],
              },
              { $eq: [{ $ifNull: ["$is_archived", 0] }, 0] },
            ],
          },
        },
      },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$salary", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readStaffAttendance11(store, p, ctx, now) {
    return store.read("staff_attendance", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$person_type", { $literal: p[0] }] },
                  { $eq: ["$staff_id", { $literal: number(p[1]) }] },
                ],
              },
              {
                $and: [
                  { $gte: ["$attendance_date", { $literal: p[2] }] },
                  { $lte: ["$attendance_date", { $literal: p[3] }] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      {
        $replaceWith: {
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
          verification_status: { $ifNull: ["$staff_attendance.verification_status", null] },
          leave_request_id: { $ifNull: ["$staff_attendance.leave_request_id", null] },
          leave_is_paid: { $ifNull: ["$staff_attendance.leave_is_paid", null] },
        },
      },
    ]);
  },
  async updateSalary8(store, p, ctx, now) {
    return store.change(
      "salary",
      { $and: [{ $eq: ["$id", { $literal: number(p[11]) }] }, { $eq: ["$payment_status", "pending"] }] },
      {
        scheduled_working_days: { $literal: p[0] },
        present_days: { $literal: p[1] },
        paid_leave_days: { $literal: p[2] },
        unpaid_leave_days: { $literal: p[3] },
        absent_days: { $literal: p[4] },
        half_day_deductions: { $literal: p[5] },
        per_day_salary: { $literal: number(p[6]) },
        attendance_deduction: { $literal: p[7] },
        overdue_days: { $literal: number(p[8]) },
        late_compensation: { $literal: p[9] },
        total_payable: { $literal: p[10] },
      },
    );
  },
};
