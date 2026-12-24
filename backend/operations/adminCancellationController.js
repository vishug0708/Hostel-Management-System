const { number } = require("../config/model");
module.exports = {
  async readHostelCancellationRequests1(store, p, ctx, now) {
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
      {
        $lookup: {
          from: "admins",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.admin_id"] } } }],
          as: "adm",
        },
      },
      { $unwind: { path: "$adm", preserveNullAndEmptyArrays: true } },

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
              portal_restricted_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: {
                          input: "$hc.portal_restricted_at",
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
              student_account_status: { $ifNull: ["$s.status", null] },
              student_admission_status: { $ifNull: ["$s.admission_status", null] },
              rector_name: { $ifNull: ["$rec.name", null] },
              admin_name: { $ifNull: ["$adm.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRequests2(store, p, ctx, now) {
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
      { $set: { order0: "$hc.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$hc.id", null] },
          cancellation_code: { $ifNull: ["$hc.cancellation_code", null] },
          student_id: { $ifNull: ["$hc.student_id", null] },
          hostel_name: { $ifNull: ["$hc.hostel_name", null] },
          room_no: { $ifNull: ["$hc.room_no", null] },
          block: { $ifNull: ["$hc.block", null] },
          bed_no: { $ifNull: ["$hc.bed_no", null] },
          rector_approval_status: { $ifNull: ["$hc.rector_approval_status", null] },
          financial_clearance_status: { $ifNull: ["$hc.financial_clearance_status", null] },
          admin_approval_status: { $ifNull: ["$hc.admin_approval_status", null] },
          security_checkout_status: { $ifNull: ["$hc.security_checkout_status", null] },
          refund_status: { $ifNull: ["$hc.refund_status", null] },
          overall_status: { $ifNull: ["$hc.overall_status", null] },
          final_cancellation_status: { $ifNull: ["$hc.final_cancellation_status", null] },
          approved_refund_amount: { $ifNull: ["$hc.approved_refund_amount", null] },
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
  async readHostelCancellationFinancials1(store, p, ctx, now) {
    return store.read("hostel_cancellation_financials", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_financials: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$hostel_cancellation_financials",
            {
              verified_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: {
                        $convert: {
                          input: "$hostel_cancellation_financials.verified_at",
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
  async readHostelCancellationCheckout1(store, p, ctx, now) {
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
          id: { $ifNull: ["$hostel_cancellation_checkout.id", null] },
          pass_code: { $ifNull: ["$hostel_cancellation_checkout.pass_code", null] },
          qr_status: { $ifNull: ["$hostel_cancellation_checkout.qr_status", null] },
          generated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_checkout.generated_at",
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
          verified_by_security_id: { $ifNull: ["$hostel_cancellation_checkout.verified_by_security_id", null] },
          verified_by_security_name: {
            $ifNull: ["$hostel_cancellation_checkout.verified_by_security_name", null],
          },
          identity_verified: { $ifNull: ["$hostel_cancellation_checkout.identity_verified", null] },
          security_remarks: { $ifNull: ["$hostel_cancellation_checkout.security_remarks", null] },
        },
      },
    ]);
  },
  async readHostelCancellationRefunds1(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_refunds.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_refunds.id", null] },
          original_payment_id: { $ifNull: ["$hostel_cancellation_refunds.original_payment_id", null] },
          razorpay_payment_id: { $ifNull: ["$hostel_cancellation_refunds.razorpay_payment_id", null] },
          razorpay_refund_id: { $ifNull: ["$hostel_cancellation_refunds.razorpay_refund_id", null] },
          refund_amount_paise: { $ifNull: ["$hostel_cancellation_refunds.refund_amount_paise", null] },
          refund_amount: { $ifNull: ["$hostel_cancellation_refunds.refund_amount", null] },
          currency: { $ifNull: ["$hostel_cancellation_refunds.currency", null] },
          is_test_mode: { $ifNull: ["$hostel_cancellation_refunds.is_test_mode", null] },
          refund_status: { $ifNull: ["$hostel_cancellation_refunds.refund_status", null] },
          initiated_by_admin_id: { $ifNull: ["$hostel_cancellation_refunds.initiated_by_admin_id", null] },
          failure_reason: { $ifNull: ["$hostel_cancellation_refunds.failure_reason", null] },
          attempt_number: { $ifNull: ["$hostel_cancellation_refunds.attempt_number", null] },
          initiated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_refunds.initiated_at",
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
          completed_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_refunds.completed_at",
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
  async readHostelCancellationActivityLogs1(store, p, ctx, now) {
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
          event_key: { $ifNull: ["$hostel_cancellation_activity_logs.event_key", null] },
          title: { $ifNull: ["$hostel_cancellation_activity_logs.title", null] },
          description: { $ifNull: ["$hostel_cancellation_activity_logs.description", null] },
          status_badge: { $ifNull: ["$hostel_cancellation_activity_logs.status_badge", null] },
          metadata: { $ifNull: ["$hostel_cancellation_activity_logs.metadata", null] },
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
  async readHostelCancellationRequests3(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hc: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hc", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationFinancials2(store, p, ctx, now) {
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
  async createHostelCancellationFinancials1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_financials",
      [
        {
          cancellation_id: number(p[0]),
          verified_by_admin_id: number(p[1]),
          total_hostel_fees: p[2],
          total_fees_paid: p[3],
          refund_eligible_payments: p[4],
          security_deposit: p[5],
          pending_hostel_fees: p[6],
          pending_electricity_charges: p[7],
          damage_charges: p[8],
          other_deductions: p[9],
          total_deductions: p[10],
          max_razorpay_refundable: p[11],
          calculated_refundable_amount: number(p[12]),
          final_refundable_amount: number(p[13]),
          clearance_status: p[14],
          verified_at: p[15],
        },
      ],
      "merge",
      [
        "verified_by_admin_id",
        "total_hostel_fees",
        "total_fees_paid",
        "refund_eligible_payments",
        "security_deposit",
        "pending_hostel_fees",
        "pending_electricity_charges",
        "damage_charges",
        "other_deductions",
        "total_deductions",
        "max_razorpay_refundable",
        "calculated_refundable_amount",
        "final_refundable_amount",
        "clearance_status",
        "verified_at",
      ],
    );
  },
  async updateHostelCancellationRequests1(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { financial_clearance_status: { $literal: p[0] }, approved_refund_amount: { $literal: number(p[1]) } },
    );
  },
  async createFeeAuditLogs1(store, p, ctx, now) {
    return store.add(
      "fee_audit_logs",
      [
        {
          action: p[0],
          entity_type: "hostel_cancellation",
          entity_id: p[1],
          performed_by: p[2],
          admin_id: p[3],
          details: p[4],
        },
      ],
      "insert",
      [],
    );
  },
  async readHostelCancellationRequests4(store, p, ctx, now) {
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
          from: "hostel_cancellation_financials",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$cancellation_id", "$$parent.hc.id"] } } }],
          as: "fin",
        },
      },
      { $unwind: { path: "$fin", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$hc",
            {
              student_name: { $ifNull: ["$s.name", null] },
              student_email: { $ifNull: ["$s.email", null] },
              final_refundable_amount: { $ifNull: ["$fin.final_refundable_amount", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async createHostelCancellationCheckout1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_checkout",
      [
        {
          cancellation_id: number(p[0]),
          pass_code: p[1],
          qr_token_hash: p[2],
          qr_token_encrypted: p[3],
          qr_status: "Active",
          generated_at: now,
        },
      ],
      "merge",
      ["pass_code", "qr_token_hash", "qr_token_encrypted", "qr_status", "generated_at"],
    );
  },
  async updateHostelCancellationRequests2(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        admin_approval_status: "Approved",
        overall_status: "Awaiting Final Checkout",
        security_checkout_status: "Awaiting Checkout",
        refund_status: {
          $switch: {
            branches: [
              {
                case: {
                  $and: [
                    { $ne: [{ $ifNull: [{ $literal: p[0] }, null] }, null] },
                    { $ne: [{ $ifNull: [0, null] }, null] },
                    { $lte: [{ $literal: p[0] }, 0] },
                  ],
                },
                then: "Not Required",
              },
            ],
            default: "Not Initiated",
          },
        },
        admin_id: { $literal: p[1] },
        admin_approved_at: now,
        admin_remarks: { $literal: p[2] },
        approved_refund_amount: { $literal: number(p[3]) },
        portal_restricted_at: now,
      },
    );
  },
  async updateStudents1(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { portal_restricted: 1, admission_status: "Pending Cancellation" },
    );
  },
  async readHostelCancellationRequests5(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationCheckout1(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_checkout",
      { $and: [{ $eq: ["$cancellation_id", { $literal: number(p[0]) }] }, { $eq: ["$qr_status", "Active"] }] },
      { qr_status: "Revoked" },
    );
  },
  async updateHostelCancellationRequests3(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        admin_approval_status: "Rejected",
        overall_status: "Admin Rejected",
        final_cancellation_status: "Rejected",
        admin_id: { $literal: p[0] },
        rejection_reason: { $literal: p[1] },
        rejected_by_role: "admin",
        rejected_by_id: { $literal: p[2] },
        rejected_at: now,
      },
    );
  },
  async updateStudents2(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { admission_status: "Active", portal_restricted: 0 },
    );
  },
};
