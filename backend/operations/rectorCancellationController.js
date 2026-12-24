const { number } = require("../config/model");
module.exports = {
  async readHostelCancellationRequests6(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hc: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.rector_id"] } } }],
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$hc",
            {
              expected_leaving_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: {
                          input: "$hc.expected_leaving_date",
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
              parent_verified_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: { input: "$hc.parent_verified_at", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              rector_action_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: { input: "$hc.rector_action_at", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              rejected_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: { $convert: { input: "$hc.rejected_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              admin_approved_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: { input: "$hc.admin_approved_at", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              finalized_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: { input: "$hc.finalized_at", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              created_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: { $convert: { input: "$hc.created_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              student_name: { $ifNull: ["$s.name", null] },
              student_email: { $ifNull: ["$s.email", null] },
              student_mobile: { $ifNull: ["$s.mobile", null] },
              student_photo: { $ifNull: ["$s.photo", null] },
              student_institute: { $ifNull: ["$s.college", null] },
              student_course: { $ifNull: ["$s.course", null] },
              student_hostel: { $ifNull: ["$s.hostel", null] },
              rector_name: { $ifNull: ["$rec.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRequests7(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $replaceWith: { hc: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $set: {
          order0: {
            $switch: {
              branches: [{ case: { $eq: ["$hc.rector_approval_status", "Pending"] }, then: 0 }],
              default: 1,
            },
          },
          order1: "$hc.id",
        },
      },
      { $sort: { order0: 1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$hc.id", null] },
          cancellation_code: { $ifNull: ["$hc.cancellation_code", null] },
          student_id: { $ifNull: ["$hc.student_id", null] },
          hostel_name: { $ifNull: ["$hc.hostel_name", null] },
          room_no: { $ifNull: ["$hc.room_no", null] },
          block: { $ifNull: ["$hc.block", null] },
          bed_no: { $ifNull: ["$hc.bed_no", null] },
          overall_status: { $ifNull: ["$hc.overall_status", null] },
          rector_approval_status: { $ifNull: ["$hc.rector_approval_status", null] },
          room_inspection_status: { $ifNull: ["$hc.room_inspection_status", null] },
          key_submission_status: { $ifNull: ["$hc.key_submission_status", null] },
          final_cancellation_status: { $ifNull: ["$hc.final_cancellation_status", null] },
          expected_leaving_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: { input: "$hc.expected_leaving_date", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          created_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$hc.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
        },
      },
    ]);
  },
  async readHostelCancellationFinancials3(store, p, ctx, now) {
    return store.read("hostel_cancellation_financials", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_financials: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_financials", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationCheckout2(store, p, ctx, now) {
    return store.read("hostel_cancellation_checkout", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_checkout: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          qr_status: { $ifNull: ["$hostel_cancellation_checkout.qr_status", null] },
          actual_checkout_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_checkout.actual_checkout_at",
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
      },
    ]);
  },
  async readHostelCancellationRefunds2(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_refunds", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationActivityLogs3(store, p, ctx, now) {
    return store.read("hostel_cancellation_activity_logs", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_activity_logs: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_activity_logs.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_activity_logs.id", null] },
          actor_role: { $ifNull: ["$hostel_cancellation_activity_logs.actor_role", null] },
          actor_name: { $ifNull: ["$hostel_cancellation_activity_logs.actor_name", null] },
          title: { $ifNull: ["$hostel_cancellation_activity_logs.title", null] },
          description: { $ifNull: ["$hostel_cancellation_activity_logs.description", null] },
          status_badge: { $ifNull: ["$hostel_cancellation_activity_logs.status_badge", null] },
          created_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_activity_logs.created_at",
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
      },
    ]);
  },
  async readHostelCancellationRequests8(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRequests4(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { room_inspection_status: { $literal: p[0] }, key_submission_status: { $literal: p[1] } },
    );
  },
  async readHostelCancellationRequests9(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRequests5(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      {
        rector_approval_status: "Approved",
        overall_status: "Pending Admin Approval",
        key_submission_status: "Submitted",
        rector_id: { $literal: number(p[0]) },
        rector_action_at: now,
        rector_remarks: { $literal: p[1] },
      },
    );
  },
  async updateStudents4(store, p, ctx, now) {
    return store.change(
      "students",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$admission_status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$admission_status", "Cancelled"] },
            ],
          },
        ],
      },
      { admission_status: "Pending Cancellation" },
    );
  },
  async readHostelCancellationRequests10(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRequests6(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        rector_approval_status: "Rejected",
        overall_status: "Rector Rejected",
        final_cancellation_status: "Rejected",
        rector_id: { $literal: number(p[0]) },
        rector_action_at: now,
        rector_remarks: { $literal: p[1] },
        rejection_reason: { $literal: p[2] },
        rejected_by_role: "rector",
        rejected_by_id: { $literal: p[3] },
        rejected_at: now,
      },
    );
  },
  async updateStudents5(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { admission_status: "Active", portal_restricted: 0 },
    );
  },
};
