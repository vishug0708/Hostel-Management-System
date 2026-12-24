const { number } = require("../config/model");
module.exports = {
  async readHostelCancellationCheckout3(store, p, ctx, now) {
    return store.read("hostel_cancellation_checkout", [
      { $match: { $expr: { $eq: ["$qr_token_hash", { $literal: p[0] }] } } },
      { $replaceWith: { chk: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.chk.cancellation_id"] } } }],
          as: "hc",
        },
      },
      { $unwind: { path: "$hc", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $limit: 1 },
      {
        $replaceWith: {
          checkout_id: { $ifNull: ["$chk.id", null] },
          cancellation_id: { $ifNull: ["$chk.cancellation_id", null] },
          pass_code: { $ifNull: ["$chk.pass_code", null] },
          qr_status: { $ifNull: ["$chk.qr_status", null] },
          generated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$chk.generated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          actual_checkout_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$chk.actual_checkout_at", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          verified_by_security_id: { $ifNull: ["$chk.verified_by_security_id", null] },
          verified_by_security_name: { $ifNull: ["$chk.verified_by_security_name", null] },
          identity_verified: { $ifNull: ["$chk.identity_verified", null] },
          security_remarks: { $ifNull: ["$chk.security_remarks", null] },
          cancellation_code: { $ifNull: ["$hc.cancellation_code", null] },
          student_id: { $ifNull: ["$hc.student_id", null] },
          hostel_name: { $ifNull: ["$hc.hostel_name", null] },
          room_no: { $ifNull: ["$hc.room_no", null] },
          block: { $ifNull: ["$hc.block", null] },
          bed_no: { $ifNull: ["$hc.bed_no", null] },
          expected_leaving_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: { input: "$hc.expected_leaving_date", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rector_approval_status: { $ifNull: ["$hc.rector_approval_status", null] },
          room_inspection_status: { $ifNull: ["$hc.room_inspection_status", null] },
          key_submission_status: { $ifNull: ["$hc.key_submission_status", null] },
          admin_approval_status: { $ifNull: ["$hc.admin_approval_status", null] },
          financial_clearance_status: { $ifNull: ["$hc.financial_clearance_status", null] },
          security_checkout_status: { $ifNull: ["$hc.security_checkout_status", null] },
          refund_status: { $ifNull: ["$hc.refund_status", null] },
          approved_refund_amount: { $ifNull: ["$hc.approved_refund_amount", null] },
          overall_status: { $ifNull: ["$hc.overall_status", null] },
          final_cancellation_status: { $ifNull: ["$hc.final_cancellation_status", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
        },
      },
    ]);
  },
  async updateHostelCancellationCheckout2(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_checkout",
      { $and: [{ $eq: ["$id", { $literal: number(p[3]) }] }, { $eq: ["$qr_status", "Active"] }] },
      {
        qr_status: "Used",
        actual_checkout_at: now,
        verified_by_security_id: { $literal: p[0] },
        verified_by_security_name: { $literal: p[1] },
        identity_verified: 1,
        security_remarks: { $literal: p[2] },
      },
    );
  },
  async updateHostelCancellationRequests7(store, p, ctx, now) {
    return store.change(
      "hostel_cancellation_requests",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { security_checkout_status: "Completed", overall_status: { $literal: p[0] } },
    );
  },
  async readHostelCancellationCheckout4(store, p, ctx, now) {
    return store.read("hostel_cancellation_checkout", [
      { $replaceWith: { chk: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.chk.cancellation_id"] } } }],
          as: "hc",
        },
      },
      { $unwind: { path: "$hc", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.hc.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      { $set: { order0: { $ifNull: ["$chk.actual_checkout_at", "$chk.generated_at"] }, order1: "$chk.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$chk.id", null] },
          cancellation_id: { $ifNull: ["$chk.cancellation_id", null] },
          pass_code: { $ifNull: ["$chk.pass_code", null] },
          qr_status: { $ifNull: ["$chk.qr_status", null] },
          generated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$chk.generated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          actual_checkout_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: { input: "$chk.actual_checkout_at", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          verified_by_security_name: { $ifNull: ["$chk.verified_by_security_name", null] },
          cancellation_code: { $ifNull: ["$hc.cancellation_code", null] },
          student_id: { $ifNull: ["$hc.student_id", null] },
          hostel_name: { $ifNull: ["$hc.hostel_name", null] },
          room_no: { $ifNull: ["$hc.room_no", null] },
          block: { $ifNull: ["$hc.block", null] },
          bed_no: { $ifNull: ["$hc.bed_no", null] },
          expected_leaving_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: { input: "$hc.expected_leaving_date", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          security_checkout_status: { $ifNull: ["$hc.security_checkout_status", null] },
          overall_status: { $ifNull: ["$hc.overall_status", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          student_photo: { $ifNull: ["$s.photo", null] },
        },
      },
    ]);
  },
};
