const { number, array } = require("../config/model");
module.exports = {
  async readVisitorMembers1(store, p, ctx, now) {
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
          qr_token_encrypted: { $ifNull: ["$vm.qr_token_encrypted", null] },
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
  async readVisitorRequests2(store, p, ctx, now) {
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
              student_hostel: { $ifNull: ["$s.hostel", null] },
              approved_by_rector_name: { $ifNull: ["$rec.name", null] },
              approved_by_rector_phone: { $ifNull: ["$rec.phone", null] },
              rejected_by_rector_name: { $ifNull: ["$rej.name", null] },
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readVisitorRequests3(store, p, ctx, now) {
    return store.read("visitor_requests", [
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
          approved_by_rector_phone: { $ifNull: ["$rec.phone", null] },
          rejected_by_rector_name: { $ifNull: ["$rej.name", null] },
        },
      },
    ]);
  },
  async readVisitorScanLogs1(store, p, ctx, now) {
    return store.read("visitor_scan_logs", [
      { $match: { $expr: { $eq: ["$visitor_request_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "security",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.l.security_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$l.scanned_at", order1: "$l.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 30 },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          pass_code: { $ifNull: ["$l.pass_code", null] },
          scan_action: { $ifNull: ["$l.scan_action", null] },
          verification_status: { $ifNull: ["$l.verification_status", null] },
          is_late_exit: { $ifNull: ["$l.is_late_exit", null] },
          late_exit_minutes: { $ifNull: ["$l.late_exit_minutes", null] },
          remarks: { $ifNull: ["$l.remarks", null] },
          scanned_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$l.scanned_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          security_name: { $ifNull: ["$s.name", null] },
        },
      },
    ]);
  },
  async updateVisitorMembers1(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      {
        email_status: "Sent",
        email_attempts: { $add: ["$email_attempts", 1] },
        email_sent_at: now,
        email_error: null,
      },
    );
  },
  async updateVisitorMembers2(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      {
        email_status: "Failed",
        email_attempts: { $add: ["$email_attempts", 1] },
        email_error: { $literal: p[0] },
      },
    );
  },
  async readVisitorRequests4(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { vr: "$$ROOT" } },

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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readVisitorMembers2(store, p, ctx, now) {
    return store.read("visitor_members", [
      { $match: { $expr: { $eq: ["$visitor_request_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_members: "$$ROOT" } },

      { $set: { order0: "$visitor_members.visitor_number" } },
      { $sort: { order0: 1 } },
      { $replaceWith: { $mergeObjects: ["$visitor_members", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateVisitorRequests1(store, p, ctx, now) {
    return store.change(
      "visitor_requests",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      {
        rector_status: "Approved",
        visit_status: "Awaiting Entry",
        approved_by_rector_id: { $literal: number(p[0]) },
        approved_at: now,
        qr_valid_until: { $literal: p[1] },
      },
    );
  },
  async updateVisitorMembers3(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        pass_code: { $literal: p[0] },
        qr_token_hash: { $literal: p[1] },
        qr_token_encrypted: { $literal: p[2] },
        visit_status: "Awaiting Entry",
        email_status: "Pending",
        email_error: null,
      },
    );
  },
  async readVisitorRequests5(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_requests.id", null] },
          request_code: { $ifNull: ["$visitor_requests.request_code", null] },
          student_id: { $ifNull: ["$visitor_requests.student_id", null] },
          hostel_name: { $ifNull: ["$visitor_requests.hostel_name", null] },
          rector_status: { $ifNull: ["$visitor_requests.rector_status", null] },
        },
      },
    ]);
  },
  async updateVisitorRequests2(store, p, ctx, now) {
    return store.change(
      "visitor_requests",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      {
        rector_status: "Rejected",
        visit_status: "Rejected",
        rejected_by_rector_id: { $literal: p[0] },
        rejected_at: now,
        rejection_reason: { $literal: p[1] },
      },
    );
  },
  async updateVisitorMembers4(store, p, ctx, now) {
    return store.change(
      "visitor_members",
      { $eq: ["$visitor_request_id", { $literal: number(p[0]) }] },
      { visit_status: "Rejected" },
    );
  },
};
