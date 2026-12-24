const { number } = require("../config/model");
module.exports = {
  async readStaff12(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          staff_id: { $ifNull: ["$staff.staff_id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          mobile: { $ifNull: ["$staff.mobile", null] },
          role: { $ifNull: ["$staff.role", null] },
          status: { $ifNull: ["$staff.status", null] },
          photo: { $ifNull: ["$staff.photo", null] },
        },
      },
    ]);
  },
  async readComplaints19(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$assigned_staff_id", { $literal: number(p[0]) }] } } },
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

      { $set: { order0: { $ifNull: ["$c.assigned_at", "$c.created_at"] }, order1: "$c.id" } },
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
          assigned_by_id: { $ifNull: ["$c.assigned_by_id", null] },
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          has_active_otp: {
            $ifNull: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_hash", null] }, null] }] },
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_expires_at", null] }, null] }] },
                ],
              },
              null,
            ],
          },
          otp_expires_at: { $ifNull: ["$c.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: "$c.otp_expires_at", to: "date", onError: null, onNull: null } },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$c.otp_attempts", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_phone: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          backup_student_hostel: { $ifNull: ["$bsr.hostel", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async readComplaints20(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$assigned_staff_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $replaceWith: {
          status: { $ifNull: ["$complaints.status", null] },
          expected_resolution_at: { $ifNull: ["$complaints.expected_resolution_at", null] },
          otp_verified: { $ifNull: ["$complaints.otp_verified", null] },
          closed_at: { $ifNull: ["$complaints.closed_at", null] },
          rating: { $ifNull: ["$complaints.rating", null] },
        },
      },
    ]);
  },
  async readComplaints21(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$assigned_staff_id", { $literal: number(p[0]) }] },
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

      { $set: { order0: "$c.closed_at", order1: "$c.id" } },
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
          assigned_by_id: { $ifNull: ["$c.assigned_by_id", null] },
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          has_active_otp: {
            $ifNull: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_hash", null] }, null] }] },
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_expires_at", null] }, null] }] },
                ],
              },
              null,
            ],
          },
          otp_expires_at: { $ifNull: ["$c.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: "$c.otp_expires_at", to: "date", onError: null, onNull: null } },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$c.otp_attempts", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_phone: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          backup_student_hostel: { $ifNull: ["$bsr.hostel", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async readComplaints22(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $eq: ["$assigned_staff_id", { $literal: number(p[0]) }] },
                      { $eq: ["$status", "Closed"] },
                    ],
                  },
                  { $eq: ["$otp_verified", "Yes"] },
                ],
              },
              { $not: [{ $eq: [{ $ifNull: ["$rating", null] }, null] }] },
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

      { $set: { order0: "$c.rated_at", order1: "$c.closed_at" } },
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
          assigned_by_id: { $ifNull: ["$c.assigned_by_id", null] },
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          has_active_otp: {
            $ifNull: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_hash", null] }, null] }] },
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_expires_at", null] }, null] }] },
                ],
              },
              null,
            ],
          },
          otp_expires_at: { $ifNull: ["$c.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: "$c.otp_expires_at", to: "date", onError: null, onNull: null } },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$c.otp_attempts", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_phone: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          backup_student_hostel: { $ifNull: ["$bsr.hostel", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async readComplaints23(store, p, ctx, now) {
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
          assigned_by_id: { $ifNull: ["$c.assigned_by_id", null] },
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          has_active_otp: {
            $ifNull: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_hash", null] }, null] }] },
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_expires_at", null] }, null] }] },
                ],
              },
              null,
            ],
          },
          otp_expires_at: { $ifNull: ["$c.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: "$c.otp_expires_at", to: "date", onError: null, onNull: null } },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$c.otp_attempts", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_phone: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          backup_student_hostel: { $ifNull: ["$bsr.hostel", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async readComplaints24(store, p, ctx, now) {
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
          assigned_by_id: { $ifNull: ["$c.assigned_by_id", null] },
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
          assigned_at: { $ifNull: ["$c.assigned_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          status: { $ifNull: ["$c.status", null] },
          resolution_note: { $ifNull: ["$c.resolution_note", null] },
          resolution_marked_at: { $ifNull: ["$c.resolution_marked_at", null] },
          otp_recipient_type: { $ifNull: ["$c.otp_recipient_type", null] },
          otp_email: { $ifNull: ["$c.otp_email", null] },
          has_active_otp: {
            $ifNull: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_hash", null] }, null] }] },
                  { $not: [{ $eq: [{ $ifNull: ["$c.otp_expires_at", null] }, null] }] },
                ],
              },
              null,
            ],
          },
          otp_expires_at: { $ifNull: ["$c.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        { $convert: { input: "$c.otp_expires_at", to: "date", onError: null, onNull: null } },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$c.otp_attempts", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$c.otp_verified_at", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
          rated_at: { $ifNull: ["$c.rated_at", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          updated_at: { $ifNull: ["$c.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_phone: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          backup_student_hostel: { $ifNull: ["$bsr.hostel", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
        },
      },
    ]);
  },
  async updateComplaints1(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[1]) }] },
              { $eq: ["$assigned_staff_id", { $literal: number(p[2]) }] },
            ],
          },
          {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Closed", null] }, null] },
              { $ne: ["$status", "Closed"] },
            ],
          },
        ],
      },
      { expected_resolution_at: { $literal: p[0] } },
    );
  },
  async updateComplaints2(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              {
                $and: [
                  { $eq: ["$id", { $literal: number(p[0]) }] },
                  { $eq: ["$assigned_staff_id", { $literal: number(p[1]) }] },
                ],
              },
              { $eq: ["$status", "Assigned"] },
            ],
          },
          { $not: [{ $eq: [{ $ifNull: ["$expected_resolution_at", null] }, null] }] },
        ],
      },
      { status: "In Progress" },
    );
  },
  async updateComplaints3(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[1]) }] },
              { $eq: ["$assigned_staff_id", { $literal: number(p[2]) }] },
            ],
          },
          { $in: ["$status", ["In Progress", "Resolution Pending"]] },
        ],
      },
      {
        resolution_note: { $literal: p[0] },
        resolution_marked_at: { $ifNull: ["$resolution_marked_at", now] },
        status: "Resolution Pending",
      },
    );
  },
  async updateComplaints4(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              { $eq: ["$id", { $literal: number(p[1]) }] },
              { $eq: ["$assigned_staff_id", { $literal: number(p[2]) }] },
            ],
          },
          { $in: ["$status", ["In Progress", "Resolution Pending"]] },
        ],
      },
      { resolution_note: { $literal: p[0] } },
    );
  },
  async updateComplaints5(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              {
                $and: [
                  { $eq: ["$id", { $literal: number(p[0]) }] },
                  { $eq: ["$assigned_staff_id", { $literal: number(p[1]) }] },
                ],
              },
              { $in: ["$status", ["Resolution Pending", "OTP Verification"]] },
            ],
          },
          { $eq: ["$otp_verified", "No"] },
        ],
      },
      { otp_hash: null, otp_expires_at: null, otp_attempts: 0 },
    );
  },
  async updateComplaints6(store, p, ctx, now) {
    return store.change(
      "complaints",
      {
        $and: [
          {
            $and: [
              {
                $and: [
                  { $eq: ["$id", { $literal: number(p[3]) }] },
                  { $eq: ["$assigned_staff_id", { $literal: number(p[4]) }] },
                ],
              },
              { $in: ["$status", ["Resolution Pending", "OTP Verification"]] },
            ],
          },
          { $eq: ["$otp_verified", "No"] },
        ],
      },
      {
        otp_hash: { $literal: p[0] },
        otp_expires_at: {
          $dateToString: {
            format: "%Y-%m-%d %H:%M:%S",
            date: {
              $dateAdd: {
                startDate: { $convert: { input: now, to: "date", onError: null, onNull: null } },
                unit: "second",
                amount: 300,
              },
            },
            onNull: null,
          },
        },
        otp_attempts: 0,
        otp_recipient_type: { $literal: p[1] },
        otp_email: { $literal: p[2] },
        otp_verified: "No",
        otp_verified_at: null,
        status: "OTP Verification",
      },
    );
  },
  async readComplaints25(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$complaints.id", null] },
          complaint_code: { $ifNull: ["$complaints.complaint_code", null] },
          assigned_staff_id: { $ifNull: ["$complaints.assigned_staff_id", null] },
          status: { $ifNull: ["$complaints.status", null] },
          otp_hash: { $ifNull: ["$complaints.otp_hash", null] },
          otp_expires_at: { $ifNull: ["$complaints.otp_expires_at", null] },
          otp_seconds_remaining: {
            $ifNull: [
              {
                $trunc: {
                  $divide: [
                    {
                      $subtract: [
                        {
                          $convert: {
                            input: "$complaints.otp_expires_at",
                            to: "date",
                            onError: null,
                            onNull: null,
                          },
                        },
                        { $convert: { input: now, to: "date", onError: null, onNull: null } },
                      ],
                    },
                    1000,
                  ],
                },
              },
              null,
            ],
          },
          otp_attempts: { $ifNull: ["$complaints.otp_attempts", null] },
          otp_email: { $ifNull: ["$complaints.otp_email", null] },
          otp_verified: { $ifNull: ["$complaints.otp_verified", null] },
        },
      },
    ]);
  },
  async updateComplaints7(store, p, ctx, now) {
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
                          { $eq: ["$id", { $literal: number(p[0]) }] },
                          { $eq: ["$assigned_staff_id", { $literal: number(p[1]) }] },
                        ],
                      },
                      { $eq: ["$status", "OTP Verification"] },
                    ],
                  },
                  { $eq: ["$otp_verified", "No"] },
                ],
              },
              { $eq: ["$otp_hash", { $literal: p[2] }] },
            ],
          },
          {
            $and: [
              { $ne: [{ $ifNull: ["$otp_attempts", null] }, null] },
              { $ne: [{ $ifNull: [{ $literal: p[3] }, null] }, null] },
              { $lt: ["$otp_attempts", { $literal: p[3] }] },
            ],
          },
        ],
      },
      { otp_attempts: { $add: ["$otp_attempts", 1] } },
    );
  },
  async updateComplaints8(store, p, ctx, now) {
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
                          {
                            $and: [
                              { $eq: ["$id", { $literal: number(p[0]) }] },
                              { $eq: ["$assigned_staff_id", { $literal: number(p[1]) }] },
                            ],
                          },
                          { $eq: ["$status", "OTP Verification"] },
                        ],
                      },
                      { $eq: ["$otp_verified", "No"] },
                    ],
                  },
                  { $eq: ["$otp_hash", { $literal: p[2] }] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$otp_attempts", null] }, null] },
                  { $ne: [{ $ifNull: [{ $literal: p[3] }, null] }, null] },
                  { $lt: ["$otp_attempts", { $literal: p[3] }] },
                ],
              },
            ],
          },
          {
            $and: [
              { $ne: [{ $ifNull: ["$otp_expires_at", null] }, null] },
              { $ne: [{ $ifNull: [now, null] }, null] },
              { $gt: ["$otp_expires_at", now] },
            ],
          },
        ],
      },
      {
        otp_verified: "Yes",
        otp_verified_at: { $ifNull: ["$otp_verified_at", now] },
        otp_hash: null,
        otp_expires_at: null,
      },
    );
  },
  async updateComplaints9(store, p, ctx, now) {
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
                      { $eq: ["$id", { $literal: number(p[0]) }] },
                      { $eq: ["$assigned_staff_id", { $literal: number(p[1]) }] },
                    ],
                  },
                  { $eq: ["$status", "OTP Verification"] },
                ],
              },
              { $eq: ["$otp_verified", "Yes"] },
            ],
          },
          { $eq: [{ $ifNull: ["$closed_at", null] }, null] },
        ],
      },
      { status: "Closed", closed_at: { $ifNull: ["$closed_at", now] }, otp_hash: null, otp_expires_at: null },
    );
  },
};
