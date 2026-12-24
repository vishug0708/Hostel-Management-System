const { number, criteria } = require("../config/model");
module.exports = {
  async readRectors5(store, p, ctx, now) {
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
          photo: { $ifNull: ["$rectors.photo", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async readStaff7(store, p, ctx, now) {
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
          photo: { $ifNull: ["$staff.photo", null] },
          role: { $ifNull: ["$staff.role", null] },
          status: { $ifNull: ["$staff.status", null] },
        },
      },
    ]);
  },
  async readEmployeeLeaveRequests1(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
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
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      { $set: { order0: "$employee_leave_requests.created_at", order1: "$employee_leave_requests.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$employee_leave_requests.id", null] },
          person_type: { $ifNull: ["$employee_leave_requests.person_type", null] },
          person_id: { $ifNull: ["$employee_leave_requests.person_id", null] },
          leave_type: { $ifNull: ["$employee_leave_requests.leave_type", null] },
          from_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: {
                      input: "$employee_leave_requests.from_date",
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
          to_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: {
                      input: "$employee_leave_requests.to_date",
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
          day_mode: { $ifNull: ["$employee_leave_requests.day_mode", null] },
          half_day_portion: { $ifNull: ["$employee_leave_requests.half_day_portion", null] },
          total_days: { $ifNull: ["$employee_leave_requests.total_days", null] },
          paid_days: { $ifNull: ["$employee_leave_requests.paid_days", null] },
          unpaid_days: { $ifNull: ["$employee_leave_requests.unpaid_days", null] },
          is_paid: { $ifNull: ["$employee_leave_requests.is_paid", null] },
          reason: { $ifNull: ["$employee_leave_requests.reason", null] },
          document_path: { $ifNull: ["$employee_leave_requests.document_path", null] },
          status: { $ifNull: ["$employee_leave_requests.status", null] },
          admin_decision_reason: { $ifNull: ["$employee_leave_requests.admin_decision_reason", null] },
          policy_override_reason: { $ifNull: ["$employee_leave_requests.policy_override_reason", null] },
          reviewed_at: { $ifNull: ["$employee_leave_requests.reviewed_at", null] },
          cancelled_at: { $ifNull: ["$employee_leave_requests.cancelled_at", null] },
          created_at: { $ifNull: ["$employee_leave_requests.created_at", null] },
        },
      },
    ]);
  },
  async readEmployeeLeaveRequests2(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$person_type", { $literal: p[0] }] },
                      { $eq: ["$person_id", { $literal: number(p[1]) }] },
                    ],
                  },
                  { $in: ["$status", ["Pending", "Approved"]] },
                ],
              },
              {
                $not: [
                  {
                    $or: [
                      {
                        $and: [
                          { $ne: [{ $ifNull: ["$to_date", null] }, null] },
                          { $ne: [{ $ifNull: [{ $literal: p[2] }, null] }, null] },
                          { $lt: ["$to_date", { $literal: p[2] }] },
                        ],
                      },
                      {
                        $and: [
                          { $ne: [{ $ifNull: ["$from_date", null] }, null] },
                          { $ne: [{ $ifNull: [{ $literal: p[3] }, null] }, null] },
                          { $gt: ["$from_date", { $literal: p[3] }] },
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
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$employee_leave_requests.id", null] },
          status: { $ifNull: ["$employee_leave_requests.status", null] },
        },
      },
    ]);
  },
  async createEmployeeLeaveRequests1(store, p, ctx, now) {
    return store.add(
      "employee_leave_requests",
      [
        {
          person_type: p[0],
          person_id: number(p[1]),
          leave_type: p[2],
          from_date: p[3],
          to_date: p[4],
          day_mode: p[5],
          half_day_portion: p[6],
          total_days: p[7],
          paid_days: 0,
          unpaid_days: 0,
          is_paid: 0,
          reason: p[8],
          document_path: p[9],
          status: "Pending",
        },
      ],
      "insert",
      [],
    );
  },
  async readEmployeeLeaveRequests3(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$id", { $literal: number(p[0]) }] },
                  { $eq: ["$person_type", { $literal: p[1] }] },
                ],
              },
              { $eq: ["$person_id", { $literal: number(p[2]) }] },
            ],
          },
        },
      },
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$employee_leave_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateEmployeeLeaveRequests1(store, p, ctx, now) {
    return store.change(
      "employee_leave_requests",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Pending"] }] },
      { status: "Cancelled", cancelled_at: now },
    );
  },
  async readStaffAttendance1(store, p, ctx, now) {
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
              { $eq: ["$attendance_date", { $literal: p[2] }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff_attendance.id", null] },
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
          working_minutes: { $ifNull: ["$staff_attendance.working_minutes", null] },
          verification_status: { $ifNull: ["$staff_attendance.verification_status", null] },
          remarks: { $ifNull: ["$staff_attendance.remarks", null] },
          leave_request_id: { $ifNull: ["$staff_attendance.leave_request_id", null] },
          leave_day_portion: { $ifNull: ["$staff_attendance.leave_day_portion", null] },
          leave_is_paid: { $ifNull: ["$staff_attendance.leave_is_paid", null] },
        },
      },
    ]);
  },
  async readStaffAttendance2(store, p, ctx, now) {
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
      {
        $replaceWith: {
          id: { $ifNull: ["$staff_attendance.id", null] },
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
          shift_name: { $ifNull: ["$staff_attendance.shift_name", null] },
          is_overnight: { $ifNull: ["$staff_attendance.is_overnight", null] },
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
          working_minutes: { $ifNull: ["$staff_attendance.working_minutes", null] },
          verification_status: { $ifNull: ["$staff_attendance.verification_status", null] },
          correction_reason: { $ifNull: ["$staff_attendance.correction_reason", null] },
          remarks: { $ifNull: ["$staff_attendance.remarks", null] },
          leave_request_id: { $ifNull: ["$staff_attendance.leave_request_id", null] },
          leave_day_portion: { $ifNull: ["$staff_attendance.leave_day_portion", null] },
          leave_is_paid: { $ifNull: ["$staff_attendance.leave_is_paid", null] },
        },
      },
    ]);
  },
  async readStaffAttendance3(store, p, ctx, now) {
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
              { $eq: ["$attendance_date", { $literal: p[2] }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$staff_attendance", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateStaffAttendance1(store, p, ctx, now) {
    return store.change(
      "staff_attendance",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        status: { $literal: p[0] },
        check_in_time: { $literal: p[1] },
        shift_name: { $literal: p[2] },
        is_overnight: { $literal: number(p[3]) },
        verification_status: "unverified",
      },
    );
  },
  async createStaffAttendance1(store, p, ctx, now) {
    return store.add(
      "staff_attendance",
      [
        {
          person_type: p[0],
          staff_id: number(p[1]),
          attendance_date: p[2],
          status: p[3],
          shift_name: p[4],
          is_overnight: number(p[5]),
          check_in_time: p[6],
          verification_status: "unverified",
          remarks: "Self check-in",
        },
      ],
      "insert",
      [],
    );
  },
  async readStaffAttendance4(store, p, ctx, now) {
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
              { $eq: ["$attendance_date", { $literal: p[2] }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$staff_attendance", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateStaffAttendance2(store, p, ctx, now) {
    return store.change(
      "staff_attendance",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { check_out_time: { $literal: p[0] }, working_minutes: { $literal: number(p[1]) } },
    );
  },
  async readEmployeeLeaveRequests4(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        all: [0, (args) => ({ $eq: [1, 1] })],
        person_type: [1, (args) => ({ $eq: ["$lr.person_type", { $literal: args[0] }] })],
        status: [1, (args) => ({ $eq: ["$lr.status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("employee_leave_requests", [
      { $replaceWith: { lr: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.lr.person_type", "staff"] },
                    { $eq: ["$$parent.lr.person_id", "$id"] },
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
                    { $eq: ["$$parent.lr.person_type", "rector"] },
                    { $eq: ["$$parent.lr.person_id", "$id"] },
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
      {
        $set: {
          order0: { $indexOfArray: [["Pending", "Approved", "Rejected", "Cancelled"], "$lr.status"] },
          order1: "$lr.created_at",
          order2: "$lr.id",
        },
      },
      { $sort: { order0: 1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          $mergeObjects: [
            "$lr",
            {
              from_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$lr.from_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              to_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$lr.to_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              person_name: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.name" }],
                      default: "$r.name",
                    },
                  },
                  null,
                ],
              },
              person_code: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.staff_id" }],
                      default: "$r.rector_id",
                    },
                  },
                  null,
                ],
              },
              person_photo: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.photo" }],
                      default: "$r.photo",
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
                        {
                          case: { $eq: ["$lr.person_type", "staff"] },
                          then: { $ifNull: ["$st.role", "Staff"] },
                        },
                      ],
                      default: "Rector",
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
  async readEmployeeLeaveRequests5(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { lr: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.lr.person_type", "staff"] },
                    { $eq: ["$$parent.lr.person_id", "$id"] },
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
                    { $eq: ["$$parent.lr.person_type", "rector"] },
                    { $eq: ["$$parent.lr.person_id", "$id"] },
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
            "$lr",
            {
              from_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$lr.from_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              to_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$lr.to_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              person_name: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.name" }],
                      default: "$r.name",
                    },
                  },
                  null,
                ],
              },
              person_code: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.staff_id" }],
                      default: "$r.rector_id",
                    },
                  },
                  null,
                ],
              },
              person_photo: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.photo" }],
                      default: "$r.photo",
                    },
                  },
                  null,
                ],
              },
              email: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$lr.person_type", "staff"] }, then: "$st.email" }],
                      default: "$r.email",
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
                        {
                          case: { $eq: ["$lr.person_type", "staff"] },
                          then: { $ifNull: ["$st.role", "Staff"] },
                        },
                      ],
                      default: "Rector",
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
  async readStaffAttendance5(store, p, ctx, now) {
    return store.read("staff_attendance", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$person_type", { $literal: p[0] }] },
              { $eq: ["$staff_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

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
        },
      },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff_attendance.id", null] },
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
          verification_status: { $ifNull: ["$staff_attendance.verification_status", null] },
        },
      },
    ]);
  },
  async readEmployeeLeaveRequests6(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      {
        $replaceWith: {
          $mergeObjects: [
            "$employee_leave_requests",
            {
              from_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.from_date",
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
              to_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.to_date",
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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async updateEmployeeLeaveBalances1(store, p, ctx, now) {
    if (ctx.col === "sick_used") {
      return store.change(
        "employee_leave_balances",
        {
          $and: [
            {
              $and: [
                { $eq: ["$person_type", { $literal: p[1] }] },
                { $eq: ["$person_id", { $literal: number(p[2]) }] },
              ],
            },
            { $eq: ["$leave_year", { $literal: number(p[3]) }] },
          ],
        },
        { sick_used: { $add: ["$sick_used", { $literal: p[0] }] } },
      );
    }
    return store.change(
      "employee_leave_balances",
      {
        $and: [
          {
            $and: [
              { $eq: ["$person_type", { $literal: p[1] }] },
              { $eq: ["$person_id", { $literal: number(p[2]) }] },
            ],
          },
          { $eq: ["$leave_year", { $literal: number(p[3]) }] },
        ],
      },
      { casual_used: { $add: ["$casual_used", { $literal: p[0] }] } },
    );
  },
  async updateEmployeeLeaveRequests2(store, p, ctx, now) {
    return store.change(
      "employee_leave_requests",
      { $eq: ["$id", { $literal: number(p[7]) }] },
      {
        status: "Approved",
        total_days: { $literal: p[0] },
        paid_days: { $literal: p[1] },
        unpaid_days: { $literal: p[2] },
        is_paid: { $literal: number(p[3]) },
        admin_decision_reason: { $literal: p[4] },
        policy_override_reason: { $literal: p[5] },
        reviewed_by: { $literal: p[6] },
        reviewed_at: now,
      },
    );
  },
  async readStaffAttendance6(store, p, ctx, now) {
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
              { $eq: ["$attendance_date", { $literal: p[2] }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$staff_attendance", {}] } },
      { $unset: "_id" },
    ]);
  },
  async createEmployeeAttendanceAuditLogs1(store, p, ctx, now) {
    return store.add(
      "employee_attendance_audit_logs",
      [
        {
          attendance_id: p[0],
          person_type: p[1],
          person_id: number(p[2]),
          attendance_date: p[3],
          action_type: "leave_sync_conflict_skipped",
          old_status: p[4],
          new_status: p[5],
          reason: p[6],
          acted_by_role: "admin",
          acted_by_id: p[7],
        },
      ],
      "insert",
      [],
    );
  },
  async updateStaffAttendance3(store, p, ctx, now) {
    return store.change(
      "staff_attendance",
      { $eq: ["$id", { $literal: number(p[6]) }] },
      {
        status: { $literal: p[0] },
        leave_request_id: { $literal: number(p[1]) },
        leave_day_portion: { $literal: p[2] },
        leave_is_paid: { $literal: p[3] },
        verification_status: "verified",
        verified_by: { $literal: number(p[4]) },
        verified_at: now,
        remarks: { $literal: p[5] },
      },
    );
  },
  async createEmployeeAttendanceAuditLogs2(store, p, ctx, now) {
    return store.add(
      "employee_attendance_audit_logs",
      [
        {
          attendance_id: p[0],
          person_type: p[1],
          person_id: number(p[2]),
          attendance_date: p[3],
          action_type: "leave_approved_sync",
          old_status: p[4],
          new_status: p[5],
          reason: p[6],
          acted_by_role: "admin",
          acted_by_id: p[7],
        },
      ],
      "insert",
      [],
    );
  },
  async createStaffAttendance2(store, p, ctx, now) {
    return store.add(
      "staff_attendance",
      [
        {
          person_type: p[0],
          staff_id: number(p[1]),
          attendance_date: p[2],
          status: p[3],
          shift_name: p[4],
          is_overnight: number(p[5]),
          verification_status: "verified",
          verified_by: number(p[6]),
          verified_at: now,
          leave_request_id: number(p[7]),
          leave_day_portion: p[8],
          leave_is_paid: p[9],
          remarks: p[10],
        },
      ],
      "insert",
      [],
    );
  },
  async createEmployeeAttendanceAuditLogs3(store, p, ctx, now) {
    return store.add(
      "employee_attendance_audit_logs",
      [
        {
          attendance_id: p[0],
          person_type: p[1],
          person_id: number(p[2]),
          attendance_date: p[3],
          action_type: "leave_approved_sync",
          old_status: "Not Marked",
          new_status: p[4],
          reason: p[5],
          acted_by_role: "admin",
          acted_by_id: p[6],
        },
      ],
      "insert",
      [],
    );
  },
  async readEmployeeLeaveRequests7(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$employee_leave_requests",
            {
              from_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.from_date",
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
              to_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.to_date",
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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async updateEmployeeLeaveRequests3(store, p, ctx, now) {
    return store.change(
      "employee_leave_requests",
      { $and: [{ $eq: ["$id", { $literal: number(p[2]) }] }, { $eq: ["$status", "Pending"] }] },
      {
        status: "Rejected",
        admin_decision_reason: { $literal: p[0] },
        reviewed_by: { $literal: p[1] },
        reviewed_at: now,
      },
    );
  },
  async readEmployeeLeaveRequests8(store, p, ctx, now) {
    return store.read("employee_leave_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { employee_leave_requests: "$$ROOT" } },

      {
        $replaceWith: {
          $mergeObjects: [
            "$employee_leave_requests",
            {
              from_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.from_date",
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
              to_iso: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$employee_leave_requests.to_date",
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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async updateEmployeeLeaveRequests4(store, p, ctx, now) {
    return store.change(
      "employee_leave_requests",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { status: "Cancelled", admin_decision_reason: { $literal: p[0] }, cancelled_at: now },
    );
  },
  async updateEmployeeLeaveBalances2(store, p, ctx, now) {
    if (ctx.col === "sick_used") {
      return store.change(
        "employee_leave_balances",
        {
          $and: [
            {
              $and: [
                { $eq: ["$person_type", { $literal: p[1] }] },
                { $eq: ["$person_id", { $literal: number(p[2]) }] },
              ],
            },
            { $eq: ["$leave_year", { $literal: number(p[3]) }] },
          ],
        },
        { sick_used: { $max: [0, { $subtract: ["$sick_used", { $literal: p[0] }] }] } },
      );
    }
    return store.change(
      "employee_leave_balances",
      {
        $and: [
          {
            $and: [
              { $eq: ["$person_type", { $literal: p[1] }] },
              { $eq: ["$person_id", { $literal: number(p[2]) }] },
            ],
          },
          { $eq: ["$leave_year", { $literal: number(p[3]) }] },
        ],
      },
      { casual_used: { $max: [0, { $subtract: ["$casual_used", { $literal: p[0] }] }] } },
    );
  },
  async readStaffAttendance7(store, p, ctx, now) {
    return store.read("staff_attendance", [
      { $match: { $expr: { $eq: ["$leave_request_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      {
        $replaceWith: {
          $mergeObjects: [
            "$staff_attendance",
            {
              att_iso: {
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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async updateStaffAttendance4(store, p, ctx, now) {
    return store.change(
      "staff_attendance",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        status: "Present",
        leave_request_id: null,
        leave_day_portion: null,
        leave_is_paid: null,
        remarks: "Restored from cancelled leave",
      },
    );
  },
  async removeStaffAttendance1(store, p, ctx, now) {
    return store.remove("staff_attendance", { $eq: ["$id", { $literal: number(p[0]) }] });
  },
  async createEmployeeAttendanceAuditLogs4(store, p, ctx, now) {
    return store.add(
      "employee_attendance_audit_logs",
      [
        {
          attendance_id: p[0],
          person_type: p[1],
          person_id: number(p[2]),
          attendance_date: p[3],
          action_type: "leave_cancelled_recalc",
          old_status: p[4],
          new_status: p[5],
          reason: p[6],
          acted_by_role: "admin",
          acted_by_id: p[7],
        },
      ],
      "insert",
      [],
    );
  },
  async readEmployeeHolidays1(store, p, ctx, now) {
    return store.read("employee_holidays", [
      { $replaceWith: { employee_holidays: "$$ROOT" } },
      {
        $set: {
          order0: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: {
                $convert: { input: "$employee_holidays.holiday_date", to: "date", onError: null, onNull: null },
              },
              onNull: null,
            },
          },
        },
      },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$employee_holidays.id", null] },
          holiday_date: {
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
  async updateEmployeeLeavePolicies1(store, p, ctx, now) {
    return store.change(
      "employee_leave_policies",
      { $eq: ["$id", 1] },
      {
        casual_days_per_year: { $literal: p[0] },
        sick_days_per_year: { $literal: p[1] },
        emergency_policy: { $literal: p[2] },
        personal_policy: { $literal: p[3] },
        allow_half_day: { $literal: p[4] },
        allow_negative_balance: { $literal: p[5] },
        excess_paid_becomes_unpaid: { $literal: p[6] },
        exclude_weekly_offs_and_holidays: { $literal: p[7] },
        deduct_unauthorized_absence: { $literal: p[8] },
        deduct_late_arrival: { $literal: p[9] },
        default_weekly_off: { $literal: p[10] },
      },
    );
  },
  async createEmployeeHolidays1(store, p, ctx, now) {
    return store.add("employee_holidays", [{ holiday_date: p[0], title: p[1] }], "merge", ["title"]);
  },
  async removeEmployeeHolidays1(store, p, ctx, now) {
    return store.remove("employee_holidays", { $eq: ["$id", { $literal: number(p[0]) }] });
  },
  async readStaffAttendance8(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        attendance_date: [
          2,
          (args) => ({
            $and: [
              { $gte: ["$sa.attendance_date", { $literal: args[0] }] },
              { $lte: ["$sa.attendance_date", { $literal: args[1] }] },
            ],
          }),
        ],
        person_type_1209: [1, (args) => ({ $eq: ["$sa.person_type", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("staff_attendance", [
      { $replaceWith: { sa: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.sa.person_type", "staff"] },
                    { $eq: ["$$parent.sa.staff_id", "$id"] },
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
                    { $eq: ["$$parent.sa.person_type", "rector"] },
                    { $eq: ["$$parent.sa.staff_id", "$id"] },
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
        $match: {
          $expr: {
            $and: [
              filters,
              {
                $or: [
                  {
                    $and: [
                      { $eq: ["$sa.person_type", "staff"] },
                      { $not: [{ $eq: [{ $ifNull: ["$st.id", null] }, null] }] },
                    ],
                  },
                  {
                    $and: [
                      { $eq: ["$sa.person_type", "rector"] },
                      { $not: [{ $eq: [{ $ifNull: ["$r.id", null] }, null] }] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      { $set: { order0: "$sa.attendance_date", order1: "$sa.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          $mergeObjects: [
            "$sa",
            {
              attendance_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: { input: "$sa.attendance_date", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              check_in_time: {
                $ifNull: [
                  {
                    $cond: [
                      { $ne: [{ $ifNull: ["$sa.check_in_time", null] }, null] },
                      {
                        $substrBytes: [
                          { $convert: { input: "$sa.check_in_time", to: "string", onNull: "", onError: "" } },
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
                      { $ne: [{ $ifNull: ["$sa.check_out_time", null] }, null] },
                      {
                        $substrBytes: [
                          { $convert: { input: "$sa.check_out_time", to: "string", onNull: "", onError: "" } },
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
              person_name: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$sa.person_type", "staff"] }, then: "$st.name" }],
                      default: "$r.name",
                    },
                  },
                  null,
                ],
              },
              person_code: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$sa.person_type", "staff"] }, then: "$st.staff_id" }],
                      default: "$r.rector_id",
                    },
                  },
                  null,
                ],
              },
              person_photo: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$sa.person_type", "staff"] }, then: "$st.photo" }],
                      default: "$r.photo",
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
                        {
                          case: { $eq: ["$sa.person_type", "staff"] },
                          then: { $ifNull: ["$st.role", "Staff"] },
                        },
                      ],
                      default: "Rector",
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
  async readStaff8(store, p, ctx, now) {
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $eq: [
              { $toLower: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } } },
              "active",
            ],
          },
        },
      },
      { $replaceWith: { staff: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          person_type: { $ifNull: ["staff", null] },
          person_code: { $ifNull: ["$staff.staff_id", null] },
          person_name: { $ifNull: ["$staff.name", null] },
          person_photo: { $ifNull: ["$staff.photo", null] },
          person_role: { $ifNull: [{ $ifNull: ["$staff.role", "Staff"] }, null] },
        },
      },
    ]);
  },
  async readRectors6(store, p, ctx, now) {
    return store.read("rectors", [
      {
        $match: {
          $expr: {
            $eq: [
              { $toLower: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } } },
              "active",
            ],
          },
        },
      },
      { $replaceWith: { rectors: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          person_type: { $ifNull: ["rector", null] },
          person_code: { $ifNull: ["$rectors.rector_id", null] },
          person_name: { $ifNull: ["$rectors.name", null] },
          person_photo: { $ifNull: ["$rectors.photo", null] },
          person_role: { $ifNull: ["Rector", null] },
        },
      },
    ]);
  },
  async readEmployeeSchedules1(store, p, ctx, now) {
    return store.read("employee_schedules", [
      { $replaceWith: { employee_schedules: "$$ROOT" } },
      { $replaceWith: { $mergeObjects: ["$employee_schedules", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readEmployeeAttendanceAuditLogs1(store, p, ctx, now) {
    return store.read("employee_attendance_audit_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.l.person_type", "staff"] },
                    { $eq: ["$$parent.l.person_id", "$id"] },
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
                    { $eq: ["$$parent.l.person_type", "rector"] },
                    { $eq: ["$$parent.l.person_id", "$id"] },
                  ],
                },
              },
            },
          ],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$l.created_at", order1: "$l.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 40 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$l",
            {
              attendance_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: { input: "$l.attendance_date", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              person_name: {
                $ifNull: [
                  {
                    $switch: {
                      branches: [{ case: { $eq: ["$l.person_type", "staff"] }, then: "$st.name" }],
                      default: "$r.name",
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
  async readStaffAttendance9(store, p, ctx, now) {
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
              { $eq: ["$attendance_date", { $literal: p[2] }] },
            ],
          },
        },
      },
      { $replaceWith: { staff_attendance: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$staff_attendance", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateStaffAttendance5(store, p, ctx, now) {
    return store.change(
      "staff_attendance",
      { $eq: ["$id", { $literal: number(p[8]) }] },
      {
        status: { $literal: p[0] },
        check_in_time: { $literal: p[1] },
        check_out_time: { $literal: p[2] },
        working_minutes: { $literal: number(p[3]) },
        verification_status: { $literal: p[4] },
        verified_by: { $literal: number(p[5]) },
        verified_at: now,
        correction_reason: { $literal: p[6] },
        remarks: { $literal: p[7] },
      },
    );
  },
  async createStaffAttendance3(store, p, ctx, now) {
    return store.add(
      "staff_attendance",
      [
        {
          person_type: p[0],
          staff_id: number(p[1]),
          attendance_date: p[2],
          status: p[3],
          shift_name: p[4],
          is_overnight: number(p[5]),
          check_in_time: p[6],
          check_out_time: p[7],
          working_minutes: number(p[8]),
          verification_status: "corrected",
          verified_by: number(p[9]),
          verified_at: now,
          correction_reason: p[10],
          remarks: p[11],
        },
      ],
      "insert",
      [],
    );
  },
  async createEmployeeAttendanceAuditLogs5(store, p, ctx, now) {
    return store.add(
      "employee_attendance_audit_logs",
      [
        {
          attendance_id: p[0],
          person_type: p[1],
          person_id: number(p[2]),
          attendance_date: p[3],
          action_type: p[4],
          old_status: p[5],
          new_status: p[6],
          reason: p[7],
          acted_by_role: "admin",
          acted_by_id: p[8],
        },
      ],
      "insert",
      [],
    );
  },
  async createEmployeeSchedules1(store, p, ctx, now) {
    return store.add(
      "employee_schedules",
      [
        {
          person_type: p[0],
          person_id: number(p[1]),
          shift_name: p[2],
          shift_start: p[3],
          shift_end: p[4],
          is_overnight: number(p[5]),
          weekly_off_day: p[6],
          grace_minutes: p[7],
        },
      ],
      "merge",
      ["shift_name", "shift_start", "shift_end", "is_overnight", "weekly_off_day", "grace_minutes"],
    );
  },
};
