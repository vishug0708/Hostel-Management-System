const { stamp, number } = require("../config/model");
module.exports = {
  async readStudents10(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          name: { $ifNull: ["$students.name", null] },
          email: { $ifNull: ["$students.email", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
          photo: { $ifNull: ["$students.photo", null] },
          parent_email: { $ifNull: ["$students.parent_email", null] },
          college: { $ifNull: ["$students.college", null] },
          course: { $ifNull: ["$students.course", null] },
          hostel: { $ifNull: ["$students.hostel", null] },
        },
      },
    ]);
  },
  async readRoomAllocation11(store, p, ctx, now) {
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
          allocation_id: { $ifNull: ["$ra.id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          room_hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readStudents11(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          permanent_address: { $ifNull: ["$students.permanent_address", null] },
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
          portal_restricted: { $ifNull: ["$students.portal_restricted", null] },
          session_version: { $ifNull: ["$students.session_version", null] },
          cancelled_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$students.cancelled_at", to: "date", onError: null, onNull: null },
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
  async readHostelCancellationFinancials4(store, p, ctx, now) {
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
  async readHostelCancellationCheckout6(store, p, ctx, now) {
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
          qr_token_encrypted: { $ifNull: ["$hostel_cancellation_checkout.qr_token_encrypted", null] },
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
          verified_by_security_name: {
            $ifNull: ["$hostel_cancellation_checkout.verified_by_security_name", null],
          },
          identity_verified: { $ifNull: ["$hostel_cancellation_checkout.identity_verified", null] },
        },
      },
    ]);
  },
  async readHostelCancellationRefunds3(store, p, ctx, now) {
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
          razorpay_payment_id: { $ifNull: ["$hostel_cancellation_refunds.razorpay_payment_id", null] },
          razorpay_refund_id: { $ifNull: ["$hostel_cancellation_refunds.razorpay_refund_id", null] },
          refund_amount: { $ifNull: ["$hostel_cancellation_refunds.refund_amount", null] },
          refund_status: { $ifNull: ["$hostel_cancellation_refunds.refund_status", null] },
          failure_reason: { $ifNull: ["$hostel_cancellation_refunds.failure_reason", null] },
          is_test_mode: { $ifNull: ["$hostel_cancellation_refunds.is_test_mode", null] },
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
  async readHostelCancellationActivityLogs4(store, p, ctx, now) {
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
  async readStudents12(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
          portal_restricted: { $ifNull: ["$students.portal_restricted", null] },
        },
      },
    ]);
  },
  async readStudents13(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
  async readHostelCancellationRequests12(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hc: "$$ROOT" } },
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

      { $set: { order0: "$hc.id" } },
      { $sort: { order0: -1 } },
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
              rector_name: { $ifNull: ["$rec.name", null] },
              admin_name: { $ifNull: ["$adm.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationRequests13(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { hc: "$$ROOT" } },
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
              rector_name: { $ifNull: ["$rec.name", null] },
              admin_name: { $ifNull: ["$adm.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readHostelCancellationOtps1(store, p, ctx, now) {
    return store.read("hostel_cancellation_otps", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$student_id", { $literal: number(p[0]) }] },
                      { $eq: [{ $ifNull: ["$invalidated_at", null] }, null] },
                    ],
                  },
                  { $eq: ["$is_used", 0] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$expires_at", null] }, null] },
                  { $ne: [{ $ifNull: [now, null] }, null] },
                  { $gt: ["$expires_at", now] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_otps: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_otps.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_otps.id", null] },
          context_hash: { $ifNull: ["$hostel_cancellation_otps.context_hash", null] },
          is_verified: { $ifNull: ["$hostel_cancellation_otps.is_verified", null] },
          expires_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_otps.expires_at",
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
          last_sent_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$hostel_cancellation_otps.last_sent_at",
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
  async readHostelCancellationRequests14(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              {
                $in: ["$final_cancellation_status", ["In Progress", "Completed"]],
              },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_requests.id", null] },
          cancellation_code: { $ifNull: ["$hostel_cancellation_requests.cancellation_code", null] },
        },
      },
    ]);
  },
  async readHostelCancellationOtps2(store, p, ctx, now) {
    return store.read("hostel_cancellation_otps", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[1]) }] } } },
      { $replaceWith: { hostel_cancellation_otps: "$$ROOT" } },

      {
        $lookup: {
          from: "hostel_cancellation_otps",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { hostel_cancellation_otps: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$$parent.hostel_cancellation_otps.student_id", { $literal: number(p[0]) }] },
                    {
                      $and: [
                        { $ne: [{ $ifNull: ["$$parent.hostel_cancellation_otps.created_at", null] }, null] },
                        {
                          $ne: [
                            {
                              $ifNull: [
                                {
                                  $dateToString: {
                                    format: "%Y-%m-%d %H:%M:%S",
                                    date: {
                                      $dateSubtract: {
                                        startDate: {
                                          $convert: { input: now, to: "date", onError: null, onNull: null },
                                        },
                                        unit: "hour",
                                        amount: 1,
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
                        {
                          $gte: [
                            "$$parent.hostel_cancellation_otps.created_at",
                            {
                              $dateToString: {
                                format: "%Y-%m-%d %H:%M:%S",
                                date: {
                                  $dateSubtract: {
                                    startDate: {
                                      $convert: { input: now, to: "date", onError: null, onNull: null },
                                    },
                                    unit: "hour",
                                    amount: 1,
                                  },
                                },
                                onNull: null,
                              },
                            },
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
                      hostel_cancellation_otps: { $first: "$hostel_cancellation_otps" },
                    },
                  },
                ],
              },
            },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      { $set: { order0: "$hostel_cancellation_otps.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_otps.id", null] },
          seconds_since_last: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                        {
                          $convert: {
                            input: "$hostel_cancellation_otps.last_sent_at",
                            to: "date",
                            onError: null,
                            onNull: null,
                          },
                        },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          hourly_count: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, 0] }, null] },
        },
      },
    ]);
  },
  async updateHostelCancellationOtps1(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      {
        $and: [
          {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$invalidated_at", null] }, null] },
            ],
          },
          { $eq: ["$is_used", 0] },
        ],
      },
      { invalidated_at: now },
    );
  },
  async createHostelCancellationOtps1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_otps",
      [
        {
          student_id: number(p[0]),
          context_hash: p[1],
          parent_email: p[2],
          otp_hash: p[3],
          expires_at: stamp(new Date(Date.now() + number(p[4]) * 60000)),
          attempts: 0,
          max_attempts: p[5],
          resend_count: 1,
          last_sent_at: now,
        },
      ],
      "insert",
      [],
    );
  },
  async updateHostelCancellationOtps2(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { invalidated_at: now },
    );
  },
  async readHostelCancellationOtps3(store, p, ctx, now) {
    return store.read("hostel_cancellation_otps", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$student_id", { $literal: number(p[0]) }] },
                  { $eq: [{ $ifNull: ["$invalidated_at", null] }, null] },
                ],
              },
              { $eq: ["$is_used", 0] },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_otps: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_otps.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_otps", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationOtps3(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { invalidated_at: now },
    );
  },
  async updateHostelCancellationOtps4(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { invalidated_at: now },
    );
  },
  async updateHostelCancellationOtps5(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { invalidated_at: now },
    );
  },
  async updateHostelCancellationOtps6(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      {
        attempts: { $literal: p[0] },
        invalidated_at: { $switch: { branches: [{ case: { $literal: p[1] }, then: now }], default: null } },
      },
    );
  },
  async updateHostelCancellationOtps7(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { is_verified: 1, verified_at: now, verification_token_hash: { $literal: p[0] } },
    );
  },
  async readStudents14(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          status: { $ifNull: ["$students.status", null] },
          admission_status: { $ifNull: ["$students.admission_status", null] },
        },
      },
    ]);
  },
  async readHostelCancellationRequests15(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              {
                $in: ["$final_cancellation_status", ["In Progress", "Completed"]],
              },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$hostel_cancellation_requests.id", null] },
          cancellation_code: { $ifNull: ["$hostel_cancellation_requests.cancellation_code", null] },
        },
      },
    ]);
  },
  async readHostelCancellationOtps4(store, p, ctx, now) {
    return store.read("hostel_cancellation_otps", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$student_id", { $literal: number(p[0]) }] },
                      { $eq: [{ $ifNull: ["$invalidated_at", null] }, null] },
                    ],
                  },
                  { $eq: ["$is_used", 0] },
                ],
              },
              { $eq: ["$is_verified", 1] },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_otps: "$$ROOT" } },

      { $set: { order0: "$hostel_cancellation_otps.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$hostel_cancellation_otps", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateHostelCancellationOtps8(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { invalidated_at: now },
    );
  },
  async createHostelCancellationRequests1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_requests",
      [
        {
          cancellation_code: p[0],
          student_id: number(p[1]),
          hostel_name: p[2],
          room_id: number(p[3]),
          room_no: p[4],
          block: p[5],
          bed_no: number(p[6]),
          permanent_address: p[7],
          expected_leaving_date: p[8],
          cancellation_reason: p[9],
          student_confirmed: 1,
          refund_method: p[10],
          parent_email: p[11],
          parent_verified: 1,
          parent_verified_at: p[12],
          overall_status: "Pending Rector Approval",
          parent_verification_status: "Verified",
          rector_approval_status: "Pending",
          room_inspection_status: "Pending",
          key_submission_status: "Pending",
          admin_approval_status: "Pending",
          financial_clearance_status: "Pending",
          security_checkout_status: "Not Ready",
          refund_status: "Not Initiated",
          final_cancellation_status: "In Progress",
        },
      ],
      "insert",
      [],
    );
  },
  async updateHostelCancellationOtps9(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_otps",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { is_used: 1, used_for_request_id: { $literal: p[0] } },
    );
  },
  async updateStudents6(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { admission_status: "Pending Cancellation" },
    );
  },
  async createHostelCancellationFinancials2(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_financials",
      [
        {
          cancellation_id: number(p[0]),
          total_hostel_fees: p[1],
          total_fees_paid: p[2],
          refund_eligible_payments: p[3],
          security_deposit: p[4],
          pending_hostel_fees: p[5],
          pending_electricity_charges: p[6],
          damage_charges: 0.0,
          other_deductions: 0.0,
          total_deductions: p[7],
          max_razorpay_refundable: p[8],
          calculated_refundable_amount: number(p[9]),
          final_refundable_amount: number(p[10]),
          clearance_status: "Pending",
        },
      ],
      "insert",
      [],
    );
  },
};
