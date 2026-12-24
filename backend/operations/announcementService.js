const { number, array, criteria, pattern } = require("../config/model");
module.exports = {
  async readRooms8(store, p, ctx, now) {
    return store.read("rooms", [
      { $match: { $expr: { $in: ["$id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { rooms: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$rooms.id", null] },
          hostel: { $ifNull: ["$rooms.hostel", null] },
          block: { $ifNull: ["$rooms.block", null] },
          room_no: { $ifNull: ["$rooms.room_no", null] },
        },
      },
    ]);
  },
  async readStudents29(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $in: ["$id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
  async removeAnnouncementTargets1(store, p, ctx, now) {
    return store.remove("announcement_targets", { $eq: ["$announcement_id", { $literal: number(p[0]) }] });
  },
  async createAnnouncementTargets1(store, p, ctx, now) {
    return store.add(
      "announcement_targets",
      [{ announcement_id: number(p[0]), target_type: "hostel", hostel_name: p[1] }],
      "insert",
      [],
    );
  },
  async createAnnouncementTargets2(store, p, ctx, now) {
    return store.add(
      "announcement_targets",
      [{ announcement_id: number(p[0]), target_type: "block", hostel_name: p[1], block_name: p[2] }],
      "insert",
      [],
    );
  },
  async createAnnouncementTargets3(store, p, ctx, now) {
    return store.add(
      "announcement_targets",
      [
        {
          announcement_id: number(p[0]),
          target_type: "room",
          hostel_name: p[1],
          block_name: p[2],
          room_id: number(p[3]),
        },
      ],
      "insert",
      [],
    );
  },
  async createAnnouncementTargets4(store, p, ctx, now) {
    return store.add(
      "announcement_targets",
      [{ announcement_id: number(p[0]), target_type: "student", student_id: number(p[1]) }],
      "insert",
      [],
    );
  },
  async readAnnouncementTargets1(store, p, ctx, now) {
    return store.read("announcement_targets", [
      { $match: { $expr: { $eq: ["$announcement_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { t: "$$ROOT" } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.t.room_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.t.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$t.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$t.id", null] },
          target_type: { $ifNull: ["$t.target_type", null] },
          hostel_name: { $ifNull: ["$t.hostel_name", null] },
          block_name: { $ifNull: ["$t.block_name", null] },
          room_id: { $ifNull: ["$t.room_id", null] },
          student_id: { $ifNull: ["$t.student_id", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          room_block: { $ifNull: ["$r.block", null] },
          room_hostel: { $ifNull: ["$r.hostel", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
        },
      },
    ]);
  },
  async readStudents30(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        hostel: [
          1,
          (args) => ({
            $in: [
              {
                $toLower: {
                  $convert: {
                    input: {
                      $trim: {
                        input: {
                          $convert: {
                            input: {
                              $ifNull: [
                                { $cond: [{ $eq: ["$r.hostel", ""] }, null, "$r.hostel"] },
                                { $cond: [{ $eq: ["$s.hostel", ""] }, null, "$s.hostel"] },
                                "",
                              ],
                            },
                            to: "string",
                            onNull: "",
                            onError: "",
                          },
                        },
                      },
                    },
                    to: "string",
                    onNull: "",
                    onError: "",
                  },
                },
              },
              { $literal: array(args[0], false) },
            ],
          }),
        ],
        hostel_block: [
          2,
          (args) => ({
            $and: [
              {
                $eq: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$r.hostel", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: {
                              $convert: { input: { $literal: args[0] }, to: "string", onNull: "", onError: "" },
                            },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                ],
              },
              {
                $eq: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$r.block", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: {
                              $convert: { input: { $literal: args[1] }, to: "string", onNull: "", onError: "" },
                            },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                ],
              },
            ],
          }),
        ],
        block: [
          1,
          (args) => ({
            $eq: [
              {
                $toLower: {
                  $convert: {
                    input: {
                      $trim: {
                        input: { $convert: { input: "$r.block", to: "string", onNull: "", onError: "" } },
                      },
                    },
                    to: "string",
                    onNull: "",
                    onError: "",
                  },
                },
              },
              {
                $toLower: {
                  $convert: {
                    input: {
                      $trim: {
                        input: {
                          $convert: { input: { $literal: args[0] }, to: "string", onNull: "", onError: "" },
                        },
                      },
                    },
                    to: "string",
                    onNull: "",
                    onError: "",
                  },
                },
              },
            ],
          }),
        ],
        room_id: [1, (args) => ({ $in: ["$ra.room_id", { $literal: array(args[0], true) }] })],
        id: [1, (args) => ({ $in: ["$s.id", { $literal: array(args[0], true) }] })],
      },
      true,
    );
    return store.read("students", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $and: [{ $eq: ["$student_id", "$$parent.s.id"] }, { $eq: ["$status", "Allocated"] }] },
              },
            },
          ],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.room_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      { $set: { order0: "$s.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          student_hostel: { $ifNull: ["$s.hostel", null] },
          room_hostel: { $ifNull: ["$r.hostel", null] },
          room_block: { $ifNull: ["$r.block", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
        },
      },
    ]);
  },
  async readRectors17(store, p, ctx, now) {
    return store.read("rectors", [
      {
        $match: {
          $expr: {
            $eq: [
              {
                $toLower: {
                  $convert: {
                    input: { $ifNull: ["$status", "active"] },
                    to: "string",
                    onNull: "",
                    onError: "",
                  },
                },
              },
              "active",
            ],
          },
        },
      },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $set: { order0: "$rectors.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
        },
      },
    ]);
  },
  async readStaff19(store, p, ctx, now) {
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $eq: [
              {
                $toLower: {
                  $convert: {
                    input: { $ifNull: ["$status", "active"] },
                    to: "string",
                    onNull: "",
                    onError: "",
                  },
                },
              },
              "active",
            ],
          },
        },
      },
      { $replaceWith: { staff: "$$ROOT" } },

      { $set: { order0: "$staff.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          role: { $ifNull: ["$staff.role", null] },
        },
      },
    ]);
  },
  async readInfo3(store, p, ctx, now) {
    return store.read("rooms", [
      {
        $match: {
          $expr: {
            $and: [
              { $not: [{ $eq: [{ $ifNull: ["$hostel", null] }, null] }] },
              {
                $and: [
                  {
                    $ne: [
                      {
                        $ifNull: [
                          {
                            $trim: {
                              input: {
                                $convert: { input: "$hostel", to: "string", onNull: "", onError: "" },
                              },
                            },
                          },
                          null,
                        ],
                      },
                      null,
                    ],
                  },
                  { $ne: [{ $ifNull: ["", null] }, null] },
                  {
                    $ne: [
                      {
                        $trim: {
                          input: {
                            $convert: { input: "$hostel", to: "string", onNull: "", onError: "" },
                          },
                        },
                      },
                      "",
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { rooms: "$$ROOT" } },

      {
        $replaceWith: {
          hostel: {
            $ifNull: [
              {
                $trim: {
                  input: { $convert: { input: "$rooms.hostel", to: "string", onNull: "", onError: "" } },
                },
              },
              null,
            ],
          },
        },
      },
      { $group: { _id: "$$ROOT" } },
      { $replaceWith: "$_id" },
      { $sort: { hostel: 1 } },
      {
        $unionWith: {
          coll: "students",
          pipeline: [
            { $replaceWith: { students: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    { $not: [{ $eq: [{ $ifNull: ["$students.hostel", null] }, null] }] },
                    {
                      $and: [
                        {
                          $ne: [
                            {
                              $ifNull: [
                                {
                                  $trim: {
                                    input: {
                                      $convert: {
                                        input: "$students.hostel",
                                        to: "string",
                                        onNull: "",
                                        onError: "",
                                      },
                                    },
                                  },
                                },
                                null,
                              ],
                            },
                            null,
                          ],
                        },
                        { $ne: [{ $ifNull: ["", null] }, null] },
                        {
                          $ne: [
                            {
                              $trim: {
                                input: {
                                  $convert: {
                                    input: "$students.hostel",
                                    to: "string",
                                    onNull: "",
                                    onError: "",
                                  },
                                },
                              },
                            },
                            "",
                          ],
                        },
                      ],
                    },
                  ],
                },
              },
            },
            {
              $replaceWith: {
                hostel: {
                  $ifNull: [
                    {
                      $trim: {
                        input: {
                          $convert: { input: "$students.hostel", to: "string", onNull: "", onError: "" },
                        },
                      },
                    },
                    null,
                  ],
                },
              },
            },
            { $group: { _id: "$$ROOT" } },
            { $replaceWith: "$_id" },
            { $sort: { hostel: 1 } },
          ],
        },
      },
      { $group: { _id: "$hostel" } },
      { $project: { _id: 0, hostel: "$_id" } },
      { $sort: { hostel: 1 } },
    ]);
  },
  async readRooms9(store, p, ctx, now) {
    return store.read("rooms", [
      {
        $match: {
          $expr: {
            $and: [
              { $not: [{ $eq: [{ $ifNull: ["$block", null] }, null] }] },
              {
                $and: [
                  {
                    $ne: [
                      {
                        $ifNull: [
                          {
                            $trim: {
                              input: {
                                $convert: { input: "$block", to: "string", onNull: "", onError: "" },
                              },
                            },
                          },
                          null,
                        ],
                      },
                      null,
                    ],
                  },
                  { $ne: [{ $ifNull: ["", null] }, null] },
                  {
                    $ne: [
                      {
                        $trim: {
                          input: { $convert: { input: "$block", to: "string", onNull: "", onError: "" } },
                        },
                      },
                      "",
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { rooms: "$$ROOT" } },

      {
        $set: {
          order0: {
            $trim: { input: { $convert: { input: "$rooms.hostel", to: "string", onNull: "", onError: "" } } },
          },
          order1: {
            $trim: { input: { $convert: { input: "$rooms.block", to: "string", onNull: "", onError: "" } } },
          },
        },
      },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          hostel_name: {
            $ifNull: [
              {
                $trim: {
                  input: { $convert: { input: "$rooms.hostel", to: "string", onNull: "", onError: "" } },
                },
              },
              null,
            ],
          },
          block_name: {
            $ifNull: [
              {
                $trim: {
                  input: { $convert: { input: "$rooms.block", to: "string", onNull: "", onError: "" } },
                },
              },
              null,
            ],
          },
        },
      },
      { $group: { _id: "$$ROOT" } },
      { $replaceWith: "$_id" },
      { $sort: { hostel_name: 1, block_name: 1 } },
    ]);
  },
  async readRooms10(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { r: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$room_id", "$$parent.r.id"] } } }],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: ["$r.id", "$r.hostel", "$r.block", "$r.room_no", "$r.status"],
          total0: {
            $sum: {
              $cond: [
                {
                  $ne: [
                    {
                      $ifNull: [
                        {
                          $switch: {
                            branches: [{ case: { $eq: ["$ra.status", "Allocated"] }, then: 1 }],
                            default: null,
                          },
                        },
                        null,
                      ],
                    },
                    null,
                  ],
                },
                1,
                0,
              ],
            },
          },
          r: { $first: "$r" },
          ra: { $first: "$ra" },
        },
      },
      { $set: { order0: "$r.hostel", order1: "$r.block", order2: "$r.room_no" } },
      { $sort: { order0: 1, order1: 1, order2: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$r.id", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          block: { $ifNull: ["$r.block", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          status: { $ifNull: ["$r.status", null] },
          occupied_beds: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
        },
      },
    ]);
  },
  async readStudents31(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        search: [
          4,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[0]) },
                          options: "i",
                        },
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[1]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$s.mobile", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[2]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$s.id", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[3]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("students", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: { $and: [{ $eq: ["$student_id", "$$parent.s.id"] }, { $eq: ["$status", "Allocated"] }] },
              },
            },
          ],
          as: "ra",
        },
      },
      { $unwind: { path: "$ra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ra.room_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: filters } },
      { $set: { order0: "$s.name", order1: "$s.id" } },
      { $sort: { order0: 1, order1: 1 } },
      { $limit: 250 },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          hostel: {
            $ifNull: [
              { $ifNull: [{ $cond: [{ $eq: ["$r.hostel", ""] }, null, "$r.hostel"] }, "$s.hostel"] },
              null,
            ],
          },
          block: { $ifNull: ["$r.block", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
        },
      },
    ]);
  },
  async readAnnouncements13(store, p, ctx, now) {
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
          title: { $ifNull: ["$announcements.title", null] },
          description: { $ifNull: ["$announcements.description", null] },
          audience_type: { $ifNull: ["$announcements.audience_type", null] },
          status: { $ifNull: ["$announcements.status", null] },
          send_email: { $ifNull: ["$announcements.send_email", null] },
          publish_at_utc: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d %H:%M:%S",
                  date: {
                    $convert: { input: "$announcements.publish_at", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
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
  async createAnnouncementRecipients1(store, p, ctx, now) {
    return store.add(
      "announcement_recipients",
      [
        {
          announcement_id: number(p[0]),
          recipient_role: p[1],
          recipient_id: number(p[2]),
          recipient_name: p[3],
          recipient_email: p[4],
          hostel_room_label: p[5],
          is_read: 0,
          email_status: p[6],
        },
      ],
      "ignore",
      [],
    );
  },
  async createAnnouncementEmailJobs1(store, p, ctx, now) {
    return store.add(
      "announcement_email_jobs",
      [
        {
          announcement_id: number(p[0]),
          announcement_recipient_id: number(p[1]),
          recipient_role: p[2],
          recipient_user_id: number(p[3]),
          recipient_email: p[4],
          idempotency_key: p[5],
          delivery_status: p[6],
          last_error: p[7],
        },
      ],
      "ignore",
      [],
    );
  },
  async updateAnnouncements10(store, p, ctx, now) {
    return store.change(
      "announcements",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      {
        status: { $literal: p[0] },
        published_at: { $ifNull: ["$published_at", now] },
        publish_at: { $ifNull: ["$publish_at", now] },
        announcement_date: {
          $dateToString: {
            format: "%Y-%m-%d",
            date: {
              $convert: {
                input: {
                  $dateToString: {
                    format: "%Y-%m-%d %H:%M:%S",
                    date: {
                      $dateAdd: {
                        startDate: { $convert: { input: now, to: "date", onError: null, onNull: null } },
                        unit: "minute",
                        amount: 330,
                      },
                    },
                    onNull: null,
                  },
                },
                to: "date",
                onError: null,
                onNull: null,
              },
            },
            onNull: null,
          },
        },
        scheduler_claim_token: null,
      },
    );
  },
  async readAnnouncementRecipients4(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ar.announcement_id"] } } }],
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
                          { $eq: ["$ar.recipient_role", { $literal: p[0] }] },
                          { $eq: ["$ar.recipient_id", { $literal: number(p[1]) }] },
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
        $set: {
          order0: {
            $switch: { branches: [{ case: { $eq: ["$a.priority", "Urgent"] }, then: 1 }], default: 2 },
          },
          order1: { $ifNull: ["$a.published_at", "$a.created_at"] },
          order2: "$a.id",
        },
      },
      { $sort: { order0: 1, order1: -1, order2: -1 } },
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
          attachment_count: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, 0] }, null] },
        },
      },
    ]);
  },
  async readAnnouncementRecipients5(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ar.announcement_id"] } } }],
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
                          {
                            $and: [
                              { $eq: ["$ar.recipient_role", { $literal: p[0] }] },
                              { $eq: ["$ar.recipient_id", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$ar.is_read", 0] },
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
      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, ar: { $first: "$ar" }, a: { $first: "$a" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { unreadCount: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readAnnouncementRecipients6(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ar.announcement_id"] } } }],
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
                          {
                            $and: [
                              { $eq: ["$ar.recipient_role", { $literal: p[0] }] },
                              { $eq: ["$ar.recipient_id", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$a.id", { $literal: number(p[2]) }] },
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
          id: { $ifNull: ["$a.id", null] },
          announcement_code: { $ifNull: ["$a.announcement_code", null] },
          title: { $ifNull: ["$a.title", null] },
          description: { $ifNull: [{ $ifNull: ["$a.description", "$a.message"] }, null] },
          category: { $ifNull: ["$a.category", null] },
          priority: { $ifNull: ["$a.priority", null] },
          audience_type: { $ifNull: ["$a.audience_type", null] },
          status: { $ifNull: ["$a.status", null] },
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
          recipient_record_id: { $ifNull: ["$ar.id", null] },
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
        },
      },
    ]);
  },
  async updateAnnouncementRecipients5(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$is_read", 0] }] },
      { is_read: 1, read_at: { $ifNull: ["$read_at", now] } },
    );
  },
  async readAnnouncementRecipients7(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { announcement_recipients: "$$ROOT" } },

      {
        $replaceWith: {
          is_read: { $ifNull: ["$announcement_recipients.is_read", null] },
          read_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$announcement_recipients.read_at",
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
  async readAnnouncementAttachments9(store, p, ctx, now) {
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
  async readAnnouncementRecipients8(store, p, ctx, now) {
    return store.read("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ar.announcement_id"] } } }],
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
                          {
                            $and: [
                              { $eq: ["$ar.recipient_role", { $literal: p[0] }] },
                              { $eq: ["$ar.recipient_id", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$a.id", { $literal: number(p[2]) }] },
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
      { $replaceWith: { id: { $ifNull: ["$ar.id", null] } } },
    ]);
  },
  async updateAnnouncementRecipients6(store, p, ctx, now) {
    return store.change(
      "announcement_recipients",
      { $and: [{ $eq: ["$id", { $literal: number(p[0]) }] }, { $eq: ["$is_read", 0] }] },
      { is_read: 1, read_at: { $ifNull: ["$read_at", now] } },
    );
  },
  async updateAnnouncementRecipients7(store, p, ctx, now) {
    return store.changeJoined("announcement_recipients", [
      { $replaceWith: { ar: "$$ROOT" } },
      {
        $lookup: {
          from: "announcements",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.ar.announcement_id"] } } }],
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
                          {
                            $and: [
                              { $eq: ["$ar.recipient_role", { $literal: p[0] }] },
                              { $eq: ["$ar.recipient_id", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$ar.is_read", 0] },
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
      { $replaceWith: { id: "$ar.id", changes: { is_read: 1, read_at: { $ifNull: ["$ar.read_at", now] } } } },
    ]);
  },
};
