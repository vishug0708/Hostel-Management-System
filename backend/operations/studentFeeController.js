const { number } = require("../config/model");
module.exports = {
  async readFeeInvoices17(store, p, ctx, now) {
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
      { $replaceWith: { fi: "$$ROOT" } },
      {
        $lookup: {
          from: "fee_structures",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fi.fee_structure_id"] } } }],
          as: "fs",
        },
      },
      { $unwind: { path: "$fs", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$fi.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fi.id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fi.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          student_id: { $ifNull: ["$fi.student_id", null] },
          fee_structure_id: { $ifNull: ["$fi.fee_structure_id", null] },
          academic_year: { $ifNull: ["$fi.academic_year", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$fi.semester_number", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          total_amount: { $ifNull: ["$fi.total_amount", null] },
          paid_amount: { $ifNull: ["$fi.paid_amount", null] },
          balance_amount: { $ifNull: ["$fi.balance_amount", null] },
          issue_date: { $ifNull: ["$fi.issue_date", null] },
          due_date: { $ifNull: ["$fi.due_date", null] },
          status: { $ifNull: ["$fi.status", null] },
          remarks: { $ifNull: ["$fi.remarks", null] },
          created_at: { $ifNull: ["$fi.created_at", null] },
          structure_title: {
            $ifNull: [{ $ifNull: ["$fs.title", "$fs.structure_name", "Hostel Semester Fee"] }, null],
          },
        },
      },
    ]);
  },
  async readFeeInvoiceItems4(store, p, ctx, now) {
    return store.read("fee_invoice_items", [
      { $match: { $expr: { $eq: ["$invoice_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoice_items: "$$ROOT" } },

      {
        $replaceWith: {
          charge_name: { $ifNull: ["$fee_invoice_items.charge_name", null] },
          amount: { $ifNull: ["$fee_invoice_items.amount", null] },
        },
      },
    ]);
  },
  async readFeePayments10(store, p, ctx, now) {
    return store.read("fee_payments", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$invoice_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Success"] }],
          },
        },
      },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      { $set: { order0: "$fee_payments.payment_date" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_payments.id", null] },
          amount: { $ifNull: ["$fee_payments.amount", null] },
          payment_method: { $ifNull: ["$fee_payments.payment_method", null] },
          payment_date: { $ifNull: ["$fee_payments.payment_date", null] },
          receipt_no: { $ifNull: ["$fee_payments.receipt_no", null] },
          status: { $ifNull: ["$fee_payments.status", null] },
          razorpay_payment_id: { $ifNull: ["$fee_payments.razorpay_payment_id", null] },
        },
      },
    ]);
  },
  async readFeeInvoices18(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { fi: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fi.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      {
        $replaceWith: {
          id: { $ifNull: ["$fi.id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fi.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$fi.total_amount", null] },
          paid_amount: { $ifNull: ["$fi.paid_amount", null] },
          balance_amount: { $ifNull: ["$fi.balance_amount", null] },
          status: { $ifNull: ["$fi.status", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$fi.semester_number", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
        },
      },
    ]);
  },
  async createFeePayments1(store, p, ctx, now) {
    return store.add(
      "fee_payments",
      [
        {
          invoice_id: number(p[0]),
          student_id: number(p[1]),
          amount: number(p[2]),
          payment_method: "Razorpay Test",
          razorpay_order_id: p[3],
          status: "Pending",
        },
      ],
      "insert",
      [],
    );
  },
  async readFeePayments11(store, p, ctx, now) {
    return store.read("fee_payments", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$razorpay_payment_id", { $literal: p[0] }] }, { $eq: ["$status", "Success"] }],
          },
        },
      },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$fee_payments", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readFeeInvoices19(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$id", { $literal: number(p[0]) }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { fi: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fi.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      {
        $replaceWith: {
          id: { $ifNull: ["$fi.id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fi.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$fi.total_amount", null] },
          paid_amount: { $ifNull: ["$fi.paid_amount", null] },
          balance_amount: { $ifNull: ["$fi.balance_amount", null] },
          status: { $ifNull: ["$fi.status", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$fi.semester_number", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
        },
      },
    ]);
  },
  async updateFeePayments1(store, p, ctx, now) {
    return store.change(
      "fee_payments",
      {
        $and: [
          { $eq: ["$razorpay_order_id", { $literal: p[2] }] },
          { $eq: ["$student_id", { $literal: number(p[3]) }] },
        ],
      },
      {
        status: "Success",
        razorpay_signature: { $literal: p[0] },
        payment_date: now,
        amount: { $literal: number(p[1]) },
      },
    );
  },
  async createFeePayments2(store, p, ctx, now) {
    return store.add(
      "fee_payments",
      [
        {
          invoice_id: number(p[0]),
          student_id: number(p[1]),
          amount: number(p[2]),
          payment_method: "Razorpay Test",
          razorpay_order_id: p[3],
          razorpay_payment_id: p[4],
          razorpay_signature: p[5],
          status: "Success",
          payment_date: now,
        },
      ],
      "insert",
      [],
    );
  },
  async readFeePayments12(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$razorpay_order_id", { $literal: p[0] }] } } },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$fee_payments.id", null] } } },
    ]);
  },
  async updateFeePayments2(store, p, ctx, now) {
    return store.change(
      "fee_payments",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { razorpay_payment_id: { $literal: p[0] } },
    );
  },
  async updateFeePayments3(store, p, ctx, now) {
    return store.change(
      "fee_payments",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { receipt_no: { $literal: p[0] } },
    );
  },
  async createFeeReceipts1(store, p, ctx, now) {
    return store.add(
      "fee_receipts",
      [
        {
          receipt_no: p[0],
          payment_id: number(p[1]),
          invoice_id: number(p[2]),
          student_id: number(p[3]),
          amount: number(p[4]),
          payment_date: now,
        },
      ],
      "insert",
      [],
    );
  },
  async updateFeeInvoices4(store, p, ctx, now) {
    return store.change(
      "fee_invoices",
      { $eq: ["$id", { $literal: number(p[3]) }] },
      {
        paid_amount: { $literal: number(p[0]) },
        balance_amount: { $literal: number(p[1]) },
        status: { $literal: p[2] },
      },
    );
  },
  async createFees2(store, p, ctx, now) {
    return store.add(
      "fees",
      [
        {
          student_id: number(p[0]),
          amount: number(p[1]),
          status: p[2],
          payment_method: "Razorpay",
          payment_date: now.slice(0, 10),
        },
      ],
      "insert",
      [],
    );
  },
  async readFeeInvoiceItems5(store, p, ctx, now) {
    return store.read("fee_invoice_items", [
      { $match: { $expr: { $eq: ["$invoice_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoice_items: "$$ROOT" } },

      {
        $replaceWith: {
          charge_name: { $ifNull: ["$fee_invoice_items.charge_name", null] },
          amount: { $ifNull: ["$fee_invoice_items.amount", null] },
        },
      },
    ]);
  },
  async readFeeReceipts3(store, p, ctx, now) {
    return store.read("fee_receipts", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$receipt_no", { $literal: p[0] }] },
              { $eq: ["$student_id", { $literal: number(p[1]) }] },
            ],
          },
        },
      },
      { $replaceWith: { fr: "$$ROOT" } },
      {
        $lookup: {
          from: "fee_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fr.payment_id"] } } }],
          as: "fp",
        },
      },
      { $unwind: { path: "$fp", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fr.invoice_id"] } } }],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fr.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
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

      {
        $replaceWith: {
          receipt_no: { $ifNull: ["$fr.receipt_no", null] },
          amount: { $ifNull: ["$fr.amount", null] },
          payment_date: { $ifNull: ["$fr.payment_date", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          razorpay_payment_id: { $ifNull: ["$fp.razorpay_payment_id", null] },
          razorpay_order_id: { $ifNull: ["$fp.razorpay_order_id", null] },
          invoice_no: {
            $ifNull: [
              {
                $ifNull: [
                  "$fi.invoice_no",
                  "$fi.invoice_number",
                  {
                    $concat: [
                      { $convert: { input: "INV-", to: "string", onNull: "", onError: "" } },
                      { $convert: { input: "$fi.id", to: "string", onNull: "", onError: "" } },
                    ],
                  },
                ],
              },
              null,
            ],
          },
          academic_year: { $ifNull: ["$fi.academic_year", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$fi.semester_number", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fi.semester_number", null] },
          invoice_total: { $ifNull: ["$fi.total_amount", null] },
          invoice_paid: { $ifNull: ["$fi.paid_amount", null] },
          invoice_balance: { $ifNull: ["$fi.balance_amount", null] },
          student_id: { $ifNull: ["$s.id", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readFeeInvoiceItems6(store, p, ctx, now) {
    return store.read("fee_invoice_items", [
      { $replaceWith: { fee_invoice_items: "$$ROOT" } },
      {
        $lookup: {
          from: "fee_receipts",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { fee_receipts: "$$ROOT" } },
            { $match: { $expr: { $eq: ["$fee_receipts.receipt_no", { $literal: p[0] }] } } },
            { $replaceWith: { scalar: { $ifNull: ["$fee_receipts.invoice_id", null] } } },
          ],
          as: "sub0",
        },
      },
      {
        $match: {
          $expr: { $eq: ["$fee_invoice_items.invoice_id", { $ifNull: [{ $first: "$sub0.scalar" }, null] }] },
        },
      },
      {
        $replaceWith: {
          charge_name: { $ifNull: ["$fee_invoice_items.charge_name", null] },
          amount: { $ifNull: ["$fee_invoice_items.amount", null] },
        },
      },
    ]);
  },
};
