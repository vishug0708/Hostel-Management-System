const { number } = require("../config/model");
module.exports = {
  async createVisitorMemberPhotos1(store, p, ctx, now) {
    return store.add(
      "visitor_member_photos",
      [
        {
          visitor_member_id: number(p[0]),
          mime_type: p[1],
          file_size: p[2],
          sha256_hash: p[3],
          image_data: p[4],
        },
      ],
      "merge",
      ["mime_type", "file_size", "sha256_hash", "image_data"],
    );
  },
  async updateVisitorMembers9(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        photo_mime: { $literal: p[0] },
        photo_size: { $literal: p[1] },
        photo_sha256: { $literal: p[2] },
        photo_storage: "database",
      },
    );
  },
  async readVisitorMemberPhotos1(store, p, ctx, now) {
    return store.read("visitor_member_photos", [
      { $match: { $expr: { $eq: ["$visitor_member_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_member_photos: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          mime_type: { $ifNull: ["$visitor_member_photos.mime_type", null] },
          file_size: { $ifNull: ["$visitor_member_photos.file_size", null] },
          sha256_hash: { $ifNull: ["$visitor_member_photos.sha256_hash", null] },
          image_data: { $ifNull: ["$visitor_member_photos.image_data", null] },
        },
      },
    ]);
  },
};
