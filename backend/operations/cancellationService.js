const { number } = require("../config/model");
module.exports = {
  async createCancellationNumber(store, p, ctx, now) {
    return store.nextCancellation();
  },
  async readHostelCancellationActivityLogs6(store, p, ctx, now) {
    return store.read("hostel_cancellation_activity_logs", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
              { $eq: ["$event_key", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_activity_logs: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$hostel_cancellation_activity_logs.id", null] } } },
    ]);
  },
  async createHostelCancellationActivityLogs1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_activity_logs",
      [
        {
          cancellation_id: number(p[0]),
          actor_role: p[1],
          actor_id: p[2],
          actor_name: p[3],
          event_key: p[4],
          title: p[5],
          description: p[6],
          status_badge: p[7],
          metadata: p[8],
        },
      ],
      "insert",
      [],
    );
  },
  async createNotifications2(store, p, ctx, now) {
    return store.add(
      "notifications",
      [{ student_id: number(p[0]), title: p[1], message: p[2], type: "Cancellation", status: "Unread" }],
      "insert",
      [],
    );
  },
  async createNotifications3(store, p, ctx, now) {
    return store.add(
      "notifications",
      [{ student_id: number(p[0]), title: p[1], message: p[2], type: "General", status: "Unread" }],
      "insert",
      [],
    );
  },
  async updateHostelCancellationRequests8(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$final_cancellation_status", "Completed"] },
            ],
          },
          {
            $and: [
              { $ne: [{ $ifNull: ["$completion_email_status", null] }, null] },
              { $ne: [{ $ifNull: ["Sent", null] }, null] },
              { $ne: ["$completion_email_status", "Sent"] },
            ],
          },
        ],
      },
      {
        completion_email_status: "Pending",
        completion_email_attempts: { $add: ["$completion_email_attempts", 1] },
      },
    );
  },
  async readHostelCancellationRequests16(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hc: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_checkout",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$cancellation_id", "$$parent.hc.id"] } } }],
          as: "chk",
        },
      },
      { $unwind: { path: "$chk", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$hc",
            {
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
              actual_checkout_at: { $ifNull: ["$chk.actual_checkout_at", null] },
              s_name: { $ifNull: ["$s.name", null] },
              s_email: { $ifNull: ["$s.email", null] },
              s_hostel: { $ifNull: ["$s.hostel", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRefunds5(store, p, ctx, now) {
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
          razorpay_refund_id: { $ifNull: ["$hostel_cancellation_refunds.razorpay_refund_id", null] },
          refund_amount: { $ifNull: ["$hostel_cancellation_refunds.refund_amount", null] },
          refund_status: { $ifNull: ["$hostel_cancellation_refunds.refund_status", null] },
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
  async updateHostelCancellationRequests9(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { completion_email_status: "Sent", completion_email_sent_at: now, completion_email_error: null },
    );
  },
  async updateHostelCancellationRequests10(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { completion_email_status: "Failed", completion_email_error: { $literal: p[0] } },
    );
  },
  async updateHostelCancellationRequests11(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[1]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$completion_email_status", null] }, null] },
              { $ne: [{ $ifNull: ["Sent", null] }, null] },
              { $ne: ["$completion_email_status", "Sent"] },
            ],
          },
        ],
      },
      { completion_email_status: "Failed", completion_email_error: { $literal: p[0] } },
    );
  },
  async readHostelCancellationRequests17(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readStudents32(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
  async readRoomAllocation17(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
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

      { $set: { order0: "$ra.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          room_status: { $ifNull: ["$r.status", null] },
        },
      },
    ]);
  },
  async updateRoomAllocation2(store, p, ctx, now) {
    return store.change(
      "room_allocation",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
          { $eq: ["$status", "Allocated"] },
        ],
      },
      { status: "Deallocated" },
    );
  },
  async readRoomAllocation18(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$room_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { room_allocation: "$$ROOT" } },

      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, room_allocation: { $first: "$room_allocation" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { allocated_beds: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async updateRooms3(store, p, ctx, now) {
    return store.change("rooms", { $eq: ["$id", { $literal: number(p[1]) }] }, { status: { $literal: p[0] } });
  },
  async updateStudents8(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        status: "Cancelled",
        admission_status: "Cancelled",
        portal_restricted: 0,
        session_version: { $add: [{ $ifNull: ["$session_version", 1] }, 1] },
        cancelled_at: { $ifNull: ["$cancelled_at", now] },
      },
    );
  },
  async updateHostelCancellationRequests12(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        overall_status: "Completed",
        final_cancellation_status: "Completed",
        finalized_at: now,
        room_deallocated: 1,
        room_deallocated_at: { $ifNull: ["$room_deallocated_at", now] },
        account_deactivated: 1,
        account_deactivated_at: { $ifNull: ["$account_deactivated_at", now] },
      },
    );
  },
  async readHostelCancellationRequests18(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRefunds6(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_refunds.id" } },
      { $sort: { order0: 1 } },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_refunds", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRefunds1(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_refunds",
      { $eq: ["$id", { $literal: number(p[5]) }] },
      {
        refund_status: { $literal: p[0] },
        completed_at: {
          $switch: {
            branches: [
              { case: { $eq: [{ $literal: p[1] }, "Successful"] }, then: { $ifNull: ["$completed_at", now] } },
            ],
            default: "$completed_at",
          },
        },
        failure_reason: {
          $switch: {
            branches: [{ case: { $eq: [{ $literal: p[2] }, "Failed"] }, then: { $literal: p[3] } }],
            default: "$failure_reason",
          },
        },
        raw_response: { $literal: p[4] },
      },
    );
  },
  async readHostelCancellationRequests19(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRefunds7(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_refunds.id" } },
      { $sort: { order0: 1 } },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_refunds", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRequests13(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$final_cancellation_status", null] }, null] },
              { $ne: [{ $ifNull: ["Completed", null] }, null] },
              { $ne: ["$final_cancellation_status", "Completed"] },
            ],
          },
        ],
      },
      { refund_status: "Not Required" },
    );
  },
  async updateHostelCancellationRequests14(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$final_cancellation_status", null] }, null] },
              { $ne: [{ $ifNull: ["Completed", null] }, null] },
              { $ne: ["$final_cancellation_status", "Completed"] },
            ],
          },
        ],
      },
      { refund_status: "Successful" },
    );
  },
  async updateHostelCancellationRequests15(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $eq: ["$final_cancellation_status", "In Progress"] },
        ],
      },
      { refund_status: "Processing", overall_status: "Refund Processing" },
    );
  },
  async updateHostelCancellationRequests16(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $eq: ["$final_cancellation_status", "In Progress"] },
        ],
      },
      { refund_status: "Failed", overall_status: "Refund Failed" },
    );
  },
  async readHostelCancellationRequests20(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationRequests17(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$final_cancellation_status", null] }, null] },
              { $ne: [{ $ifNull: ["Completed", null] }, null] },
              { $ne: ["$final_cancellation_status", "Completed"] },
            ],
          },
        ],
      },
      { refund_status: "Not Required" },
    );
  },
  async readHostelCancellationRequests21(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_requests", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRefunds8(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      {
        $match: {
          $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] },
        },
      },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_refunds.id" } },
      { $sort: { order0: 1 } },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_refunds", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationFinancials5(store, p, ctx, now) {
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
  async updateHostelCancellationRequests18(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $eq: ["$final_cancellation_status", "In Progress"] },
        ],
      },
      { refund_status: "Pending", overall_status: "Refund Pending" },
    );
  },
  async createHostelCancellationRefunds1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_refunds",
      [
        {
          cancellation_id: number(p[0]),
          original_payment_id: p[1],
          razorpay_payment_id: p[2],
          refund_amount_paise: p[3],
          refund_amount: number(p[4]),
          currency: "INR",
          is_test_mode: 1,
          refund_status: "Pending",
          initiated_by_admin_id: p[5],
          initiated_at: now,
          attempt_number: p[6],
        },
      ],
      "insert",
      [],
    );
  },
  async updateHostelCancellationRefunds2(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_refunds",
      { $eq: ["$id", { $literal: number(p[6]) }] },
      {
        razorpay_refund_id: { $literal: p[0] },
        refund_status: { $literal: p[1] },
        completed_at: {
          $switch: {
            branches: [{ case: { $eq: [{ $literal: p[2] }, "Successful"] }, then: now }],
            default: null,
          },
        },
        failure_reason: {
          $switch: {
            branches: [{ case: { $eq: [{ $literal: p[3] }, "Failed"] }, then: { $literal: p[4] } }],
            default: null,
          },
        },
        raw_response: { $literal: p[5] },
      },
    );
  },
  async updateHostelCancellationRefunds3(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_refunds",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { refund_status: "Failed", failure_reason: { $literal: p[0] }, raw_response: { $literal: p[1] } },
    );
  },
  async createHostelCancellationWebhookEvents1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_webhook_events",
      [
        {
          gateway_event_id: p[0],
          event_type: p[1],
          razorpay_refund_id: p[2],
          payload: p[3],
          processing_status: "received",
        },
      ],
      "ignore",
      [],
    );
  },
  async updateHostelCancellationWebhookEvents1(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_webhook_events",
      { $eq: ["$gateway_event_id", { $literal: p[0] }] },
      { processing_status: "processed", processed_at: now },
    );
  },
  async readHostelCancellationRefunds9(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      { $match: { $expr: { $eq: ["$razorpay_refund_id", { $literal: p[0] }] } } },
      { $replaceWith: { hostel_cancellation_refunds: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_refunds", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationWebhookEvents2(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_webhook_events",
      { $eq: ["$gateway_event_id", { $literal: p[0] }] },
      { processing_status: "processed", processed_at: now },
    );
  },
  async updateHostelCancellationRefunds4(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_refunds",
      { $eq: ["$id", { $literal: number(p[5]) }] },
      {
        refund_status: { $literal: p[0] },
        completed_at: {
          $switch: {
            branches: [
              { case: { $eq: [{ $literal: p[1] }, "Successful"] }, then: { $ifNull: ["$completed_at", now] } },
            ],
            default: "$completed_at",
          },
        },
        failure_reason: {
          $switch: {
            branches: [
              {
                case: { $eq: [{ $literal: p[2] }, "Failed"] },
                then: { $ifNull: ["$failure_reason", { $literal: p[3] }] },
              },
            ],
            default: "$failure_reason",
          },
        },
        raw_response: { $literal: p[4] },
      },
    );
  },
  async updateHostelCancellationWebhookEvents3(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_webhook_events",
      { $eq: ["$gateway_event_id", { $literal: p[0] }] },
      { processing_status: "processed", processed_at: now },
    );
  },
  async updateHostelCancellationWebhookEvents4(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_webhook_events",
      { $eq: ["$gateway_event_id", { $literal: p[1] }] },
      { processing_status: "failed", last_error: { $literal: p[0] } },
    );
  },
  async readStudents33(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$student_id", "$$parent.s.id"] } } }],
          as: "hc",
        },
      },
      { $unwind: { path: "$hc", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$hc.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$hc.id", null] },
          cancellation_code: { $ifNull: ["$hc.cancellation_code", null] },
          overall_status: { $ifNull: ["$hc.overall_status", null] },
          final_cancellation_status: { $ifNull: ["$hc.final_cancellation_status", null] },
          admin_approval_status: { $ifNull: ["$hc.admin_approval_status", null] },
          security_checkout_status: { $ifNull: ["$hc.security_checkout_status", null] },
          refund_status: { $ifNull: ["$hc.refund_status", null] },
          approved_refund_amount: { $ifNull: ["$hc.approved_refund_amount", null] },
          student_status: { $ifNull: ["$s.status", null] },
          admission_status: { $ifNull: ["$s.admission_status", null] },
          portal_restricted: { $ifNull: ["$s.portal_restricted", null] },
          session_version: { $ifNull: ["$s.session_version", null] },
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
          finalized_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$hc.finalized_at", to: "date", onError: null, onNull: null } },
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
};
