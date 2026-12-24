const { number } = require("../config/model");
module.exports = {
  async readVisitorRequests13(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_requests.id", null] },
          rector_status: { $ifNull: ["$visitor_requests.rector_status", null] },
          visit_status: { $ifNull: ["$visitor_requests.visit_status", null] },
          visit_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: {
                      input: "$visitor_requests.visit_date",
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
          scheduled_exit_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$visitor_requests.scheduled_exit_time", null] }, null] },
                  {
                    $substrBytes: [
                      {
                        $convert: {
                          input: "$visitor_requests.scheduled_exit_time",
                          to: "string",
                          onNull: "",
                          onError: "",
                        },
                      },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          qr_valid_until: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$visitor_requests.qr_valid_until",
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
  async readVisitorMembers10(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $match: { $expr: { $eq: ["$visitor_request_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_members: "$$ROOT" } },

      { $set: { order0: "$visitor_members.visitor_number" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_members.id", null] },
          visit_status: { $ifNull: ["$visitor_members.visit_status", null] },
          actual_entry_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$visitor_members.actual_entry_time",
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
          actual_exit_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$visitor_members.actual_exit_time",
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
          late_exit_minutes: { $ifNull: ["$visitor_members.late_exit_minutes", null] },
        },
      },
    ]);
  },
  async updateVisitorMembers7(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { visit_status: "Expired" },
    );
  },
  async updateVisitorMembers8(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { visit_status: "Overdue" },
    );
  },
  async updateVisitorRequests4(store, p, ctx, now) {
    return store.change(
      "visitor_requests",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { visit_status: { $literal: p[0] } },
    );
  },
  async createNotifications1(store, p, ctx, now) {
    return store.add(
      "notifications",
      [
        {
          student_id: number(p[0]),
          title: p[1],
          message: p[2],
          type: "General",
          status: "Unread",
          notification_date: now,
        },
      ],
      "insert",
      [],
    );
  },
};
