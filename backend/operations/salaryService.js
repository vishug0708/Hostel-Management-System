const { number } = require("../config/model");
module.exports = {
  async updateSalary9(store, p, ctx, now) {
    return store.changeJoined("salary", [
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
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                  { $eq: ["$s.payment_status", "pending"] },
                ],
              },
              {
                $or: [
                  {
                    $and: [
                      { $eq: ["$s.person_type", "staff"] },
                      { $eq: [{ $ifNull: ["$st.id", null] }, null] },
                    ],
                  },
                  {
                    $and: [
                      { $eq: ["$s.person_type", "rector"] },
                      { $eq: [{ $ifNull: ["$r.id", null] }, null] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        $replaceWith: {
          id: "$s.id",
          changes: {
            is_archived: 1,
            archived_at: { $ifNull: ["$s.archived_at", now] },
            archive_reason: { $ifNull: ["$s.archive_reason", "Unresolved orphaned employee reference"] },
          },
        },
      },
    ]);
  },
  async createSalary2(store, p, ctx, now) {
    return store.add(
      "salary",
      await store.read("staff", [
        {
          $match: {
            $expr: {
              $and: [
                {
                  $eq: [
                    {
                      $toLower: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } },
                    },
                    "active",
                  ],
                },
                {
                  $or: [
                    { $eq: [{ $ifNull: ["$created_at", null] }, null] },
                    {
                      $and: [
                        {
                          $ne: [
                            {
                              $ifNull: [
                                {
                                  $dateToString: {
                                    format: "%Y-%m",
                                    date: {
                                      $convert: {
                                        input: {
                                          $dateToString: {
                                            format: "%Y-%m-%d %H:%M:%S",
                                            date: {
                                              $dateAdd: {
                                                startDate: {
                                                  $convert: {
                                                    input: "$created_at",
                                                    to: "date",
                                                    onError: null,
                                                    onNull: null,
                                                  },
                                                },
                                                unit: "minute",
                                                amount: 330,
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
                                null,
                              ],
                            },
                            null,
                          ],
                        },
                        { $ne: [{ $ifNull: [{ $literal: p[2] }, null] }, null] },
                        {
                          $lte: [
                            {
                              $dateToString: {
                                format: "%Y-%m",
                                date: {
                                  $convert: {
                                    input: {
                                      $dateToString: {
                                        format: "%Y-%m-%d %H:%M:%S",
                                        date: {
                                          $dateAdd: {
                                            startDate: {
                                              $convert: {
                                                input: "$created_at",
                                                to: "date",
                                                onError: null,
                                                onNull: null,
                                              },
                                            },
                                            unit: "minute",
                                            amount: 330,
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
                            { $literal: p[2] },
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
        { $replaceWith: { staff: "$$ROOT" } },

        {
          $replaceWith: {
            person_id: { $ifNull: ["$staff.id", null] },
            person_type: { $ifNull: ["staff", null] },
            salary_month: { $ifNull: [{ $literal: p[0] }, null] },
            salary_year: { $ifNull: [{ $literal: p[1] }, null] },
            monthly_salary: { $ifNull: [{ $ifNull: ["$staff.salary", 0] }, null] },
            payment_status: { $ifNull: ["pending", null] },
          },
        },
      ]),
      "ignore",
      [],
    );
  },
  async createSalary3(store, p, ctx, now) {
    return store.add(
      "salary",
      await store.read("rectors", [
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
            person_id: { $ifNull: ["$rectors.id", null] },
            person_type: { $ifNull: ["rector", null] },
            salary_month: { $ifNull: [{ $literal: p[0] }, null] },
            salary_year: { $ifNull: [{ $literal: p[1] }, null] },
            monthly_salary: { $ifNull: [{ $ifNull: ["$rectors.salary", 0] }, null] },
            payment_status: { $ifNull: ["pending", null] },
          },
        },
      ]),
      "ignore",
      [],
    );
  },
  async updateSalary10(store, p, ctx, now) {
    return store.changeJoined("salary", [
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
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: false } },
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
                              {
                                $and: [
                                  { $eq: ["$s.salary_month", { $literal: number(p[0]) }] },
                                  { $eq: ["$s.salary_year", { $literal: number(p[1]) }] },
                                ],
                              },
                              { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                            ],
                          },
                          { $eq: ["$s.payment_status", "pending"] },
                        ],
                      },
                      {
                        $and: [
                          { $ne: [{ $ifNull: [{ $ifNull: ["$s.razorpay_status", ""] }, null] }, null] },
                          { $ne: [{ $ifNull: ["processing", null] }, null] },
                          { $ne: [{ $ifNull: ["$s.razorpay_status", ""] }, "processing"] },
                        ],
                      },
                    ],
                  },
                  { $eq: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: [{ $ifNull: ["$st.salary", 0] }, null] }, null] },
                  { $ne: [{ $ifNull: [0, null] }, null] },
                  { $gt: [{ $ifNull: ["$st.salary", 0] }, 0] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { id: "$s.id", changes: { monthly_salary: "$st.salary" } } },
    ]);
  },
  async updateSalary11(store, p, ctx, now) {
    return store.changeJoined("salary", [
      { $replaceWith: { s: "$$ROOT" } },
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
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },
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
                              {
                                $and: [
                                  { $eq: ["$s.salary_month", { $literal: number(p[0]) }] },
                                  { $eq: ["$s.salary_year", { $literal: number(p[1]) }] },
                                ],
                              },
                              { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                            ],
                          },
                          { $eq: ["$s.payment_status", "pending"] },
                        ],
                      },
                      {
                        $and: [
                          { $ne: [{ $ifNull: [{ $ifNull: ["$s.razorpay_status", ""] }, null] }, null] },
                          { $ne: [{ $ifNull: ["processing", null] }, null] },
                          { $ne: [{ $ifNull: ["$s.razorpay_status", ""] }, "processing"] },
                        ],
                      },
                    ],
                  },
                  { $eq: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: [{ $ifNull: ["$r.salary", 0] }, null] }, null] },
                  { $ne: [{ $ifNull: [0, null] }, null] },
                  { $gt: [{ $ifNull: ["$r.salary", 0] }, 0] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { id: "$s.id", changes: { monthly_salary: "$r.salary" } } },
    ]);
  },
  async readSalary23(store, p, ctx, now) {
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
                              { $eq: ["$s.salary_month", { $literal: number(p[0]) }] },
                              { $eq: ["$s.salary_year", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$s.payment_status", "pending"] },
                        ],
                      },
                      { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                    ],
                  },
                  {
                    $and: [
                      { $ne: [{ $ifNull: [{ $ifNull: ["$s.monthly_salary", 0] }, null] }, null] },
                      { $ne: [{ $ifNull: [0, null] }, null] },
                      { $gt: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
                    ],
                  },
                ],
              },
              {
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
                total1: { $sum: "$s.monthly_salary" },
                s: { $first: "$s" },
                st: { $first: "$st" },
                r: { $first: "$r" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          cnt: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_amount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async createSalaryNotifications4(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      await store.read("salary", [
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
                                { $eq: ["$s.salary_month", { $literal: number(p[1]) }] },
                                { $eq: ["$s.salary_year", { $literal: number(p[2]) }] },
                              ],
                            },
                            { $eq: ["$s.payment_status", "pending"] },
                          ],
                        },
                        { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                      ],
                    },
                    {
                      $and: [
                        { $ne: [{ $ifNull: [{ $ifNull: ["$s.monthly_salary", 0] }, null] }, null] },
                        { $ne: [{ $ifNull: [0, null] }, null] },
                        { $gt: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
                      ],
                    },
                  ],
                },
                {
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
                },
              ],
            },
          },
        },
        {
          $replaceWith: {
            person_id: { $ifNull: ["$s.person_id", null] },
            person_type: { $ifNull: ["$s.person_type", null] },
            salary_id: { $ifNull: ["$s.id", null] },
            notification_type: { $ifNull: ["due", null] },
            title: { $ifNull: ["Salary Due", null] },
            message: { $ifNull: [{ $literal: p[0] }, null] },
            link: {
              $ifNull: [
                {
                  $switch: {
                    branches: [{ case: { $eq: ["$s.person_type", "staff"] }, then: "/staff/salary" }],
                    default: "/rector/salary",
                  },
                },
                null,
              ],
            },
          },
        },
      ]),
      "ignore",
      [],
    );
  },
  async createSalaryNotifications5(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          person_id: 0,
          person_type: "admin",
          salary_id: null,
          notification_type: "monthly_generated",
          title: "Monthly Salary Due",
          message: p[0],
          link: "/admin/salary/pending",
          period_key: p[1],
        },
      ],
      "ignore",
      [],
    );
  },
  async readSalary24(store, p, ctx, now) {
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
                              { $eq: ["$s.salary_month", { $literal: number(p[0]) }] },
                              { $eq: ["$s.salary_year", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$s.payment_status", "pending"] },
                        ],
                      },
                      { $eq: [{ $ifNull: ["$s.is_archived", 0] }, 0] },
                    ],
                  },
                  {
                    $and: [
                      { $ne: [{ $ifNull: [{ $ifNull: ["$s.monthly_salary", 0] }, null] }, null] },
                      { $ne: [{ $ifNull: [0, null] }, null] },
                      { $gt: [{ $ifNull: ["$s.monthly_salary", 0] }, 0] },
                    ],
                  },
                ],
              },
              {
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
                total1: { $sum: "$s.monthly_salary" },
                s: { $first: "$s" },
                st: { $first: "$st" },
                r: { $first: "$r" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          cnt: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_amount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async createSalaryNotifications6(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          person_id: 0,
          person_type: "admin",
          salary_id: null,
          notification_type: "payment_reminder",
          title: "Salary Payment Reminder",
          message: p[0],
          link: "/admin/salary/pending",
          period_key: p[1],
        },
      ],
      "ignore",
      [],
    );
  },
  async createSalaryNotifications7(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          person_id: 0,
          person_type: "admin",
          salary_id: null,
          notification_type: "overdue_alert",
          title: "Overdue Salary Alert",
          message: p[0],
          link: "/admin/salary/pending",
          period_key: p[1],
        },
      ],
      "ignore",
      [],
    );
  },
  async createSalaryNotifications8(store, p, ctx, now) {
    return store.add(
      "salary_notifications",
      [
        {
          person_id: number(p[0]),
          person_type: p[1],
          salary_id: number(p[2]),
          notification_type: "paid",
          title: "Salary Paid",
          message: p[3],
          link: p[4],
        },
      ],
      "merge",
      ["title", "message", "link"],
    );
  },
  async readSalary25(store, p, ctx, now) {
    return store.read("salary", [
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
        },
      },
    ]);
  },
  async readSalary26(store, p, ctx, now) {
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
      {
        $replaceWith: {
          id: { $ifNull: ["$salary.id", null] },
          monthly_salary: { $ifNull: ["$salary.monthly_salary", null] },
          payment_status: { $ifNull: ["$salary.payment_status", null] },
          razorpay_status: { $ifNull: ["$salary.razorpay_status", null] },
          is_archived: { $ifNull: ["$salary.is_archived", null] },
        },
      },
    ]);
  },
  async updateSalary12(store, p, ctx, now) {
    return store.change(
      "salary",
      { $and: [{ $eq: ["$id", { $literal: number(p[1]) }] }, { $eq: ["$payment_status", "pending"] }] },
      { monthly_salary: { $literal: number(p[0]) } },
    );
  },
};
