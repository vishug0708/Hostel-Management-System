const { number } = require("../config/model");
module.exports = {
  async readComplaints1(store, p, ctx, now) {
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
          staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints2(store, p, ctx, now) {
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
          staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
  async readComplaints3(store, p, ctx, now) {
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
          staff_role: { $ifNull: ["$st.role", null] },
          staff_mobile: { $ifNull: ["$st.mobile", null] },
          staff_photo: { $ifNull: ["$st.photo", null] },
        },
      },
    ]);
  },
};
