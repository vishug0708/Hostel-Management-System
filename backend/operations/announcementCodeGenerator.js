const { number } = require("../config/model");
module.exports = {
  async readAnnouncementSequences1(store, p, ctx, now) {
    return store.read("announcement_sequences", [
      { $match: { $expr: { $eq: ["$seq_key", "ANNOUNCEMENT_CODE"] } } },
      { $replaceWith: { announcement_sequences: "$$ROOT" } },

      { $replaceWith: { last_number: { $ifNull: ["$announcement_sequences.last_number", null] } } },
    ]);
  },
  async readAnnouncements11(store, p, ctx, now) {
    return store.read("announcements", [
      { $replaceWith: { announcements: "$$ROOT" } },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $max: "$announcements.id" },
                announcements: { $first: "$announcements" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { maxId: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async createAnnouncementSequences1(store, p, ctx, now) {
    return store.add(
      "announcement_sequences",
      [{ seq_key: "ANNOUNCEMENT_CODE", last_number: number(p[0]) }],
      "insert",
      [],
    );
  },
  async updateAnnouncementSequences1(store, p, ctx, now) {
    return store.change(
      "announcement_sequences",
      { $eq: ["$seq_key", "ANNOUNCEMENT_CODE"] },
      { last_number: { $literal: number(p[0]) } },
    );
  },
};
