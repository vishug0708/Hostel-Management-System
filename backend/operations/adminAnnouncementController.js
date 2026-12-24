const { number, array, criteria, pattern } = require("../config/model");
module.exports = {
  async readAnnouncements1(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        notDeleted: [0, (args) => ({ $eq: [{ $ifNull: ["$a.deleted_at", null] }, null] })],
        search: [
          2,
          (args) => ({
            $or: [
              {
                $regexMatch: {
                  input: { $convert: { input: "$a.title", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[0]) },
                  options: "i",
                },
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$a.announcement_code", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[1]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
        category: [1, (args) => ({ $eq: ["$a.category", { $literal: args[0] }] })],
        status: [1, (args) => ({ $eq: ["$a.status", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("announcements", [
      { $replaceWith: { a: "$$ROOT" } },
      {
        $lookup: {
          from: "admins",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.a.created_by"] } } }],
          as: "adm",
        },
      },
      { $unwind: { path: "$adm", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      {
        $lookup: {
          from: "announcement_attachments",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { att: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$att.announcement_id", "$$parent.a.id"] } } },
            { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, att: { $first: "$att" } } }] } },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      {
        $lookup: {
          from: "announcement_recipients",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { ar: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$ar.announcement_id", "$$parent.a.id"] } } },
            { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, ar: { $first: "$ar" } } }] } },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub1",
        },
      },
      {
        $lookup: {
          from: "announcement_recipients",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { ar: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [{ $eq: ["$ar.announcement_id", "$$parent.a.id"] }, { $eq: ["$ar.is_read", 1] }],
                },
              },
            },
            { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, ar: { $first: "$ar" } } }] } },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub2",
        },
      },
      { $set: { order0: { $ifNull: ["$a.published_at", "$a.publish_at", "$a.created_at"] }, order1: "$a.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$a.id", null] },
          announcement_code: { $ifNull: ["$a.announcement_code", null] },
          title: { $ifNull: ["$a.title", null] },
          description: { $ifNull: [{ $ifNull: ["$a.description", "$a.message"] }, null] },
          category: { $ifNull: ["$a.category", null] },
          priority: { $ifNull: ["$a.priority", null] },
          audience_type: { $ifNull: ["$a.audience_type", null] },
          status: { $ifNull: ["$a.status", null] },
          send_email: { $ifNull: ["$a.send_email", null] },
          publish_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.publish_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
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
          expires_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.expires_at", to: "date", onError: null, onNull: null } },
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
                  date: { $convert: { input: "$a.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          updated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.updated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          created_by_name: { $ifNull: ["$adm.name", null] },
          attachment_count: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, 0] }, null] },
          total_recipients: { $ifNull: [{ $ifNull: [{ $first: "$sub1.scalar" }, 0] }, null] },
          read_recipients: { $ifNull: [{ $ifNull: [{ $first: "$sub2.scalar" }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncements2(store, p, ctx, now) {
    return store.read("announcements", [
      { $match: { $expr: { $eq: [{ $ifNull: ["$deleted_at", null] }, null] } } },
      { $replaceWith: { announcements: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcements.status", "Published"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcements.status", "Scheduled"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcements.status", "Draft"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total4: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcements.status", "Expired"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total5: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcements.status", "Archived"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                announcements: { $first: "$announcements" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalAnnouncements: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          publishedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          scheduledCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          draftCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          expiredCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          archivedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncements3(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { a: "$$ROOT" } },
      {
        $lookup: {
          from: "admins",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.a.created_by"] } } }],
          as: "adm",
        },
      },
      { $unwind: { path: "$adm", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$a.id", null] },
          announcement_code: { $ifNull: ["$a.announcement_code", null] },
          title: { $ifNull: ["$a.title", null] },
          description: { $ifNull: [{ $ifNull: ["$a.description", "$a.message"] }, null] },
          category: { $ifNull: ["$a.category", null] },
          priority: { $ifNull: ["$a.priority", null] },
          audience_type: { $ifNull: ["$a.audience_type", null] },
          status: { $ifNull: ["$a.status", null] },
          created_by: { $ifNull: ["$a.created_by", null] },
          send_email: { $ifNull: ["$a.send_email", null] },
          publish_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.publish_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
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
          expires_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.expires_at", to: "date", onError: null, onNull: null } },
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
                  date: { $convert: { input: "$a.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          updated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$a.updated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          created_by_name: { $ifNull: ["$adm.name", null] },
          created_by_email: { $ifNull: ["$adm.email", null] },
        },
      },
    ]);
  },
  async readAnnouncementAttachments1(store, p, ctx, now) {
    return store.read("announcement_attachments", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_attachments: "$$ROOT" } },

      { $set: { order0: "$announcement_attachments.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$announcement_attachments.id", null] },
          announcement_id: { $ifNull: ["$announcement_attachments.announcement_id", null] },
          original_name: { $ifNull: ["$announcement_attachments.original_name", null] },
          mime_type: { $ifNull: ["$announcement_attachments.mime_type", null] },
          file_size: { $ifNull: ["$announcement_attachments.file_size", null] },
          storage_provider: { $ifNull: ["$announcement_attachments.storage_provider", null] },
          uploaded_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$announcement_attachments.uploaded_at",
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
  async readAnnouncementRecipients1(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_recipients: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcement_recipients.is_read", 1] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcement_recipients.is_read", 0] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                announcement_recipients: { $first: "$announcement_recipients" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalRecipients: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          readCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          unreadCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncementEmailJobs1(store, p, ctx, now) {
    return store.read("announcement_email_jobs", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_email_jobs: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "sent"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $in: ["$announcement_email_jobs.delivery_status", ["pending", "processing"]],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "failed"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                total4: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "skipped"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                announcement_email_jobs: { $first: "$announcement_email_jobs" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalJobs: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          sentCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          pendingCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          failedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          skippedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async createAnnouncements1(store, p, ctx, now) {
    return store.add(
      "announcements",
      [
        {
          announcement_code: p[0],
          title: p[1],
          message: p[2],
          description: p[3],
          category: p[4],
          priority: p[5],
          audience_type: p[6],
          status: p[7],
          created_by: number(p[8]),
          announcement_date: p[9],
          publish_at: p[10],
          expires_at: p[11],
          send_email: p[12],
          attachment: p[13],
        },
      ],
      "insert",
      [],
    );
  },
  async createAnnouncementAttachments1(store, p, ctx, now) {
    return store.add(
      "announcement_attachments",
      [
        {
          announcement_id: number(p[0]),
          original_name: p[1],
          stored_name: p[2],
          storage_path: p[3],
          storage_provider: p[4],
          mime_type: p[5],
          file_size: p[6],
        },
      ],
      "insert",
      [],
    );
  },
  async readAnnouncements4(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$announcements.id", null] },
          announcement_code: { $ifNull: ["$announcements.announcement_code", null] },
          status: { $ifNull: ["$announcements.status", null] },
          audience_type: { $ifNull: ["$announcements.audience_type", null] },
          send_email: { $ifNull: ["$announcements.send_email", null] },
          published_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$announcements.published_at", to: "date", onError: null, onNull: null },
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
  async readAnnouncementAttachments2(store, p, ctx, now) {
    return store.read("announcement_attachments", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$announcement_id", { $literal: number(p[0]) }] },
              { $in: ["$id", { $literal: array(p[1], true) }] },
            ],
          },
        },
      },
      { $replaceWith: { announcement_attachments: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$announcement_attachments.id", null] },
          storage_path: { $ifNull: ["$announcement_attachments.storage_path", null] },
        },
      },
    ]);
  },
  async removeAnnouncementAttachments1(store, p, ctx, now) {
    return store.remove("announcement_attachments", {
      $and: [
        { $eq: ["$announcement_id", { $literal: number(p[0]) }] },
        { $in: ["$id", { $literal: array(p[1], true) }] },
      ],
    });
  },
  async readAnnouncementAttachments3(store, p, ctx, now) {
    return store.read("announcement_attachments", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_attachments: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                announcement_attachments: { $first: "$announcement_attachments" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { cnt: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async createAnnouncementAttachments2(store, p, ctx, now) {
    return store.add(
      "announcement_attachments",
      [
        {
          announcement_id: number(p[0]),
          original_name: p[1],
          stored_name: p[2],
          storage_path: p[3],
          storage_provider: p[4],
          mime_type: p[5],
          file_size: p[6],
        },
      ],
      "insert",
      [],
    );
  },
  async readAnnouncementAttachments4(store, p, ctx, now) {
    return store.read("announcement_attachments", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_attachments: "$$ROOT" } },

      { $set: { order0: "$announcement_attachments.id" } },
      { $sort: { order0: 1 } },
      { $limit: 1 },
      { $replaceWith: { original_name: { $ifNull: ["$announcement_attachments.original_name", null] } } },
    ]);
  },
  async updateAnnouncements1(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[7]) }] },
      {
        title: { $literal: p[0] },
        message: { $literal: p[1] },
        description: { $literal: p[2] },
        category: { $literal: p[3] },
        priority: { $literal: p[4] },
        expires_at: { $literal: p[5] },
        attachment: { $literal: p[6] },
      },
    );
  },
  async updateAnnouncements2(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[11]) }] },
      {
        title: { $literal: p[0] },
        message: { $literal: p[1] },
        description: { $literal: p[2] },
        category: { $literal: p[3] },
        priority: { $literal: p[4] },
        audience_type: { $literal: p[5] },
        status: { $literal: p[6] },
        publish_at: { $literal: p[7] },
        expires_at: { $literal: p[8] },
        send_email: { $literal: p[9] },
        attachment: { $literal: p[10] },
      },
    );
  },
  async readAnnouncements5(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      { $replaceWith: { send_email: { $ifNull: ["$announcements.send_email", null] } } },
    ]);
  },
  async readAnnouncements6(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$announcements.id", null] },
          status: { $ifNull: ["$announcements.status", null] },
          expires_at_utc: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d %H:%M:%S",
                  date: {
                    $convert: { input: "$announcements.expires_at", to: "date", onError: null, onNull: null },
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
  async updateAnnouncements3(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { status: "Scheduled", publish_at: { $literal: p[0] }, scheduler_claim_token: null },
    );
  },
  async readAnnouncements7(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { status: { $ifNull: ["$announcements.status", null] } } },
    ]);
  },
  async updateAnnouncements4(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { status: "Draft", publish_at: null, scheduler_claim_token: null },
    );
  },
  async readAnnouncements8(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { status: { $ifNull: ["$announcements.status", null] } } },
    ]);
  },
  async updateAnnouncements5(store, p, ctx, now) {
    return store.change("announcements", { $eq: ["$id", { $literal: number(p[0]) }] }, { status: "Archived" });
  },
  async readAnnouncements9(store, p, ctx, now) {
    return store.read("announcements", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: [{ $ifNull: ["$deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $replaceWith: { announcements: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$announcements.id", null] },
          status: { $ifNull: ["$announcements.status", null] },
        },
      },
    ]);
  },
  async updateAnnouncements6(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { deleted_at: now, scheduler_claim_token: null },
    );
  },
  async updateAnnouncementEmailJobs1(store, p, ctx, now) {
    return store.change(
      "announcement_email_jobs",
      {
        $and: [
          { $eq: ["$announcement_id", { $literal: number(p[0]) }] },
          { $in: ["$delivery_status", ["pending", "failed"]] },
        ],
      },
      {
        delivery_status: "skipped",
        next_retry_at: null,
        last_error: "Cancelled because announcement was deleted.",
      },
    );
  },
  async updateAnnouncementRecipients1(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      {
        $and: [
          { $eq: ["$announcement_id", { $literal: number(p[0]) }] },
          { $eq: ["$email_status", "pending"] },
        ],
      },
      { email_status: "skipped" },
    );
  },
  async readAnnouncementRecipients2(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        announcement_id: [1, (args) => ({ $eq: ["$ar.announcement_id", { $literal: number(args[0]) }] })],
        read: [0, (args) => ({ $eq: ["$ar.is_read", 1] })],
        unread: [0, (args) => ({ $eq: ["$ar.is_read", 0] })],
        search_1246: [
          3,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $regexMatch: {
                      input: {
                        $convert: { input: "$ar.recipient_name", to: "string", onNull: "", onError: "" },
                      },
                      regex: { $literal: pattern(args[0]) },
                      options: "i",
                    },
                  },
                  {
                    $regexMatch: {
                      input: {
                        $convert: { input: "$ar.recipient_email", to: "string", onNull: "", onError: "" },
                      },
                      regex: { $literal: pattern(args[1]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: {
                    $convert: { input: "$ar.hostel_room_label", to: "string", onNull: "", onError: "" },
                  },
                  regex: { $literal: pattern(args[2]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcement_email_jobs",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$announcement_recipient_id", "$$parent.ar.id"] } } }],
          as: "j",
        },
      },
      { $unwind: { path: "$j", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      { $set: { order0: "$ar.is_read", order1: "$ar.recipient_role", order2: "$ar.recipient_name" } },
      { $sort: { order0: -1, order1: 1, order2: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$ar.id", null] },
          recipient_role: { $ifNull: ["$ar.recipient_role", null] },
          recipient_id: { $ifNull: ["$ar.recipient_id", null] },
          recipient_name: { $ifNull: ["$ar.recipient_name", null] },
          recipient_email: { $ifNull: ["$ar.recipient_email", null] },
          hostel_room_label: { $ifNull: ["$ar.hostel_room_label", null] },
          is_read: { $ifNull: ["$ar.is_read", null] },
          read_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$ar.read_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          email_status: { $ifNull: ["$ar.email_status", null] },
          email_sent_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$ar.email_sent_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          job_status: { $ifNull: ["$j.delivery_status", null] },
          attempt_count: { $ifNull: ["$j.attempt_count", null] },
          provider_message_id: { $ifNull: ["$j.provider_message_id", null] },
          last_error: { $ifNull: ["$j.last_error", null] },
        },
      },
    ]);
  },
  async readAnnouncementRecipients3(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_recipients: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcement_recipients.is_read", 1] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$announcement_recipients.is_read", 0] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                announcement_recipients: { $first: "$announcement_recipients" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalRecipients: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          readCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          unreadCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncementEmailJobs2(store, p, ctx, now) {
    return store.read("announcement_email_jobs", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_email_jobs: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "sent"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $in: ["$announcement_email_jobs.delivery_status", ["pending", "processing"]],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "failed"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                total4: {
                  $sum: {
                    $switch: {
                      branches: [
                        { case: { $eq: ["$announcement_email_jobs.delivery_status", "skipped"] }, then: 1 },
                      ],
                      default: 0,
                    },
                  },
                },
                announcement_email_jobs: { $first: "$announcement_email_jobs" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          totalJobs: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          sentCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          pendingCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          failedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          skippedCount: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncementAttachments5(store, p, ctx, now) {
    return store.read("announcement_attachments", [
      { $replaceWith: { att: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.att.announcement_id"] } } }],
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
                  { $eq: ["$att.id", { $literal: number(p[0]) }] },
                  { $eq: ["$att.announcement_id", { $literal: number(p[1]) }] },
                ],
              },
              { $eq: [{ $ifNull: ["$a.deleted_at", null] }, null] },
            ],
          },
        },
      },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$att.id", null] },
          original_name: { $ifNull: ["$att.original_name", null] },
          storage_path: { $ifNull: ["$att.storage_path", null] },
          mime_type: { $ifNull: ["$att.mime_type", null] },
        },
      },
    ]);
  },
};
