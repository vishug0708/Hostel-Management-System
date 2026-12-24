const { number, array } = require("../config/model");
module.exports = {
  async readFeeInvoices20(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$student_id", { $literal: number(p[0]) }] },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$status", null] }, null] },
                  { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                  { $ne: ["$status", "Cancelled"] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      { $set: { order0: "$fee_invoices.semester_number", order1: "$fee_invoices.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_invoices.id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fee_invoices.invoice_no",
                  "$fee_invoices.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fee_invoices.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          academic_year: { $ifNull: ["$fee_invoices.academic_year", null] },
          semester_number: { $ifNull: ["$fee_invoices.semester_number", null] },
          total_amount: { $ifNull: ["$fee_invoices.total_amount", null] },
          paid_amount: { $ifNull: ["$fee_invoices.paid_amount", null] },
          balance_amount: { $ifNull: ["$fee_invoices.balance_amount", null] },
          status: { $ifNull: ["$fee_invoices.status", null] },
        },
      },
    ]);
  },
  async readFeeInvoiceItems7(store, p, ctx, now) {
    p = [p];
    return store.read("fee_invoice_items", [
      { $match: { $expr: { $in: ["$invoice_id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { fee_invoice_items: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$fee_invoice_items.id", null] },
          invoice_id: { $ifNull: ["$fee_invoice_items.invoice_id", null] },
          charge_name: { $ifNull: ["$fee_invoice_items.charge_name", null] },
          amount: { $ifNull: ["$fee_invoice_items.amount", null] },
        },
      },
    ]);
  },
  async readFeePayments13(store, p, ctx, now) {
    return store.read("fee_payments", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Success"] }],
          },
        },
      },
      { $replaceWith: { fp: "$$ROOT" } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.invoice_id"] } } }],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$fp.payment_date", order1: "$fp.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fp.id", null] },
          invoice_id: { $ifNull: ["$fp.invoice_id", null] },
          amount: { $ifNull: ["$fp.amount", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          payment_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$fp.payment_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          razorpay_order_id: { $ifNull: ["$fp.razorpay_order_id", null] },
          razorpay_payment_id: { $ifNull: ["$fp.razorpay_payment_id", null] },
          receipt_no: { $ifNull: ["$fp.receipt_no", null] },
          status: { $ifNull: ["$fp.status", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fp.invoice_id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readHostelCancellationRefunds4(store, p, ctx, now) {
    return store.read("hostel_cancellation_refunds", [
      { $replaceWith: { r: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.r.cancellation_id"] } } }],
          as: "req",
        },
      },
      { $unwind: { path: "$req", preserveNullAndEmptyArrays: false } },
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$req.student_id", { $literal: number(p[0]) }] },
              { $eq: ["$r.refund_status", "Successful"] },
            ],
          },
        },
      },
      {
        $group: {
          _id: ["$r.razorpay_payment_id"],
          total0: { $sum: "$r.refund_amount" },
          r: { $first: "$r" },
          req: { $first: "$req" },
        },
      },
      {
        $replaceWith: {
          razorpay_payment_id: { $ifNull: ["$r.razorpay_payment_id", null] },
          total_refunded: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readHostelCancellationInspections1(store, p, ctx, now) {
    return store.read("hostel_cancellation_inspections", [
      { $match: { $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { insp: "$$ROOT" } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.insp.rector_id"] } } }],
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$insp.id", null] },
          cancellation_id: { $ifNull: ["$insp.cancellation_id", null] },
          rector_id: { $ifNull: ["$insp.rector_id", null] },
          electrical_inspected: { $ifNull: ["$insp.electrical_inspected", null] },
          bed_mattress_inspected: { $ifNull: ["$insp.bed_mattress_inspected", null] },
          hostel_property_inspected: { $ifNull: ["$insp.hostel_property_inspected", null] },
          furniture_inspected: { $ifNull: ["$insp.furniture_inspected", null] },
          room_key_submitted: { $ifNull: ["$insp.room_key_submitted", null] },
          inspection_remarks: { $ifNull: ["$insp.inspection_remarks", null] },
          inspection_status: { $ifNull: ["$insp.inspection_status", null] },
          inspection_completed_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$insp.inspection_completed_at",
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
          created_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$insp.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          updated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$insp.updated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          inspected_by_name: { $ifNull: ["$rec.name", null] },
        },
      },
    ]);
  },
  async readHostelCancellationInspections2(store, p, ctx, now) {
    return store.read("hostel_cancellation_inspections", [
      { $match: { $expr: { $eq: ["$cancellation_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { insp: "$$ROOT" } },
      {
        $lookup: {
          from: "rectors",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.insp.rector_id"] } } }],
          as: "rec",
        },
      },
      { $unwind: { path: "$rec", preserveNullAndEmptyArrays: true } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$insp.id", null] },
          cancellation_id: { $ifNull: ["$insp.cancellation_id", null] },
          rector_id: { $ifNull: ["$insp.rector_id", null] },
          electrical_inspected: { $ifNull: ["$insp.electrical_inspected", null] },
          bed_mattress_inspected: { $ifNull: ["$insp.bed_mattress_inspected", null] },
          hostel_property_inspected: { $ifNull: ["$insp.hostel_property_inspected", null] },
          furniture_inspected: { $ifNull: ["$insp.furniture_inspected", null] },
          room_key_submitted: { $ifNull: [{ $ifNull: ["$insp.key_returned", 0] }, null] },
          inspection_remarks: { $ifNull: ["$insp.inspection_remarks", null] },
          inspection_status: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: {
                        $and: [
                          {
                            $and: [
                              {
                                $and: [
                                  {
                                    $and: [
                                      { $eq: ["$insp.electrical_inspected", 1] },
                                      { $eq: ["$insp.bed_mattress_inspected", 1] },
                                    ],
                                  },
                                  { $eq: ["$insp.hostel_property_inspected", 1] },
                                ],
                              },
                              { $eq: ["$insp.furniture_inspected", 1] },
                            ],
                          },
                          { $eq: [{ $ifNull: ["$insp.key_returned", 0] }, 1] },
                        ],
                      },
                      then: "Completed",
                    },
                  ],
                  default: "Pending",
                },
              },
              null,
            ],
          },
          inspection_completed_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: {
                    $convert: {
                      input: "$insp.inspection_completed_at",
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
          created_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$insp.created_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          updated_at: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%dT%H:%M:%SZ",
                  date: { $convert: { input: "$insp.updated_at", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          inspected_by_name: { $ifNull: ["$rec.name", null] },
        },
      },
    ]);
  },
  async createHostelCancellationInspections1(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_inspections",
      [
        {
          cancellation_id: number(p[0]),
          rector_id: number(p[1]),
          electrical_inspected: p[2],
          bed_mattress_inspected: p[3],
          hostel_property_inspected: p[4],
          furniture_inspected: p[5],
          room_key_submitted: p[6],
          inspection_remarks: p[7],
          inspection_status: p[8],
          inspection_completed_at: ctx.optCompleted,
        },
      ],
      "merge",
      [
        "rector_id",
        "electrical_inspected",
        "bed_mattress_inspected",
        "hostel_property_inspected",
        "furniture_inspected",
        "room_key_submitted",
        "inspection_remarks",
        "inspection_status",
        "inspection_completed_at",
      ],
    );
  },
  async createHostelCancellationInspections2(store, p, ctx, now) {
    return store.add(
      "hostel_cancellation_inspections",
      [
        {
          cancellation_id: number(p[0]),
          rector_id: number(p[1]),
          electrical_inspected: p[2],
          bed_mattress_inspected: p[3],
          hostel_property_inspected: p[4],
          furniture_inspected: p[5],
          key_returned: p[6],
          inspection_remarks: p[7],
          inspection_completed_at: ctx.optCompleted,
        },
      ],
      "merge",
      [
        "rector_id",
        "electrical_inspected",
        "bed_mattress_inspected",
        "hostel_property_inspected",
        "furniture_inspected",
        "key_returned",
        "inspection_remarks",
        "inspection_completed_at",
      ],
    );
  },
};
