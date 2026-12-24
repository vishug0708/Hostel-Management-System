const { number } = require("../config/model");
module.exports = {
  async createVisitorScanLogs1(store, p, ctx, now) {
    return store.add(
      "visitor_scan_logs",
      [
        {
          visitor_request_id: number(p[0]),
          visitor_member_id: number(p[1]),
          pass_code: p[2],
          security_id: number(p[3]),
          scan_action: p[4],
          verification_status: p[5],
          is_late_exit: number(p[6]),
          late_exit_minutes: p[7],
          ip_address: p[8],
          remarks: p[9],
          scanned_at: now,
        },
      ],
      "insert",
      [],
    );
  },
  async readVisitorMembers5(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $match: { $expr: { $eq: ["$qr_token_hash", { $literal: p[0] }] } } },
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "visitor_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.visitor_request_id", "$id"] } } }],
          as: "vr",
        },
      },
      { $unwind: { path: "$vr", preserveNullAndEmptyArrays: false } },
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

      { $limit: 1 },
      {
        $replaceWith: {
          member_id: { $ifNull: ["$vm.id", null] },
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
          member_visit_status: { $ifNull: ["$vm.visit_status", null] },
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
          late_exit_minutes: { $ifNull: ["$vm.late_exit_minutes", null] },
          request_id: { $ifNull: ["$vr.id", null] },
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
          request_visit_status: { $ifNull: ["$vr.visit_status", null] },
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
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          approved_by_rector_name: { $ifNull: ["$rec.name", null] },
        },
      },
    ]);
  },
  async updateVisitorMembers5(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { actual_entry_time: now, entry_verified_by: { $literal: p[0] }, visit_status: "Inside Hostel" },
    );
  },
  async updateVisitorMembers6(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        actual_exit_time: now,
        exit_verified_by: { $literal: p[0] },
        visit_status: { $literal: p[1] },
        late_exit_minutes: { $literal: p[2] },
        qr_token_encrypted: null,
      },
    );
  },
  async readVisitorMembers6(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "visitor_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.visitor_request_id", "$id"] } } }],
          as: "vr",
        },
      },
      { $unwind: { path: "$vr", preserveNullAndEmptyArrays: false } },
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
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $not: [{ $eq: [{ $ifNull: ["$vm.actual_entry_time", null] }, null] }] },
                  { $eq: [{ $ifNull: ["$vm.actual_exit_time", null] }, null] },
                ],
              },
              { $eq: ["$vr.rector_status", "Approved"] },
            ],
          },
        },
      },
      { $set: { order0: "$vm.actual_entry_time", order1: "$vm.id" } },
      { $sort: { order0: 1, order1: 1 } },
      {
        $replaceWith: {
          member_id: { $ifNull: ["$vm.id", null] },
          request_id: { $ifNull: ["$vm.visitor_request_id", null] },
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
          member_visit_status: { $ifNull: ["$vm.visit_status", null] },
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
          late_exit_minutes: { $ifNull: ["$vm.late_exit_minutes", null] },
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
          request_visit_status: { $ifNull: ["$vr.visit_status", null] },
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
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          approved_by_rector_name: { $ifNull: ["$rec.name", null] },
        },
      },
    ]);
  },
  async readVisitorMembers7(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $replaceWith: { vm: "$$ROOT" } },
      {
        $lookup: {
          from: "visitor_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.vm.visitor_request_id", "$id"] } } }],
          as: "vr",
        },
      },
      { $unwind: { path: "$vr", preserveNullAndEmptyArrays: false } },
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
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$vr.rector_status", "Approved"] },
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          { $not: [{ $eq: [{ $ifNull: ["$vm.actual_entry_time", null] }, null] }] },
                          { $not: [{ $eq: [{ $ifNull: ["$vm.actual_exit_time", null] }, null] }] },
                        ],
                      },
                      { $eq: ["$vm.visit_status", "Expired"] },
                    ],
                  },
                  {
                    $and: [
                      { $not: [{ $eq: [{ $ifNull: ["$vr.qr_valid_until", null] }, null] }] },
                      {
                        $and: [
                          { $ne: [{ $ifNull: ["$vr.qr_valid_until", null] }, null] },
                          { $ne: [{ $ifNull: [now, null] }, null] },
                          { $lt: ["$vr.qr_valid_until", now] },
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
      {
        $set: {
          order0: { $ifNull: ["$vm.actual_exit_time", "$vm.actual_entry_time", "$vr.qr_valid_until"] },
          order1: "$vm.id",
        },
      },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: number(p[0]) },
      {
        $replaceWith: {
          member_id: { $ifNull: ["$vm.id", null] },
          request_id: { $ifNull: ["$vm.visitor_request_id", null] },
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
          member_visit_status: { $ifNull: ["$vm.visit_status", null] },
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
          request_visit_status: { $ifNull: ["$vr.visit_status", null] },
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
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
          approved_by_rector_name: { $ifNull: ["$rec.name", null] },
        },
      },
    ]);
  },
};
