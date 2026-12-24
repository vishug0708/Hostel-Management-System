const { number, array } = require("../config/model");
module.exports = {
  async readStudents15(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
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
            { $sort: { id: -1 } },
            { $limit: 1 },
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

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          photo: { $ifNull: ["$s.photo", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
        },
      },
    ]);
  },
  async readStudents16(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } }],
          as: "orig",
        },
      },
      { $unwind: { path: "$orig", preserveNullAndEmptyArrays: true } },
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
            { $sort: { id: -1 } },
            { $limit: 1 },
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
                          { $ne: [{ $ifNull: ["$s.id", null] }, null] },
                          { $ne: [{ $ifNull: [{ $literal: number(p[1]) }, null] }, null] },
                          { $ne: ["$s.id", { $literal: number(p[1]) }] },
                        ],
                      },
                      { $not: [{ $eq: [{ $ifNull: ["$s.email", null] }, null] }] },
                    ],
                  },
                  {
                    $and: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $trim: {
                                  input: {
                                    $convert: { input: "$s.email", to: "string", onNull: "", onError: "" },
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
                              input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                            },
                          },
                          "",
                        ],
                      },
                    ],
                  },
                ],
              },
              {
                $or: [
                  {
                    $or: [
                      { $eq: [{ $ifNull: ["$orig.email", null] }, null] },
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: { input: "$orig.email", to: "string", onNull: "", onError: "" },
                              },
                            },
                          },
                          "",
                        ],
                      },
                    ],
                  },
                  {
                    $and: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $toLower: {
                                  $convert: {
                                    input: {
                                      $trim: {
                                        input: {
                                          $convert: {
                                            input: "$s.email",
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
                              null,
                            ],
                          },
                          null,
                        ],
                      },
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $toLower: {
                                  $convert: {
                                    input: {
                                      $trim: {
                                        input: {
                                          $convert: {
                                            input: "$orig.email",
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
                              null,
                            ],
                          },
                          null,
                        ],
                      },
                      {
                        $ne: [
                          {
                            $toLower: {
                              $convert: {
                                input: {
                                  $trim: {
                                    input: {
                                      $convert: { input: "$s.email", to: "string", onNull: "", onError: "" },
                                    },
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
                                      $convert: { input: "$orig.email", to: "string", onNull: "", onError: "" },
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
                  },
                ],
              },
            ],
          },
        },
      },
      { $set: { order0: "$s.name" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          photo: { $ifNull: ["$s.photo", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readStaff17(store, p, ctx, now) {
    p = [p];
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $in: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$role", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  { $literal: array(p[0], false) },
                ],
              },
              {
                $eq: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  "active",
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { st: "$$ROOT" } },

      { $set: { order0: "$st.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$st.id", null] },
          staff_id: { $ifNull: ["$st.staff_id", null] },
          name: { $ifNull: ["$st.name", null] },
          mobile: { $ifNull: ["$st.mobile", null] },
          photo: { $ifNull: ["$st.photo", null] },
          role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async readComplaints26(store, p, ctx, now) {
    p = [p];
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              { $in: ["$assigned_staff_id", { $literal: array(p[0], true) }] },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$status", null] }, null] },
                  { $ne: [{ $ifNull: ["Closed", null] }, null] },
                  { $ne: ["$status", "Closed"] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $group: {
          _id: ["$complaints.assigned_staff_id"],
          total0: { $sum: 1 },
          complaints: { $first: "$complaints" },
        },
      },
      {
        $replaceWith: {
          assigned_staff_id: { $ifNull: ["$complaints.assigned_staff_id", null] },
          active_complaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
        },
      },
    ]);
  },
  async readStaff18(store, p, ctx, now) {
    p = [p];
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $in: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$role", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  { $literal: array(p[0], false) },
                ],
              },
              {
                $eq: [
                  {
                    $toLower: {
                      $convert: {
                        input: {
                          $trim: {
                            input: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } },
                          },
                        },
                        to: "string",
                        onNull: "",
                        onError: "",
                      },
                    },
                  },
                  "active",
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { st: "$$ROOT" } },
      {
        $lookup: {
          from: "complaints",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$assigned_staff_id", "$$parent.st.id"] } } }],
          as: "c",
        },
      },
      { $unwind: { path: "$c", preserveNullAndEmptyArrays: true } },

      {
        $group: {
          _id: ["$st.id", "$st.staff_id", "$st.name", "$st.mobile", "$st.photo", "$st.role"],
          total0: {
            $sum: {
              $cond: [
                {
                  $ne: [
                    {
                      $ifNull: [
                        {
                          $switch: {
                            branches: [
                              {
                                case: {
                                  $and: [
                                    { $ne: [{ $ifNull: ["$c.status", null] }, null] },
                                    { $ne: [{ $ifNull: ["Closed", null] }, null] },
                                    { $ne: ["$c.status", "Closed"] },
                                  ],
                                },
                                then: 1,
                              },
                            ],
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
          st: { $first: "$st" },
          c: { $first: "$c" },
        },
      },
      { $set: { order0: { $ifNull: ["$total0", 0] }, order1: "$st.id" } },
      { $sort: { order0: 1, order1: 1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$st.id", null] },
          staff_id: { $ifNull: ["$st.staff_id", null] },
          name: { $ifNull: ["$st.name", null] },
          mobile: { $ifNull: ["$st.mobile", null] },
          photo: { $ifNull: ["$st.photo", null] },
          role: { $ifNull: ["$st.role", null] },
          active_complaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
        },
      },
    ]);
  },
  async readStudents17(store, p, ctx, now) {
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
        },
      },
    ]);
  },
  async readStudents18(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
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
            { $sort: { id: -1 } },
            { $limit: 1 },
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

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          photo: { $ifNull: ["$s.photo", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readComplaints27(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$student_id", { $literal: number(p[0]) }] },
                      { $eq: ["$category", { $literal: p[1] }] },
                    ],
                  },
                  {
                    $eq: [
                      {
                        $toLower: {
                          $convert: {
                            input: {
                              $trim: {
                                input: {
                                  $convert: {
                                    input: "$subject",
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
                      {
                        $toLower: {
                          $convert: { input: { $literal: p[2] }, to: "string", onNull: "", onError: "" },
                        },
                      },
                    ],
                  },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$created_at", null] }, null] },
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
                                  unit: "second",
                                  amount: 30,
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
                      "$created_at",
                      {
                        $dateToString: {
                          format: "%Y-%m-%d %H:%M:%S",
                          date: {
                            $dateSubtract: {
                              startDate: { $convert: { input: now, to: "date", onError: null, onNull: null } },
                              unit: "second",
                              amount: 30,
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
      { $replaceWith: { complaints: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$complaints.id", null] },
          complaint_code: { $ifNull: ["$complaints.complaint_code", null] },
        },
      },
    ]);
  },
  async createComplaints1(store, p, ctx, now) {
    return store.add(
      "complaints",
      [
        {
          complaint_code: p[0],
          student_id: number(p[1]),
          backup_student_id: number(p[2]),
          category: p[3],
          subject: p[4],
          description: p[5],
          attachment: p[6],
          assigned_staff_id: number(p[7]),
          assigned_staff_name: p[8],
          assigned_staff_mobile: p[9],
          assigned_staff_photo: p[10],
          assigned_at: ctx.optAssigned,
          status: p[11],
        },
      ],
      "insert",
      [],
    );
  },
  async readComplaints28(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [{ $eq: ["$student_id", "$$parent.c.student_id"] }, { $eq: ["$status", "Allocated"] }],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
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
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.backup_student_id"] } } }],
          as: "bs",
        },
      },
      { $unwind: { path: "$bs", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$student_id", "$$parent.c.backup_student_id"] },
                    { $eq: ["$status", "Allocated"] },
                  ],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
          ],
          as: "bsra",
        },
      },
      { $unwind: { path: "$bsra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.bsra.room_id"] } } }],
          as: "bsr",
        },
      },
      { $unwind: { path: "$bsr", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.assigned_staff_id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$c.created_at", order1: "$c.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          student_id: { $ifNull: ["$c.student_id", null] },
          backup_student_id: { $ifNull: ["$c.backup_student_id", null] },
          category: { $ifNull: ["$c.category", null] },
          subject: { $ifNull: ["$c.subject", null] },
          description: { $ifNull: ["$c.description", null] },
          attachment: { $ifNull: ["$c.attachment", null] },
          assigned_staff_id: { $ifNull: ["$c.assigned_staff_id", null] },
          assigned_staff_name: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_name",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_name",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.name",
                ],
              },
              null,
            ],
          },
          assigned_staff_mobile: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_mobile",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_mobile",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.mobile",
                ],
              },
              null,
            ],
          },
          assigned_staff_photo: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_photo",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_photo",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.photo",
                ],
              },
              null,
            ],
          },
          assigned_staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
        },
      },
    ]);
  },
  async readComplaints29(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $replaceWith: {
          status: { $ifNull: ["$complaints.status", null] },
          expected_resolution_at: { $ifNull: ["$complaints.expected_resolution_at", null] },
          otp_verified: { $ifNull: ["$complaints.otp_verified", null] },
          closed_at: { $ifNull: ["$complaints.closed_at", null] },
        },
      },
    ]);
  },
  async readComplaints30(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$student_id", { $literal: number(p[0]) }] },
                      { $eq: ["$status", "Closed"] },
                    ],
                  },
                  { $eq: ["$otp_verified", "Yes"] },
                ],
              },
              { $not: [{ $eq: [{ $ifNull: ["$closed_at", null] }, null] }] },
            ],
          },
        },
      },
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [{ $eq: ["$student_id", "$$parent.c.student_id"] }, { $eq: ["$status", "Allocated"] }],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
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
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.backup_student_id"] } } }],
          as: "bs",
        },
      },
      { $unwind: { path: "$bs", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$student_id", "$$parent.c.backup_student_id"] },
                    { $eq: ["$status", "Allocated"] },
                  ],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
          ],
          as: "bsra",
        },
      },
      { $unwind: { path: "$bsra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.bsra.room_id"] } } }],
          as: "bsr",
        },
      },
      { $unwind: { path: "$bsr", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.assigned_staff_id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$c.closed_at", order1: "$c.created_at", order2: "$c.id" } },
      { $sort: { order0: -1, order1: -1, order2: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          student_id: { $ifNull: ["$c.student_id", null] },
          backup_student_id: { $ifNull: ["$c.backup_student_id", null] },
          category: { $ifNull: ["$c.category", null] },
          subject: { $ifNull: ["$c.subject", null] },
          description: { $ifNull: ["$c.description", null] },
          attachment: { $ifNull: ["$c.attachment", null] },
          assigned_staff_id: { $ifNull: ["$c.assigned_staff_id", null] },
          assigned_staff_name: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_name",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_name",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.name",
                ],
              },
              null,
            ],
          },
          assigned_staff_mobile: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_mobile",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_mobile",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.mobile",
                ],
              },
              null,
            ],
          },
          assigned_staff_photo: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_photo",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_photo",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.photo",
                ],
              },
              null,
            ],
          },
          assigned_staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
        },
      },
    ]);
  },
  async readComplaints31(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [{ $eq: ["$student_id", "$$parent.c.student_id"] }, { $eq: ["$status", "Allocated"] }],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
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
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.backup_student_id"] } } }],
          as: "bs",
        },
      },
      { $unwind: { path: "$bs", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "room_allocation",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$student_id", "$$parent.c.backup_student_id"] },
                    { $eq: ["$status", "Allocated"] },
                  ],
                },
              },
            },
            { $sort: { id: -1 } },
            { $limit: 1 },
          ],
          as: "bsra",
        },
      },
      { $unwind: { path: "$bsra", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.bsra.room_id"] } } }],
          as: "bsr",
        },
      },
      { $unwind: { path: "$bsr", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.assigned_staff_id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          student_id: { $ifNull: ["$c.student_id", null] },
          backup_student_id: { $ifNull: ["$c.backup_student_id", null] },
          category: { $ifNull: ["$c.category", null] },
          subject: { $ifNull: ["$c.subject", null] },
          description: { $ifNull: ["$c.description", null] },
          attachment: { $ifNull: ["$c.attachment", null] },
          assigned_staff_id: { $ifNull: ["$c.assigned_staff_id", null] },
          assigned_staff_name: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_name",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_name",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.name",
                ],
              },
              null,
            ],
          },
          assigned_staff_mobile: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_mobile",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_mobile",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.mobile",
                ],
              },
              null,
            ],
          },
          assigned_staff_photo: {
            $ifNull: [
              {
                $ifNull: [
                  {
                    $cond: [
                      {
                        $eq: [
                          {
                            $trim: {
                              input: {
                                $convert: {
                                  input: "$c.assigned_staff_photo",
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
                      null,
                      {
                        $trim: {
                          input: {
                            $convert: {
                              input: "$c.assigned_staff_photo",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                        },
                      },
                    ],
                  },
                  "$st.photo",
                ],
              },
              null,
            ],
          },
          assigned_staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_email: { $ifNull: ["$s.email", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
        },
      },
    ]);
  },
  async readComplaints32(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$complaints.id", null] },
          student_id: { $ifNull: ["$complaints.student_id", null] },
          status: { $ifNull: ["$complaints.status", null] },
          otp_verified: { $ifNull: ["$complaints.otp_verified", null] },
          closed_at: { $ifNull: ["$complaints.closed_at", null] },
          rating: { $ifNull: ["$complaints.rating", null] },
        },
      },
    ]);
  },
  async updateComplaints10(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      {
                        $and: [
                          { $eq: ["$id", { $literal: number(p[2]) }] },
                          { $eq: ["$student_id", { $literal: number(p[3]) }] },
                        ],
                      },
                      { $eq: ["$status", "Closed"] },
                    ],
                  },
                  { $eq: ["$otp_verified", "Yes"] },
                ],
              },
              { $not: [{ $eq: [{ $ifNull: ["$closed_at", null] }, null] }] },
            ],
          },
          { $eq: [{ $ifNull: ["$rating", null] }, null] },
        ],
      },
      { rating: { $literal: p[0] }, rating_feedback: { $literal: p[1] }, rated_at: now },
    );
  },
  async readComplaints33(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.assigned_staff_id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          subject: { $ifNull: ["$c.subject", null] },
          category: { $ifNull: ["$c.category", null] },
          status: { $ifNull: ["$c.status", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          assigned_staff_name: { $ifNull: ["$c.assigned_staff_name", null] },
          assigned_staff_photo: { $ifNull: ["$c.assigned_staff_photo", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
  async readComplaints34(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { c: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$c.id", null] },
          student_id: { $ifNull: ["$c.student_id", null] },
          status: { $ifNull: ["$c.status", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
  async updateComplaints11(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      {
                        $and: [
                          { $eq: ["$id", { $literal: number(p[2]) }] },
                          { $eq: ["$student_id", { $literal: number(p[3]) }] },
                        ],
                      },
                      { $eq: ["$status", "Closed"] },
                    ],
                  },
                  { $eq: ["$otp_verified", "Yes"] },
                ],
              },
              { $not: [{ $eq: [{ $ifNull: ["$closed_at", null] }, null] }] },
            ],
          },
          { $eq: [{ $ifNull: ["$rating", null] }, null] },
        ],
      },
      { rating: { $literal: p[0] }, rating_feedback: { $literal: p[1] }, rated_at: now },
    );
  },
};
