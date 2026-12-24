const { number, array } = require("../config/model");
module.exports = {
  async readStudents28(store, p, ctx, now) {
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
          hostel: { $ifNull: ["$students.hostel", null] },
          photo: { $ifNull: ["$students.photo", null] },
        },
      },
    ]);
  },
  async readRoomAllocation16(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "rooms",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.ra.room_id", "$id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },

      { $set: { order0: "$ra.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readVisitorRequests7(store, p, ctx, now) {
    p = [p[0], p.slice(1)];
    return store.read("visitor_requests", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              { $in: ["$visit_status", { $literal: array(p[1], false) }] },
            ],
          },
        },
      },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      { $replaceWith: { id: { $ifNull: ["$visitor_requests.id", null] } } },
    ]);
  },
  async readVisitorRequests8(store, p, ctx, now) {
    p = [p[0], p.slice(1)];
    return store.read("visitor_requests", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              { $in: ["$visit_status", { $literal: array(p[1], false) }] },
            ],
          },
        },
      },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      { $set: { order0: "$visitor_requests.id" } },
      { $sort: { order0: -1 } },
      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_requests.id", null] },
          request_code: { $ifNull: ["$visitor_requests.request_code", null] },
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
          scheduled_entry_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%H:%M:%S",
                  date: {
                    $convert: {
                      input: "$visitor_requests.scheduled_entry_time",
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
                $dateToString: {
                  format: "%H:%M:%S",
                  date: {
                    $convert: {
                      input: "$visitor_requests.scheduled_exit_time",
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
  async readVisitorMembers9(store, p, ctx, now) {
    p = [p];
    return store.read("visitor_members", [
      { $match: { $expr: { $in: ["$visitor_request_id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "security",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.entry_verified_by", "$id"] } } }],
          as: "se_in",
        },
      },
      { $unwind: { path: "$se_in", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "security",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.exit_verified_by", "$id"] } } }],
          as: "se_out",
        },
      },
      { $unwind: { path: "$se_out", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$vm.visitor_request_id", order1: "$vm.visitor_number" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$vm.id", null] },
          visitor_request_id: { $ifNull: ["$vm.visitor_request_id", null] },
          visitor_number: { $ifNull: ["$vm.visitor_number", null] },
          pass_code: { $ifNull: ["$vm.pass_code", null] },
          full_name: { $ifNull: ["$vm.full_name", null] },
          relationship: { $ifNull: ["$vm.relationship", null] },
          phone: { $ifNull: ["$vm.phone", null] },
          email: { $ifNull: ["$vm.email", null] },
          photo_mime: { $ifNull: ["$vm.photo_mime", null] },
          photo_size: { $ifNull: ["$vm.photo_size", null] },
          photo_storage: { $ifNull: ["$vm.photo_storage", null] },
          photo_external_url: { $ifNull: ["$vm.photo_external_url", null] },
          visit_status: { $ifNull: ["$vm.visit_status", null] },
          actual_entry_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$vm.actual_entry_time", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          entry_verified_by: { $ifNull: ["$vm.entry_verified_by", null] },
          entry_security_name: { $ifNull: ["$se_in.name", null] },
          actual_exit_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$vm.actual_exit_time", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          exit_verified_by: { $ifNull: ["$vm.exit_verified_by", null] },
          exit_security_name: { $ifNull: ["$se_out.name", null] },
          late_exit_minutes: { $ifNull: ["$vm.late_exit_minutes", null] },
          email_status: { $ifNull: ["$vm.email_status", null] },
          email_attempts: { $ifNull: ["$vm.email_attempts", null] },
          email_sent_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$vm.email_sent_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          email_error: { $ifNull: ["$vm.email_error", null] },
        },
      },
    ]);
  },
  async readVisitorRequests9(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      { $replaceWith: { id: { $ifNull: ["$visitor_requests.id", null] } } },
    ]);
  },
  async createVisitorRequests1(store, p, ctx, now) {
    return store.add(
      "visitor_requests",
      [
        {
          request_code: p[0],
          student_id: number(p[1]),
          hostel_name: p[2],
          room_no: p[3],
          block: p[4],
          total_visitors: p[5],
          visit_date: p[6],
          scheduled_entry_time: p[7],
          scheduled_exit_time: p[8],
          purpose: p[9],
          rector_status: "Pending",
          visit_status: "Awaiting Approval",
          qr_valid_until: p[10],
        },
      ],
      "insert",
      [],
    );
  },
  async updateVisitorRequests3(store, p, ctx, now) {
    return store.change(
      "visitor_requests",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { request_code: { $literal: p[0] } },
    );
  },
  async createVisitorMembers1(store, p, ctx, now) {
    return store.add(
      "visitor_members",
      [
        {
          visitor_request_id: number(p[0]),
          visitor_number: number(p[1]),
          full_name: p[2],
          relationship: p[3],
          phone: p[4],
          email: p[5],
          visit_status: "Pending Approval",
          email_status: "Not Required",
        },
      ],
      "insert",
      [],
    );
  },
  async readVisitorRequests10(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { vr: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$vr",
            {
              visit_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$vr.visit_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              scheduled_entry_time: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%H:%M:%S",
                      date: {
                        $convert: {
                          input: "$vr.scheduled_entry_time",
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
                    $dateToString: {
                      format: "%H:%M:%S",
                      date: {
                        $convert: { input: "$vr.scheduled_exit_time", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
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
                        $convert: { input: "$vr.qr_valid_until", to: "date", onError: null, onNull: null },
                      },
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
                      date: { $convert: { input: "$vr.created_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              student_name: { $ifNull: ["$s.name", null] },
              student_email: { $ifNull: ["$s.email", null] },
              student_mobile: { $ifNull: ["$s.mobile", null] },
              student_photo: { $ifNull: ["$s.photo", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readVisitorRequests11(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { vr: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.approved_by_rector_id", "$id"] } } }],
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.rejected_by_rector_id", "$id"] } } }],
          as: "rej",
        },
      },
      { $unwind: { path: "$rej", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$vr.created_at", order1: "$vr.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$vr.id", null] },
          request_code: { $ifNull: ["$vr.request_code", null] },
          student_id: { $ifNull: ["$vr.student_id", null] },
          hostel_name: { $ifNull: ["$vr.hostel_name", null] },
          room_no: { $ifNull: ["$vr.room_no", null] },
          block: { $ifNull: ["$vr.block", null] },
          total_visitors: { $ifNull: ["$vr.total_visitors", null] },
          visit_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$vr.visit_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          scheduled_entry_time: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%H:%M:%S",
                  date: {
                    $convert: { input: "$vr.scheduled_entry_time", to: "date", onError: null, onNull: null },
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
                $dateToString: {
                  format: "%H:%M:%S",
                  date: {
                    $convert: { input: "$vr.scheduled_exit_time", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          purpose: { $ifNull: ["$vr.purpose", null] },
          rector_status: { $ifNull: ["$vr.rector_status", null] },
          visit_status: { $ifNull: ["$vr.visit_status", null] },
          approved_by_rector_id: { $ifNull: ["$vr.approved_by_rector_id", null] },
          approved_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$vr.approved_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rejected_by_rector_id: { $ifNull: ["$vr.rejected_by_rector_id", null] },
          rejected_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$vr.rejected_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rejection_reason: { $ifNull: ["$vr.rejection_reason", null] },
          qr_valid_until: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$vr.qr_valid_until", to: "date", onError: null, onNull: null } },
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
                  date: { $convert: { input: "$vr.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          approved_by_rector_name: { $ifNull: ["$rec.name", null] },
          rejected_by_rector_name: { $ifNull: ["$rej.name", null] },
        },
      },
    ]);
  },
  async readVisitorRequests12(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { vr: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.approved_by_rector_id", "$id"] } } }],
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vr.rejected_by_rector_id", "$id"] } } }],
          as: "rej",
        },
      },
      { $unwind: { path: "$rej", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          $mergeObjects: [
            "$vr",
            {
              visit_date: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%d",
                      date: { $convert: { input: "$vr.visit_date", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              scheduled_entry_time: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%H:%M:%S",
                      date: {
                        $convert: {
                          input: "$vr.scheduled_entry_time",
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
                    $dateToString: {
                      format: "%H:%M:%S",
                      date: {
                        $convert: { input: "$vr.scheduled_exit_time", to: "date", onError: null, onNull: null },
                      },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              approved_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: { $convert: { input: "$vr.approved_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              rejected_at: {
                $ifNull: [
                  {
                    $dateToString: {
                      format: "%Y-%m-%dT%H:%M:%SZ",
                      date: { $convert: { input: "$vr.rejected_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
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
                        $convert: { input: "$vr.qr_valid_until", to: "date", onError: null, onNull: null },
                      },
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
                      date: { $convert: { input: "$vr.created_at", to: "date", onError: null, onNull: null } },
                      onNull: null,
                    },
                  },
                  null,
                ],
              },
              student_name: { $ifNull: ["$s.name", null] },
              student_email: { $ifNull: ["$s.email", null] },
              student_mobile: { $ifNull: ["$s.mobile", null] },
              student_photo: { $ifNull: ["$s.photo", null] },
              approved_by_rector_name: { $ifNull: ["$rec.name", null] },
              rejected_by_rector_name: { $ifNull: ["$rej.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
};
