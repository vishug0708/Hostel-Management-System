const { number, criteria } = require("../config/model");
module.exports = {
  async readAnnouncementEmailJobs3(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      { announcement_id: [1, (args) => ({ $eq: ["$j.announcement_id", { $literal: number(args[0]) }] })] },
      false,
    );
    return store.read("announcement_email_jobs", [
      { $replaceWith: { j: "$$ROOT" } },
      {
        $lookup: {
          from: "announcement_recipients",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.j.announcement_recipient_id"] } } }],
          as: "ar",
        },
      },
      { $unwind: { path: "$ar", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.j.announcement_id"] } } }],
          as: "a",
        },
      },
      { $unwind: { path: "$a", preserveNullAndEmptyArrays: false } },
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
                          { $eq: [{ $ifNull: ["$a.deleted_at", null] }, null] },
                          { $eq: ["$a.status", "Published"] },
                        ],
                      },
                      {
                        $or: [
                          { $eq: [{ $ifNull: ["$a.expires_at", null] }, null] },
                          {
                            $and: [
                              { $ne: [{ $ifNull: ["$a.expires_at", null] }, null] },
                              { $ne: [{ $ifNull: [now, null] }, null] },
                              { $gt: ["$a.expires_at", now] },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                  {
                    $or: [
                      { $eq: ["$j.delivery_status", "pending"] },
                      {
                        $and: [
                          {
                            $and: [
                              {
                                $and: [
                                  { $eq: ["$j.delivery_status", "failed"] },
                                  {
                                    $and: [
                                      { $ne: [{ $ifNull: ["$j.attempt_count", null] }, null] },
                                      { $ne: [{ $ifNull: ["$j.max_attempts", null] }, null] },
                                      { $lt: ["$j.attempt_count", "$j.max_attempts"] },
                                    ],
                                  },
                                ],
                              },
                              { $not: [{ $eq: [{ $ifNull: ["$j.next_retry_at", null] }, null] }] },
                            ],
                          },
                          {
                            $and: [
                              { $ne: [{ $ifNull: ["$j.next_retry_at", null] }, null] },
                              { $ne: [{ $ifNull: [now, null] }, null] },
                              { $lte: ["$j.next_retry_at", now] },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
              filters,
            ],
          },
        },
      },
      { $set: { order0: "$j.id" } },
      { $sort: { order0: 1 } },
      { $limit: number(p[0]) },
      {
        $replaceWith: {
          job_id: { $ifNull: ["$j.id", null] },
          announcement_id: { $ifNull: ["$j.announcement_id", null] },
          announcement_recipient_id: { $ifNull: ["$j.announcement_recipient_id", null] },
          recipient_role: { $ifNull: ["$j.recipient_role", null] },
          recipient_user_id: { $ifNull: ["$j.recipient_user_id", null] },
          recipient_email: { $ifNull: ["$j.recipient_email", null] },
          attempt_count: { $ifNull: ["$j.attempt_count", null] },
          max_attempts: { $ifNull: ["$j.max_attempts", null] },
          recipient_name: { $ifNull: ["$ar.recipient_name", null] },
          announcement_code: { $ifNull: ["$a.announcement_code", null] },
          title: { $ifNull: ["$a.title", null] },
          description: { $ifNull: [{ $ifNull: ["$a.description", "$a.message"] }, null] },
          category: { $ifNull: ["$a.category", null] },
          priority: { $ifNull: ["$a.priority", null] },
          published_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.published_at", to: "date", onError: null, onNull: null } },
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
  async updateAnnouncementEmailJobs2(store, p, ctx, now) {
    return store.change(
      "announcement_email_jobs",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $in: ["$delivery_status", ["pending", "failed"]] },
        ],
      },
      { delivery_status: "processing", updated_at: now },
    );
  },
  async updateAnnouncementEmailJobs3(store, p, ctx, now) {
    return store.change(
      "announcement_email_jobs",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        delivery_status: "skipped",
        next_retry_at: null,
        last_error: "Missing or invalid recipient email address.",
      },
    );
  },
  async updateAnnouncementRecipients2(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { email_status: "skipped" },
    );
  },
  async updateAnnouncementEmailJobs4(store, p, ctx, now) {
    return store.change(
      "announcement_email_jobs",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      {
        delivery_status: "sent",
        attempt_count: { $add: ["$attempt_count", 1] },
        sent_at: now,
        next_retry_at: null,
        provider_message_id: { $literal: p[0] },
        last_error: null,
      },
    );
  },
  async updateAnnouncementRecipients3(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { email_status: "sent", email_sent_at: now },
    );
  },
  async updateAnnouncementEmailJobs5(store, p, ctx, now) {
    return store.change(
      "announcement_email_jobs",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      {
        delivery_status: "failed",
        attempt_count: { $literal: number(p[0]) },
        next_retry_at: { $literal: ctx.optRetry },
        last_error: { $literal: p[1] },
      },
    );
  },
  async updateAnnouncementRecipients4(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { email_status: "failed" },
    );
  },
};
