const { number, criteria } = require("../config/model");
module.exports = {
  async readRectors7(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          rector_id: { $ifNull: ["$rectors.rector_id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          status: { $ifNull: ["$rectors.status", null] },
          photo: { $ifNull: ["$rectors.photo", null] },
        },
      },
    ]);
  },
  async readComplaints5(store, p, ctx, now) {
    return store.read("complaints", [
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints6(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              { $and: [{ $eq: ["$status", "Closed"] }, { $eq: ["$otp_verified", "Yes"] }] },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints7(store, p, ctx, now) {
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints8(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$status", { $literal: p[0] }] } } },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints9(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$category", { $literal: p[0] }] } } },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints10(store, p, ctx, now) {
    return store.read("complaints", [
      { $replaceWith: { complaints: "$$ROOT" } },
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
                      branches: [{ case: { $eq: ["$complaints.status", "Submitted"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total2: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$complaints.status", "Assigned"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$complaints.status", "In Progress"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total4: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$complaints.status", "Resolution Pending"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total5: {
                  $sum: {
                    $switch: {
                      branches: [{ case: { $eq: ["$complaints.status", "OTP Verification"] }, then: 1 }],
                      default: 0,
                    },
                  },
                },
                total6: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $and: [
                                  { $eq: ["$complaints.status", "Closed"] },
                                  { $eq: ["$complaints.otp_verified", "Yes"] },
                                ],
                              },
                              { $not: [{ $eq: [{ $ifNull: ["$complaints.closed_at", null] }, null] }] },
                            ],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total7: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $and: [
                                  {
                                    $and: [
                                      { $ne: [{ $ifNull: ["$complaints.status", null] }, null] },
                                      { $ne: [{ $ifNull: ["Closed", null] }, null] },
                                      { $ne: ["$complaints.status", "Closed"] },
                                    ],
                                  },
                                  {
                                    $not: [
                                      {
                                        $eq: [{ $ifNull: ["$complaints.expected_resolution_at", null] }, null],
                                      },
                                    ],
                                  },
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$complaints.expected_resolution_at", null] }, null] },
                                  { $ne: [{ $ifNull: [now, null] }, null] },
                                  { $lt: ["$complaints.expected_resolution_at", now] },
                                ],
                              },
                            ],
                          },
                          then: 1,
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total8: {
                  $avg: {
                    $switch: {
                      branches: [
                        {
                          case: { $not: [{ $eq: [{ $ifNull: ["$complaints.rating", null] }, null] }] },
                          then: "$complaints.rating",
                        },
                      ],
                      default: null,
                    },
                  },
                },
                total9: { $addToSet: "$complaints.category" },
                complaints: { $first: "$complaints" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          total_complaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          submitted: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] },
          assigned: { $ifNull: [{ $ifNull: ["$total2", 0] }, null] },
          in_progress: { $ifNull: [{ $ifNull: ["$total3", 0] }, null] },
          resolution_pending: { $ifNull: [{ $ifNull: ["$total4", 0] }, null] },
          otp_verification: { $ifNull: [{ $ifNull: ["$total5", 0] }, null] },
          closed: { $ifNull: [{ $ifNull: ["$total6", 0] }, null] },
          overdue: { $ifNull: [{ $ifNull: ["$total7", 0] }, null] },
          avg_rating: { $ifNull: ["$total8", null] },
          categories_count: {
            $ifNull: [{ $size: { $setDifference: [{ $ifNull: ["$total9", []] }, [null]] } }, null],
          },
        },
      },
    ]);
  },
  async readStaff9(store, p, ctx, now) {
    return store.read("staff", [
      {
        $match: {
          $expr: {
            $eq: [
              { $toLower: { $convert: { input: "$status", to: "string", onNull: "", onError: "" } } },
              "active",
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
          _id: ["$st.id", "$st.staff_id", "$st.name", "$st.role", "$st.photo", "$st.mobile"],
          total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$c.id", null] }, null] }, 1, 0] } },
          total1: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: { $and: [{ $eq: ["$c.status", "Closed"] }, { $eq: ["$c.otp_verified", "Yes"] }] },
                    then: 1,
                  },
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
                      $in: ["$c.status", ["Assigned", "In Progress", "Resolution Pending", "OTP Verification"]],
                    },
                    then: 1,
                  },
                ],
                default: 0,
              },
            },
          },
          total3: {
            $avg: {
              $switch: {
                branches: [
                  { case: { $not: [{ $eq: [{ $ifNull: ["$c.rating", null] }, null] }] }, then: "$c.rating" },
                ],
                default: null,
              },
            },
          },
          st: { $first: "$st" },
          c: { $first: "$c" },
        },
      },
      { $set: { order0: "$st.role", order1: "$st.id" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$st.id", null] },
          staff_id: { $ifNull: ["$st.staff_id", null] },
          name: { $ifNull: ["$st.name", null] },
          role: { $ifNull: ["$st.role", null] },
          photo: { $ifNull: ["$st.photo", null] },
          mobile: { $ifNull: ["$st.mobile", null] },
          total_assigned: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          resolved: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] },
          open_complaints: { $ifNull: [{ $ifNull: ["$total2", 0] }, null] },
          avg_rating: { $ifNull: ["$total3", null] },
        },
      },
    ]);
  },
  async readComplaints11(store, p, ctx, now) {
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints12(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $in: ["$status", ["In Progress", "Resolution Pending", "OTP Verification"]] } } },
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

      {
        $set: {
          order0: { $eq: [{ $ifNull: ["$c.expected_resolution_at", null] }, null] },
          order1: "$c.expected_resolution_at",
          order2: "$c.created_at",
        },
      },
      { $sort: { order0: 1, order1: 1, order2: 1 } },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints13(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $ne: [{ $ifNull: ["$status", null] }, null] },
                      { $ne: [{ $ifNull: ["Closed", null] }, null] },
                      { $ne: ["$status", "Closed"] },
                    ],
                  },
                  { $not: [{ $eq: [{ $ifNull: ["$expected_resolution_at", null] }, null] }] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$expected_resolution_at", null] }, null] },
                  { $ne: [{ $ifNull: [now, null] }, null] },
                  { $lt: ["$expected_resolution_at", now] },
                ],
              },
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

      { $set: { order0: "$c.expected_resolution_at" } },
      { $sort: { order0: 1 } },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints14(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              { $and: [{ $eq: ["$status", "Closed"] }, { $eq: ["$otp_verified", "Yes"] }] },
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

      { $set: { order0: "$c.closed_at", order1: "$c.created_at" } },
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
          assigned_by_type: { $ifNull: ["$c.assigned_by_type", null] },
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
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          student_room_no: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          student_hostel: { $ifNull: ["$r.hostel", null] },
          backup_student_name: { $ifNull: ["$bs.name", null] },
          backup_student_email: { $ifNull: ["$bs.email", null] },
          backup_student_mobile: { $ifNull: ["$bs.mobile", null] },
          backup_student_photo: { $ifNull: ["$bs.photo", null] },
          backup_student_room_no: { $ifNull: ["$bsr.room_no", null] },
          backup_student_block: { $ifNull: ["$bsr.block", null] },
          staff_code: { $ifNull: ["$st.staff_id", null] },
          staff_name: { $ifNull: ["$st.name", null] },
          assigned_staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints15(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        from_created_at: [
          1,
          (args) => ({
            $and: [
              {
                $ne: [
                  {
                    $ifNull: [
                      {
                        $dateToString: {
                          format: "%Y-%m-%d",
                          date: {
                            $convert: { input: "$c.created_at", to: "date", onError: null, onNull: null },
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
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              {
                $gte: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$c.created_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  { $literal: args[0] },
                ],
              },
            ],
          }),
        ],
        to_created_at: [
          1,
          (args) => ({
            $and: [
              {
                $ne: [
                  {
                    $ifNull: [
                      {
                        $dateToString: {
                          format: "%Y-%m-%d",
                          date: {
                            $convert: { input: "$c.created_at", to: "date", onError: null, onNull: null },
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
              { $ne: [{ $ifNull: [{ $literal: args[0] }, null] }, null] },
              {
                $lte: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$c.created_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  { $literal: args[0] },
                ],
              },
            ],
          }),
        ],
        status: [1, (args) => ({ $eq: ["$c.status", { $literal: args[0] }] })],
        category: [1, (args) => ({ $eq: ["$c.category", { $literal: args[0] }] })],
      },
      false,
    );
    return store.read("complaints", [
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
          from: "staff",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.c.assigned_staff_id"] } } }],
          as: "st",
        },
      },
      { $unwind: { path: "$st", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: { $and: [{ $eq: [1, 1] }, filters] } } },
      { $set: { order0: "$c.created_at", order1: "$c.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          complaint_code: { $ifNull: ["$c.complaint_code", null] },
          student_id: { $ifNull: ["$s.id", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_room: { $ifNull: ["$r.room_no", null] },
          student_block: { $ifNull: ["$r.block", null] },
          category: { $ifNull: ["$c.category", null] },
          subject: { $ifNull: ["$c.subject", null] },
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
          status: { $ifNull: ["$c.status", null] },
          created_at: { $ifNull: ["$c.created_at", null] },
          expected_resolution_at: { $ifNull: ["$c.expected_resolution_at", null] },
          otp_verified: { $ifNull: ["$c.otp_verified", null] },
          closed_at: { $ifNull: ["$c.closed_at", null] },
          rating: { $ifNull: ["$c.rating", null] },
          rating_feedback: { $ifNull: ["$c.rating_feedback", null] },
        },
      },
    ]);
  },
  async readComplaints16(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [{ $eq: ["$status", "Closed"] }, { $eq: ["$otp_verified", "Yes"] }],
              },
              { $not: [{ $eq: [{ $ifNull: ["$closed_at", null] }, null] }] },
            ],
          },
        },
      },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $group: {
          _id: ["$complaints.category"],
          total0: { $sum: 1 },
          total1: {
            $avg: {
              $trunc: {
                $divide: [
                  {
                    $subtract: [
                      { $convert: { input: "$complaints.closed_at", to: "date", onError: null, onNull: null } },
                      {
                        $convert: { input: "$complaints.created_at", to: "date", onError: null, onNull: null },
                      },
                    ],
                  },
                  3600000,
                ],
              },
            },
          },
          total2: { $avg: "$complaints.rating" },
          complaints: { $first: "$complaints" },
        },
      },
      { $set: { order0: "$complaints.category" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          category: { $ifNull: ["$complaints.category", null] },
          total_complaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          avg_hours_to_resolve: { $ifNull: ["$total1", null] },
          avg_rating: { $ifNull: ["$total2", null] },
        },
      },
    ]);
  },
  async readComplaints17(store, p, ctx, now) {
    return store.read("complaints", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $ne: [
                  {
                    $ifNull: [
                      {
                        $dateToString: {
                          format: "%Y-%m-%d",
                          date: {
                            $convert: {
                              input: "$created_at",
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
                  null,
                ],
              },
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
                                $convert: { input: now.slice(0, 10), to: "date", onError: null, onNull: null },
                              },
                              unit: "day",
                              amount: { $literal: number(p[0]) },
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
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: {
                        $convert: { input: "$created_at", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  {
                    $dateToString: {
                      format: "%Y-%m-%d %H:%M:%S",
                      date: {
                        $dateSubtract: {
                          startDate: {
                            $convert: { input: now.slice(0, 10), to: "date", onError: null, onNull: null },
                          },
                          unit: "day",
                          amount: { $literal: number(p[0]) },
                        },
                      },
                      onNull: null,
                    },
                  },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $group: {
          _id: [
            {
              $dateToString: {
                format: "%Y-%m-%d",
                date: {
                  $convert: { input: "$complaints.created_at", to: "date", onError: null, onNull: null },
                },
                onNull: null,
              },
            },
          ],
          total0: { $sum: 1 },
          total1: {
            $sum: {
              $switch: {
                branches: [
                  {
                    case: {
                      $and: [
                        { $eq: ["$complaints.status", "Closed"] },
                        { $eq: ["$complaints.otp_verified", "Yes"] },
                      ],
                    },
                    then: 1,
                  },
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
                      $and: [
                        { $ne: [{ $ifNull: ["$complaints.status", null] }, null] },
                        { $ne: [{ $ifNull: ["Closed", null] }, null] },
                        { $ne: ["$complaints.status", "Closed"] },
                      ],
                    },
                    then: 1,
                  },
                ],
                default: 0,
              },
            },
          },
          complaints: { $first: "$complaints" },
        },
      },
      {
        $set: {
          order0: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: { $convert: { input: "$complaints.created_at", to: "date", onError: null, onNull: null } },
              onNull: null,
            },
          },
        },
      },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: { input: "$complaints.created_at", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          total_complaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          closed: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] },
          pending: { $ifNull: [{ $ifNull: ["$total2", 0] }, null] },
        },
      },
    ]);
  },
};
