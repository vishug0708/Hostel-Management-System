const { number } = require("../config/model");
module.exports = {
  async readAnnouncementAttachments8(store, p, ctx, now) {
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
        $lookup: {
          from: "announcement_recipients",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $and: [
                        { $eq: ["$announcement_id", "$$parent.a.id"] },
                        { $eq: ["$recipient_role", "student"] },
                      ],
                    },
                    { $eq: ["$recipient_id", { $literal: number(p[0]) }] },
                  ],
                },
              },
            },
          ],
          as: "ar",
        },
      },
      { $unwind: { path: "$ar", preserveNullAndEmptyArrays: false } },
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
                          { $eq: ["$att.id", { $literal: number(p[1]) }] },
                          { $eq: ["$att.announcement_id", { $literal: number(p[2]) }] },
                        ],
                      },
                      { $eq: [{ $ifNull: ["$a.deleted_at", null] }, null] },
                    ],
                  },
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
        },
      },
      { $limit: 1 },
      {
        $replaceWith: {
          original_name: { $ifNull: ["$att.original_name", null] },
          storage_path: { $ifNull: ["$att.storage_path", null] },
          mime_type: { $ifNull: ["$att.mime_type", null] },
        },
      },
    ]);
  },
};
