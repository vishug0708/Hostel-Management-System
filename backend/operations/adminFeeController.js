const { number, array, criteria, pattern } = require("../config/model");
module.exports = {
  async readFeeInvoices3(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        all: [0, (args) => ({ $eq: [1, 1] })],
        academic_year: [1, (args) => ({ $eq: ["$fi.academic_year", { $literal: args[0] }] })],
        semester_number: [1, (args) => ({ $eq: ["$fi.semester_number", { $literal: number(args[0]) }] })],
      },
      false,
    );
    return store.read("fee_invoices", [
      { $replaceWith: { fi: "$$ROOT" } },
      { $match: { $expr: filters } },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fi.id", null] }, null] }, 1, 0] } },
                total1: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                              { $ne: ["$fi.status", "Cancelled"] },
                            ],
                          },
                          then: "$fi.total_amount",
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
                              { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                              { $ne: ["$fi.status", "Cancelled"] },
                            ],
                          },
                          then: "$fi.paid_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                              { $ne: ["$fi.status", "Cancelled"] },
                            ],
                          },
                          then: "$fi.balance_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total4: {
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
                                      { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                                      { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                                      { $ne: ["$fi.status", "Cancelled"] },
                                    ],
                                  },
                                  {
                                    $and: [
                                      { $ne: [{ $ifNull: ["$fi.balance_amount", null] }, null] },
                                      { $ne: [{ $ifNull: [0, null] }, null] },
                                      { $gt: ["$fi.balance_amount", 0] },
                                    ],
                                  },
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$fi.due_date", null] }, null] },
                                  { $ne: [{ $ifNull: [now.slice(0, 10), null] }, null] },
                                  { $lt: ["$fi.due_date", now.slice(0, 10)] },
                                ],
                              },
                            ],
                          },
                          then: "$fi.balance_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total5: {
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
                                      { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                                      { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                                      { $ne: ["$fi.status", "Cancelled"] },
                                    ],
                                  },
                                  {
                                    $and: [
                                      { $ne: [{ $ifNull: ["$fi.balance_amount", null] }, null] },
                                      { $ne: [{ $ifNull: [0, null] }, null] },
                                      { $gt: ["$fi.balance_amount", 0] },
                                    ],
                                  },
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$fi.due_date", null] }, null] },
                                  { $ne: [{ $ifNull: [now.slice(0, 10), null] }, null] },
                                  { $gte: ["$fi.due_date", now.slice(0, 10)] },
                                ],
                              },
                            ],
                          },
                          then: "$fi.balance_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total6: {
                  $addToSet: {
                    $switch: {
                      branches: [{ case: { $eq: ["$fi.status", "Paid"] }, then: "$fi.student_id" }],
                      default: null,
                    },
                  },
                },
                total7: {
                  $addToSet: {
                    $switch: {
                      branches: [
                        {
                          case: { $in: ["$fi.status", ["Unpaid", "Partially Paid", "Overdue"]] },
                          then: "$fi.student_id",
                        },
                      ],
                      default: null,
                    },
                  },
                },
                fi: { $first: "$fi" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          total_invoices: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_assigned: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          total_collected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          total_balance: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          overdue_fees: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total4", 0] }, 0] }, null] },
          pending_fees: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total5", 0] }, 0] }, null] },
          paid_students_count: {
            $ifNull: [{ $size: { $setDifference: [{ $ifNull: ["$total6", []] }, [null]] } }, null],
          },
          pending_students_count: {
            $ifNull: [{ $size: { $setDifference: [{ $ifNull: ["$total7", []] }, [null]] } }, null],
          },
        },
      },
    ]);
  },
  async readFeePayments3(store, p, ctx, now) {
    return store.read("fee_payments", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $eq: ["$status", "Success"] },
                  {
                    $eq: [
                      {
                        $month: {
                          $convert: {
                            input: {
                              $dateToString: {
                                format: "%Y-%m-%d",
                                date: {
                                  $convert: {
                                    input: "$payment_date",
                                    to: "date",
                                    onError: null,
                                    onNull: null,
                                  },
                                },
                                onNull: null,
                              },
                            },
                            to: "date",
                            onError: null,
                            onNull: null,
                          },
                        },
                      },
                      {
                        $month: {
                          $convert: {
                            input: {
                              $dateToString: {
                                format: "%Y-%m-%d",
                                date: {
                                  $convert: {
                                    input: now.slice(0, 10),
                                    to: "date",
                                    onError: null,
                                    onNull: null,
                                  },
                                },
                                onNull: null,
                              },
                            },
                            to: "date",
                            onError: null,
                            onNull: null,
                          },
                        },
                      },
                    ],
                  },
                ],
              },
              {
                $eq: [
                  {
                    $year: {
                      $convert: {
                        input: {
                          $dateToString: {
                            format: "%Y-%m-%d",
                            date: {
                              $convert: {
                                input: "$payment_date",
                                to: "date",
                                onError: null,
                                onNull: null,
                              },
                            },
                            onNull: null,
                          },
                        },
                        to: "date",
                        onError: null,
                        onNull: null,
                      },
                    },
                  },
                  {
                    $year: {
                      $convert: {
                        input: {
                          $dateToString: {
                            format: "%Y-%m-%d",
                            date: {
                              $convert: { input: now.slice(0, 10), to: "date", onError: null, onNull: null },
                            },
                            onNull: null,
                          },
                        },
                        to: "date",
                        onError: null,
                        onNull: null,
                      },
                    },
                  },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: "$fee_payments.amount" },
                fee_payments: { $first: "$fee_payments" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: { monthly_collected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] } },
      },
    ]);
  },
  async readStudents3(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { students: "$$ROOT" } },
      { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, students: { $first: "$students" } } }] } },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { count: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readInfo1(store, p, ctx, now) {
    return store.read("_sequences", [
      { $limit: 1 },
      { $facet: { seed: [{ $limit: 1 }] } },
      { $replaceWith: { row: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { students: "$$ROOT" } },
            {
              $facet: {
                rows: [
                  {
                    $group: {
                      _id: null,
                      total0: { $sum: "$students.hostel_fee" },
                      students: { $first: "$students" },
                    },
                  },
                ],
              },
            },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      {
        $lookup: {
          from: "fees",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { fees: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $in: [
                    {
                      $toLower: { $convert: { input: "$fees.status", to: "string", onNull: "", onError: "" } },
                    },
                    ["paid", "success", "completed"],
                  ],
                },
              },
            },
            {
              $facet: {
                rows: [{ $group: { _id: null, total0: { $sum: "$fees.amount" }, fees: { $first: "$fees" } } }],
              },
            },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
          ],
          as: "sub1",
        },
      },
      {
        $replaceWith: {
          legacyTotal: { $ifNull: [{ $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, null] }, 0] }, null] },
          legacyCollected: {
            $ifNull: [{ $ifNull: [{ $ifNull: [{ $first: "$sub1.scalar" }, null] }, 0] }, null],
          },
        },
      },
    ]);
  },
  async readFeeInvoices4(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$status", "Cancelled"] },
            ],
          },
        },
      },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      {
        $group: {
          _id: ["$fee_invoices.academic_year", "$fee_invoices.semester_number"],
          total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fee_invoices.id", null] }, null] }, 1, 0] } },
          total1: { $sum: "$fee_invoices.total_amount" },
          total2: { $sum: "$fee_invoices.paid_amount" },
          total3: { $sum: "$fee_invoices.balance_amount" },
          fee_invoices: { $first: "$fee_invoices" },
        },
      },
      { $set: { order0: "$fee_invoices.academic_year", order1: "$fee_invoices.semester_number" } },
      { $sort: { order0: -1, order1: 1 } },
      { $limit: 6 },
      {
        $replaceWith: {
          academic_year: { $ifNull: ["$fee_invoices.academic_year", null] },
          semester_number: { $ifNull: ["$fee_invoices.semester_number", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  {
                    $convert: { input: "$fee_invoices.semester_number", to: "string", onNull: "", onError: "" },
                  },
                ],
              },
              null,
            ],
          },
          total_invoices: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          total_assigned: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          total_collected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          total_pending: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeePayments4(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$status", "Success"] } } },
      { $replaceWith: { fp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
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
      { $limit: 10 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fp.id", null] },
          invoice_id: { $ifNull: ["$fp.invoice_id", null] },
          student_id: { $ifNull: ["$fp.student_id", null] },
          amount: { $ifNull: ["$fp.amount", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          payment_date: { $ifNull: ["$fp.payment_date", null] },
          status: { $ifNull: ["$fp.status", null] },
          receipt_no: { $ifNull: ["$fp.receipt_no", null] },
          razorpay_payment_id: { $ifNull: ["$fp.razorpay_payment_id", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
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
        },
      },
    ]);
  },
  async readFees1(store, p, ctx, now) {
    return store.read("fees", [
      { $replaceWith: { f: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.f.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$f.payment_date", order1: "$f.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 10 },
      {
        $replaceWith: {
          id: { $ifNull: ["$f.id", null] },
          student_id: { $ifNull: ["$f.student_id", null] },
          room_id: { $ifNull: ["$f.room_id", null] },
          amount: { $ifNull: ["$f.amount", null] },
          status: { $ifNull: ["$f.status", null] },
          payment_method: { $ifNull: ["$f.payment_method", null] },
          payment_date: { $ifNull: ["$f.payment_date", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
        },
      },
    ]);
  },
  async readFeeStructures1(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $replaceWith: { fs: "$$ROOT" } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$fee_structure_id", "$$parent.fs.id"] },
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
          ],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: true } },
      {
        $group: {
          _id: ["$fs.id"],
          total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fi.id", null] }, null] }, 1, 0] } },
          fs: { $first: "$fs" },
          fi: { $first: "$fi" },
        },
      },
      { $set: { order0: "$fs.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fs.id", null] },
          title: { $ifNull: [{ $ifNull: ["$fs.title", "$fs.structure_name", "Hostel Fee"] }, null] },
          structure_name: { $ifNull: [{ $ifNull: ["$fs.structure_name", "$fs.title", "Hostel Fee"] }, null] },
          academic_year: { $ifNull: ["$fs.academic_year", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  { $convert: { input: "$fs.semester_number", to: "string", onNull: "", onError: "" } },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fs.semester_number", null] },
          total_amount: { $ifNull: ["$fs.total_amount", null] },
          is_active: { $ifNull: ["$fs.is_active", null] },
          description: { $ifNull: ["$fs.description", null] },
          assigned_invoices_count: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
        },
      },
    ]);
  },
  async readFeeStructureCharges1(store, p, ctx, now) {
    return store.read("fee_structure_charges", [
      { $match: { $expr: { $eq: ["$fee_structure_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structure_charges: "$$ROOT" } },

      { $set: { order0: "$fee_structure_charges.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_structure_charges.id", null] },
          charge_name: { $ifNull: ["$fee_structure_charges.charge_name", null] },
          amount: { $ifNull: ["$fee_structure_charges.amount", null] },
          is_active: { $ifNull: ["$fee_structure_charges.is_active", null] },
        },
      },
    ]);
  },
  async readFeeStructures2(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structures: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$fee_structures.id", null] },
          title: {
            $ifNull: [
              { $ifNull: ["$fee_structures.title", "$fee_structures.structure_name", "Hostel Fee"] },
              null,
            ],
          },
          structure_name: {
            $ifNull: [
              { $ifNull: ["$fee_structures.structure_name", "$fee_structures.title", "Hostel Fee"] },
              null,
            ],
          },
          academic_year: { $ifNull: ["$fee_structures.academic_year", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  {
                    $convert: {
                      input: "$fee_structures.semester_number",
                      to: "string",
                      onNull: "",
                      onError: "",
                    },
                  },
                ],
              },
              null,
            ],
          },
          semester_number: { $ifNull: ["$fee_structures.semester_number", null] },
          total_amount: { $ifNull: ["$fee_structures.total_amount", null] },
          is_active: { $ifNull: ["$fee_structures.is_active", null] },
          description: { $ifNull: ["$fee_structures.description", null] },
        },
      },
    ]);
  },
  async readFeeStructureCharges2(store, p, ctx, now) {
    return store.read("fee_structure_charges", [
      { $match: { $expr: { $eq: ["$fee_structure_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structure_charges: "$$ROOT" } },

      { $set: { order0: "$fee_structure_charges.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_structure_charges.id", null] },
          charge_name: { $ifNull: ["$fee_structure_charges.charge_name", null] },
          amount: { $ifNull: ["$fee_structure_charges.amount", null] },
          is_active: { $ifNull: ["$fee_structure_charges.is_active", null] },
        },
      },
    ]);
  },
  async createFeeStructures1(store, p, ctx, now) {
    return store.add(
      "fee_structures",
      [
        {
          title: p[0],
          structure_name: p[1],
          academic_year: p[2],
          semester: p[3],
          semester_number: number(p[4]),
          total_amount: number(p[5]),
          is_active: number(p[6]),
          status: p[7],
          description: p[8],
        },
      ],
      "insert",
      [],
    );
  },
  async createFeeStructureCharges1(store, p, ctx, now) {
    return store.add(
      "fee_structure_charges",
      [{ fee_structure_id: number(p[0]), charge_name: p[1], amount: number(p[2]), is_active: number(p[3]) }],
      "insert",
      [],
    );
  },
  async readFeeStructures3(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structures: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$fee_structures", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateFeeStructures1(store, p, ctx, now) {
    return store.change(
      "fee_structures",
      { $eq: ["$id", { $literal: number(p[9]) }] },
      {
        title: { $literal: p[0] },
        structure_name: { $literal: p[1] },
        academic_year: { $literal: p[2] },
        semester: { $literal: p[3] },
        semester_number: { $literal: number(p[4]) },
        total_amount: { $literal: number(p[5]) },
        is_active: { $literal: number(p[6]) },
        status: { $literal: p[7] },
        description: { $literal: p[8] },
      },
    );
  },
  async removeFeeStructureCharges1(store, p, ctx, now) {
    return store.remove("fee_structure_charges", { $eq: ["$fee_structure_id", { $literal: number(p[0]) }] });
  },
  async createFeeStructureCharges2(store, p, ctx, now) {
    return store.add(
      "fee_structure_charges",
      [{ fee_structure_id: number(p[0]), charge_name: p[1], amount: number(p[2]), is_active: number(p[3]) }],
      "insert",
      [],
    );
  },
  async readFeeStructures4(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structures: "$$ROOT" } },

      { $replaceWith: { is_active: { $ifNull: ["$fee_structures.is_active", null] } } },
    ]);
  },
  async updateFeeStructures2(store, p, ctx, now) {
    return store.change(
      "fee_structures",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { is_active: { $literal: number(p[0]) } },
    );
  },
  async readStudents4(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        search: [
          4,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[0]) },
                          options: "i",
                        },
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[1]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$s.mobile", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[2]) },
                      options: "i",
                    },
                  },
                ],
              },
              { $eq: ["$s.id", { $literal: number(args[3]) }] },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("students", [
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
      { $match: { $expr: { $and: [{ $eq: [1, 1] }, filters] } } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { fi: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $and: [
                        {
                          $and: [
                            { $eq: ["$fi.student_id", "$$parent.s.id"] },
                            {
                              $and: [
                                { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                                { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                                { $ne: ["$fi.status", "Cancelled"] },
                              ],
                            },
                          ],
                        },
                        {
                          $or: [
                            { $eq: [{ $ifNull: [{ $literal: ctx.optYear }, null] }, null] },
                            { $eq: ["$fi.academic_year", { $literal: ctx.optYear }] },
                          ],
                        },
                      ],
                    },
                    {
                      $or: [
                        { $eq: [{ $ifNull: [{ $literal: ctx.optSem }, null] }, null] },
                        { $eq: ["$fi.semester_number", { $literal: ctx.optSem }] },
                      ],
                    },
                  ],
                },
              },
            },
            { $limit: 1 },
            { $replaceWith: { scalar: { $ifNull: ["$fi.id", null] } } },
          ],
          as: "sub0",
        },
      },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { fi: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $and: [
                        {
                          $and: [
                            { $eq: ["$fi.student_id", "$$parent.s.id"] },
                            {
                              $and: [
                                { $ne: [{ $ifNull: ["$fi.status", null] }, null] },
                                { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
                                { $ne: ["$fi.status", "Cancelled"] },
                              ],
                            },
                          ],
                        },
                        {
                          $or: [
                            { $eq: [{ $ifNull: [{ $literal: ctx.optYear }, null] }, null] },
                            { $eq: ["$fi.academic_year", { $literal: ctx.optYear }] },
                          ],
                        },
                      ],
                    },
                    {
                      $or: [
                        { $eq: [{ $ifNull: [{ $literal: ctx.optSem }, null] }, null] },
                        { $eq: ["$fi.semester_number", { $literal: ctx.optSem }] },
                      ],
                    },
                  ],
                },
              },
            },
            { $limit: 1 },
            {
              $replaceWith: {
                scalar: {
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
              },
            },
          ],
          as: "sub1",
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
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_status: { $ifNull: ["$ra.status", null] },
          existing_invoice_id: { $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, null] }, null] },
          existing_invoice_no: { $ifNull: [{ $ifNull: [{ $first: "$sub1.scalar" }, null] }, null] },
        },
      },
    ]);
  },
  async readFeeStructures5(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_structures: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$fee_structures", {}] } },
      { $unset: "_id" },
    ]);
  },
  async readFeeStructureCharges3(store, p, ctx, now) {
    return store.read("fee_structure_charges", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$fee_structure_id", { $literal: number(p[0]) }] }, { $eq: ["$is_active", 1] }],
          },
        },
      },
      { $replaceWith: { fee_structure_charges: "$$ROOT" } },

      {
        $replaceWith: {
          charge_name: { $ifNull: ["$fee_structure_charges.charge_name", null] },
          amount: { $ifNull: ["$fee_structure_charges.amount", null] },
        },
      },
    ]);
  },
  async readFeeInvoices5(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  {
                    $and: [
                      { $in: ["$student_id", { $literal: array(p[0], true) }] },
                      { $eq: ["$academic_year", { $literal: p[1] }] },
                    ],
                  },
                  { $eq: ["$semester_number", { $literal: number(p[2]) }] },
                ],
              },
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
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fi.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      {
        $replaceWith: {
          student_id: { $ifNull: ["$fi.student_id", null] },
          name: { $ifNull: ["$s.name", null] },
          invoice_no: { $ifNull: [{ $ifNull: ["$fi.invoice_no", "$fi.invoice_number"] }, null] },
        },
      },
    ]);
  },
  async createStudentFeeAssignments1(store, p, ctx, now) {
    return store.add(
      "student_fee_assignments",
      [
        {
          student_id: number(p[0]),
          fee_structure_id: number(p[1]),
          academic_year: p[2],
          semester_number: number(p[3]),
          assigned_amount: number(p[4]),
          assigned_at: now,
          status: "invoiced",
        },
      ],
      "insert",
      [],
    );
  },
  async createFeeInvoices1(store, p, ctx, now) {
    return store.add(
      "fee_invoices",
      [
        {
          invoice_no: p[0],
          invoice_number: p[1],
          student_id: number(p[2]),
          fee_structure_id: number(p[3]),
          fee_assignment_id: p[4],
          academic_year: p[5],
          semester: p[6],
          semester_number: number(p[7]),
          total_amount: number(p[8]),
          paid_amount: 0.0,
          balance_amount: number(p[9]),
          issue_date: p[10],
          due_date: p[11],
          status: "Unpaid",
          remarks: p[12],
        },
      ],
      "insert",
      [],
    );
  },
  async updateFeeInvoices1(store, p, ctx, now) {
    return store.change(
      "fee_invoices",
      { $eq: ["$id", { $literal: number(p[2]) }] },
      { invoice_no: { $literal: p[0] }, invoice_number: { $literal: p[1] } },
    );
  },
  async createFeeInvoiceItems1(store, p, ctx, now) {
    return store.add(
      "fee_invoice_items",
      [{ invoice_id: number(p[0]), charge_name: p[1], amount: number(p[2]) }],
      "insert",
      [],
    );
  },
  async createFees1(store, p, ctx, now) {
    return store.add(
      "fees",
      [{ student_id: number(p[0]), amount: number(p[1]), status: "Pending", payment_date: p[2] }],
      "insert",
      [],
    );
  },
  async updateStudents3(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { hostel_fee: { $literal: number(p[0]) } },
    );
  },
  async readFeeInvoices6(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        all_651: [0, (args) => ({ $eq: [1, 1] })],
        academic_year_655: [1, (args) => ({ $eq: ["$fi.academic_year", { $literal: args[0] }] })],
        semester_number_661: [1, (args) => ({ $eq: ["$fi.semester_number", { $literal: number(args[0]) }] })],
        status: [1, (args) => ({ $eq: ["$fi.status", { $literal: args[0] }] })],
        search_671: [
          5,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          {
                            $regexMatch: {
                              input: {
                                $convert: { input: "$fi.invoice_no", to: "string", onNull: "", onError: "" },
                              },
                              regex: { $literal: pattern(args[0]) },
                              options: "i",
                            },
                          },
                          {
                            $regexMatch: {
                              input: {
                                $convert: {
                                  input: "$fi.invoice_number",
                                  to: "string",
                                  onNull: "",
                                  onError: "",
                                },
                              },
                              regex: { $literal: pattern(args[1]) },
                              options: "i",
                            },
                          },
                        ],
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[2]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[3]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$s.mobile", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[4]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("fee_invoices", [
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
      { $match: { $expr: filters } },
      { $set: { order0: "$fi.id" } },
      { $sort: { order0: -1 } },
      { $skip: number(p[1]) },
      { $limit: number(p[0]) },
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
          invoice_number: { $ifNull: [{ $ifNull: ["$fi.invoice_number", "$fi.invoice_no"] }, null] },
          student_id: { $ifNull: ["$fi.student_id", null] },
          fee_structure_id: { $ifNull: ["$fi.fee_structure_id", null] },
          fee_assignment_id: { $ifNull: ["$fi.fee_assignment_id", null] },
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
          updated_at: { $ifNull: ["$fi.updated_at", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readFeeInvoices7(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        all_651: [0, (args) => ({ $eq: [1, 1] })],
        academic_year_655: [1, (args) => ({ $eq: ["$fi.academic_year", { $literal: args[0] }] })],
        semester_number_661: [1, (args) => ({ $eq: ["$fi.semester_number", { $literal: number(args[0]) }] })],
        status: [1, (args) => ({ $eq: ["$fi.status", { $literal: args[0] }] })],
        search_671: [
          5,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          {
                            $regexMatch: {
                              input: {
                                $convert: { input: "$fi.invoice_no", to: "string", onNull: "", onError: "" },
                              },
                              regex: { $literal: pattern(args[0]) },
                              options: "i",
                            },
                          },
                          {
                            $regexMatch: {
                              input: {
                                $convert: {
                                  input: "$fi.invoice_number",
                                  to: "string",
                                  onNull: "",
                                  onError: "",
                                },
                              },
                              regex: { $literal: pattern(args[1]) },
                              options: "i",
                            },
                          },
                        ],
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[2]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[3]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$s.mobile", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[4]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("fee_invoices", [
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
      { $match: { $expr: filters } },
      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fi.id", null] }, null] }, 1, 0] } },
                fi: { $first: "$fi" },
                s: { $first: "$s" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { total: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readFeeInvoices8(store, p, ctx, now) {
    return store.read("fee_invoices", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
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
          invoice_number: { $ifNull: [{ $ifNull: ["$fi.invoice_number", "$fi.invoice_no"] }, null] },
          student_id: { $ifNull: ["$fi.student_id", null] },
          fee_structure_id: { $ifNull: ["$fi.fee_structure_id", null] },
          fee_assignment_id: { $ifNull: ["$fi.fee_assignment_id", null] },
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
          updated_at: { $ifNull: ["$fi.updated_at", null] },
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
  async readFeeInvoiceItems1(store, p, ctx, now) {
    return store.read("fee_invoice_items", [
      { $match: { $expr: { $eq: ["$invoice_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoice_items: "$$ROOT" } },

      { $set: { order0: "$fee_invoice_items.id" } },
      { $sort: { order0: 1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_invoice_items.id", null] },
          charge_name: { $ifNull: ["$fee_invoice_items.charge_name", null] },
          amount: { $ifNull: ["$fee_invoice_items.amount", null] },
        },
      },
    ]);
  },
  async readFeePayments5(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$invoice_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      { $set: { order0: "$fee_payments.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_payments.id", null] },
          amount: { $ifNull: ["$fee_payments.amount", null] },
          payment_method: { $ifNull: ["$fee_payments.payment_method", null] },
          payment_date: { $ifNull: ["$fee_payments.payment_date", null] },
          razorpay_order_id: { $ifNull: ["$fee_payments.razorpay_order_id", null] },
          razorpay_payment_id: { $ifNull: ["$fee_payments.razorpay_payment_id", null] },
          receipt_no: { $ifNull: ["$fee_payments.receipt_no", null] },
          status: { $ifNull: ["$fee_payments.status", null] },
        },
      },
    ]);
  },
  async readFeeInvoices9(store, p, ctx, now) {
    return store.read("fee_invoices", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$fee_invoices", {}] } },
      { $unset: "_id" },
    ]);
  },
  async removeFeeInvoiceItems1(store, p, ctx, now) {
    return store.remove("fee_invoice_items", { $eq: ["$invoice_id", { $literal: number(p[0]) }] });
  },
  async createFeeInvoiceItems2(store, p, ctx, now) {
    return store.add(
      "fee_invoice_items",
      [{ invoice_id: number(p[0]), charge_name: p[1], amount: number(p[2]) }],
      "insert",
      [],
    );
  },
  async updateFeeInvoices2(store, p, ctx, now) {
    return store.change(
      "fee_invoices",
      { $eq: ["$id", { $literal: number(p[5]) }] },
      {
        total_amount: { $literal: number(p[0]) },
        balance_amount: { $literal: number(p[1]) },
        status: { $literal: p[2] },
        due_date: { $ifNull: [{ $literal: p[3] }, "$due_date"] },
        remarks: { $ifNull: [{ $literal: p[4] }, "$remarks"] },
      },
    );
  },
  async readFeeInvoices10(store, p, ctx, now) {
    return store.read("fee_invoices", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      { $replaceWith: { $mergeObjects: ["$fee_invoices", {}] } },
      { $unset: "_id" },
    ]);
  },
  async updateFeeInvoices3(store, p, ctx, now) {
    return store.change(
      "fee_invoices",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      {
        status: "Cancelled",
        remarks: {
          $concat: [
            { $convert: { input: { $ifNull: ["$remarks", ""] }, to: "string", onNull: "", onError: "" } },
            { $convert: { input: " [Cancelled: ", to: "string", onNull: "", onError: "" } },
            { $convert: { input: { $literal: p[0] }, to: "string", onNull: "", onError: "" } },
            { $convert: { input: "]", to: "string", onNull: "", onError: "" } },
          ],
        },
      },
    );
  },
  async readStudents5(store, p, ctx, now) {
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
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          hostel: { $ifNull: ["$s.hostel", null] },
          hostel_fee: { $ifNull: ["$s.hostel_fee", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
        },
      },
    ]);
  },
  async readFeeInvoices11(store, p, ctx, now) {
    return store.read("fee_invoices", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fi: "$$ROOT" } },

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
        },
      },
    ]);
  },
  async readFeeInvoiceItems2(store, p, ctx, now) {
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
  async readFeePayments6(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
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
          $mergeObjects: [
            "$fp",
            {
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
            },
          ],
        },
      },
      { $unset: "_id" },
    ]);
  },
  async readFeePayments7(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        status_1053: [1, (args) => ({ $eq: ["$fp.status", { $literal: args[0] }] })],
        search_1058: [
          6,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          {
                            $or: [
                              {
                                $regexMatch: {
                                  input: {
                                    $convert: { input: "$s.name", to: "string", onNull: "", onError: "" },
                                  },
                                  regex: { $literal: pattern(args[0]) },
                                  options: "i",
                                },
                              },
                              {
                                $regexMatch: {
                                  input: {
                                    $convert: { input: "$s.email", to: "string", onNull: "", onError: "" },
                                  },
                                  regex: { $literal: pattern(args[1]) },
                                  options: "i",
                                },
                              },
                            ],
                          },
                          {
                            $regexMatch: {
                              input: {
                                $convert: { input: "$fp.receipt_no", to: "string", onNull: "", onError: "" },
                              },
                              regex: { $literal: pattern(args[2]) },
                              options: "i",
                            },
                          },
                        ],
                      },
                      {
                        $regexMatch: {
                          input: {
                            $convert: {
                              input: "$fp.razorpay_payment_id",
                              to: "string",
                              onNull: "",
                              onError: "",
                            },
                          },
                          regex: { $literal: pattern(args[3]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$fi.invoice_no", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[4]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$fi.invoice_number", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[5]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("fee_payments", [
      { $replaceWith: { fp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.invoice_id"] } } }],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: { $and: [{ $eq: [1, 1] }, filters] } } },
      { $set: { order0: "$fp.payment_date", order1: "$fp.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 100 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fp.id", null] },
          invoice_id: { $ifNull: ["$fp.invoice_id", null] },
          student_id: { $ifNull: ["$fp.student_id", null] },
          amount: { $ifNull: ["$fp.amount", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          payment_date: { $ifNull: ["$fp.payment_date", null] },
          razorpay_order_id: { $ifNull: ["$fp.razorpay_order_id", null] },
          razorpay_payment_id: { $ifNull: ["$fp.razorpay_payment_id", null] },
          receipt_no: { $ifNull: ["$fp.receipt_no", null] },
          status: { $ifNull: ["$fp.status", null] },
          failure_reason: { $ifNull: ["$fp.failure_reason", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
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
          academic_year: { $ifNull: ["$fi.academic_year", null] },
        },
      },
    ]);
  },
  async readFees2(store, p, ctx, now) {
    return store.read("fees", [
      { $replaceWith: { f: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.f.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$f.payment_date", order1: "$f.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$f.id", null] },
          student_id: { $ifNull: ["$f.student_id", null] },
          room_id: { $ifNull: ["$f.room_id", null] },
          amount: { $ifNull: ["$f.amount", null] },
          status: { $ifNull: ["$f.status", null] },
          payment_method: { $ifNull: ["$f.payment_method", null] },
          payment_date: { $ifNull: ["$f.payment_date", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          student_mobile: { $ifNull: ["$s.mobile", null] },
        },
      },
    ]);
  },
  async readFeeInvoices12(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        status_balance_amount: [
          0,
          (args) => ({
            $and: [
              { $in: ["$fi.status", ["Unpaid", "Partially Paid", "Overdue"]] },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$fi.balance_amount", null] }, null] },
                  { $ne: [{ $ifNull: [0, null] }, null] },
                  { $gt: ["$fi.balance_amount", 0] },
                ],
              },
            ],
          }),
        ],
        academic_year_1107: [1, (args) => ({ $eq: ["$fi.academic_year", { $literal: args[0] }] })],
        semester_number_1113: [1, (args) => ({ $eq: ["$fi.semester_number", { $literal: number(args[0]) }] })],
        search_1118: [
          5,
          (args) => ({
            $or: [
              {
                $or: [
                  {
                    $or: [
                      {
                        $or: [
                          {
                            $regexMatch: {
                              input: { $convert: { input: "$s.name", to: "string", onNull: "", onError: "" } },
                              regex: { $literal: pattern(args[0]) },
                              options: "i",
                            },
                          },
                          {
                            $regexMatch: {
                              input: { $convert: { input: "$s.email", to: "string", onNull: "", onError: "" } },
                              regex: { $literal: pattern(args[1]) },
                              options: "i",
                            },
                          },
                        ],
                      },
                      {
                        $regexMatch: {
                          input: { $convert: { input: "$s.mobile", to: "string", onNull: "", onError: "" } },
                          regex: { $literal: pattern(args[2]) },
                          options: "i",
                        },
                      },
                    ],
                  },
                  {
                    $regexMatch: {
                      input: { $convert: { input: "$fi.invoice_no", to: "string", onNull: "", onError: "" } },
                      regex: { $literal: pattern(args[3]) },
                      options: "i",
                    },
                  },
                ],
              },
              {
                $regexMatch: {
                  input: { $convert: { input: "$fi.invoice_number", to: "string", onNull: "", onError: "" } },
                  regex: { $literal: pattern(args[4]) },
                  options: "i",
                },
              },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("fee_invoices", [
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
      { $match: { $expr: filters } },
      { $set: { order0: "$fi.balance_amount", order1: "$fi.due_date" } },
      { $sort: { order0: -1, order1: 1 } },
      {
        $replaceWith: {
          invoice_id: { $ifNull: ["$fi.id", null] },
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
          total_amount: { $ifNull: ["$fi.total_amount", null] },
          paid_amount: { $ifNull: ["$fi.paid_amount", null] },
          pending_amount: { $ifNull: ["$fi.balance_amount", null] },
          due_date: { $ifNull: ["$fi.due_date", null] },
          status: { $ifNull: ["$fi.status", null] },
          student_id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          college: { $ifNull: ["$s.college", null] },
          course: { $ifNull: ["$s.course", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
        },
      },
    ]);
  },
  async readStudents6(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { s: "$$ROOT" } },
      {
        $lookup: {
          from: "fees",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { f: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$f.student_id", "$$parent.s.id"] },
                    {
                      $in: [
                        {
                          $toLower: { $convert: { input: "$f.status", to: "string", onNull: "", onError: "" } },
                        },
                        ["paid", "success", "completed"],
                      ],
                    },
                  ],
                },
              },
            },
            {
              $facet: {
                rows: [
                  {
                    $group: {
                      _id: null,
                      total0: { $sum: "$f.amount" },
                      total1: { $sum: "$f.amount" },
                      f: { $first: "$f" },
                    },
                  },
                ],
              },
            },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] } } },
          ],
          as: "sub0",
        },
      },
      {
        $match: {
          $expr: {
            $and: [
              {
                $and: [
                  { $ne: [{ $ifNull: ["$s.hostel_fee", null] }, null] },
                  { $ne: [{ $ifNull: [0, null] }, null] },
                  { $gt: ["$s.hostel_fee", 0] },
                ],
              },
              {
                $and: [
                  {
                    $ne: [
                      { $ifNull: [{ $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, null] }, 0] }, null] },
                      null,
                    ],
                  },
                  { $ne: [{ $ifNull: ["$s.hostel_fee", null] }, null] },
                  { $lt: [{ $ifNull: [{ $ifNull: [{ $first: "$sub0.scalar" }, null] }, 0] }, "$s.hostel_fee"] },
                ],
              },
            ],
          },
        },
      },
      {
        $lookup: {
          from: "fees",
          let: { parent: "$$ROOT" },
          pipeline: [
            { $replaceWith: { f: "$$ROOT" } },
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$f.student_id", "$$parent.s.id"] },
                    {
                      $in: [
                        {
                          $toLower: { $convert: { input: "$f.status", to: "string", onNull: "", onError: "" } },
                        },
                        ["paid", "success", "completed"],
                      ],
                    },
                  ],
                },
              },
            },
            {
              $facet: {
                rows: [
                  {
                    $group: {
                      _id: null,
                      total0: { $sum: "$f.amount" },
                      total1: { $sum: "$f.amount" },
                      f: { $first: "$f" },
                    },
                  },
                ],
              },
            },
            { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
            { $replaceWith: { scalar: { $ifNull: [{ $ifNull: ["$total1", 0] }, null] } } },
          ],
          as: "sub1",
        },
      },
      {
        $set: {
          order0: {
            $subtract: [
              { $toDouble: "$s.hostel_fee" },
              { $ifNull: [{ $ifNull: [{ $first: "$sub1.scalar" }, null] }, 0] },
            ],
          },
        },
      },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          student_id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          hostel_fee: { $ifNull: ["$s.hostel_fee", null] },
          paid_amount: { $ifNull: [{ $ifNull: [{ $ifNull: [{ $first: "$sub1.scalar" }, null] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeeInvoices13(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$status", "Cancelled"] },
            ],
          },
        },
      },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: "$fee_invoices.total_amount" },
                total1: { $sum: "$fee_invoices.paid_amount" },
                total2: { $sum: "$fee_invoices.balance_amount" },
                total3: {
                  $sum: {
                    $switch: {
                      branches: [
                        {
                          case: {
                            $and: [
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$fee_invoices.due_date", null] }, null] },
                                  { $ne: [{ $ifNull: [now.slice(0, 10), null] }, null] },
                                  { $lt: ["$fee_invoices.due_date", now.slice(0, 10)] },
                                ],
                              },
                              {
                                $and: [
                                  { $ne: [{ $ifNull: ["$fee_invoices.balance_amount", null] }, null] },
                                  { $ne: [{ $ifNull: [0, null] }, null] },
                                  { $gt: ["$fee_invoices.balance_amount", 0] },
                                ],
                              },
                            ],
                          },
                          then: "$fee_invoices.balance_amount",
                        },
                      ],
                      default: 0,
                    },
                  },
                },
                total4: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fee_invoices.id", null] }, null] }, 1, 0] } },
                total5: {
                  $sum: {
                    $cond: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $switch: {
                                  branches: [{ case: { $eq: ["$fee_invoices.status", "Paid"] }, then: 1 }],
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
                total6: {
                  $sum: {
                    $cond: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $switch: {
                                  branches: [
                                    { case: { $eq: ["$fee_invoices.status", "Partially Paid"] }, then: 1 },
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
                total7: {
                  $sum: {
                    $cond: [
                      {
                        $ne: [
                          {
                            $ifNull: [
                              {
                                $switch: {
                                  branches: [{ case: { $eq: ["$fee_invoices.status", "Unpaid"] }, then: 1 }],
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
                total8: {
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
                                        $or: [
                                          { $eq: ["$fee_invoices.status", "Overdue"] },
                                          {
                                            $and: [
                                              {
                                                $and: [
                                                  {
                                                    $ne: [{ $ifNull: ["$fee_invoices.due_date", null] }, null],
                                                  },
                                                  { $ne: [{ $ifNull: [now.slice(0, 10), null] }, null] },
                                                  { $lt: ["$fee_invoices.due_date", now.slice(0, 10)] },
                                                ],
                                              },
                                              {
                                                $and: [
                                                  { $ne: [{ $ifNull: ["$fee_invoices.status", null] }, null] },
                                                  { $ne: [{ $ifNull: ["Paid", null] }, null] },
                                                  { $ne: ["$fee_invoices.status", "Paid"] },
                                                ],
                                              },
                                            ],
                                          },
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
                fee_invoices: { $first: "$fee_invoices" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      {
        $replaceWith: {
          total_assigned: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total0", 0] }, 0] }, null] },
          total_collected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          total_outstanding: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          total_overdue: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
          total_invoices: { $ifNull: [{ $ifNull: ["$total4", 0] }, null] },
          paid_invoices: { $ifNull: [{ $ifNull: ["$total5", 0] }, null] },
          partially_paid_invoices: { $ifNull: [{ $ifNull: ["$total6", 0] }, null] },
          unpaid_invoices: { $ifNull: [{ $ifNull: ["$total7", 0] }, null] },
          overdue_invoices: { $ifNull: [{ $ifNull: ["$total8", 0] }, null] },
        },
      },
    ]);
  },
  async readFeeInvoices14(store, p, ctx, now) {
    return store.read("fee_invoices", [
      {
        $match: {
          $expr: {
            $and: [
              { $ne: [{ $ifNull: ["$status", null] }, null] },
              { $ne: [{ $ifNull: ["Cancelled", null] }, null] },
              { $ne: ["$status", "Cancelled"] },
            ],
          },
        },
      },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      {
        $group: {
          _id: ["$fee_invoices.academic_year", "$fee_invoices.semester_number"],
          total0: { $sum: { $cond: [{ $ne: [{ $ifNull: ["$fee_invoices.id", null] }, null] }, 1, 0] } },
          total1: { $sum: "$fee_invoices.total_amount" },
          total2: { $sum: "$fee_invoices.paid_amount" },
          total3: { $sum: "$fee_invoices.balance_amount" },
          fee_invoices: { $first: "$fee_invoices" },
        },
      },
      { $set: { order0: "$fee_invoices.academic_year", order1: "$fee_invoices.semester_number" } },
      { $sort: { order0: -1, order1: 1 } },
      {
        $replaceWith: {
          academic_year: { $ifNull: ["$fee_invoices.academic_year", null] },
          semester_number: { $ifNull: ["$fee_invoices.semester_number", null] },
          semester: {
            $ifNull: [
              {
                $concat: [
                  { $convert: { input: "Semester ", to: "string", onNull: "", onError: "" } },
                  {
                    $convert: { input: "$fee_invoices.semester_number", to: "string", onNull: "", onError: "" },
                  },
                ],
              },
              null,
            ],
          },
          total_invoices: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] },
          assigned: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total1", 0] }, 0] }, null] },
          collected: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total2", 0] }, 0] }, null] },
          outstanding: { $ifNull: [{ $ifNull: [{ $ifNull: ["$total3", 0] }, 0] }, null] },
        },
      },
    ]);
  },
  async readFeePayments8(store, p, ctx, now) {
    const filters = criteria(
      ctx.flags,
      p,
      {
        payment_date: [
          2,
          (args) => ({
            $and: [
              { $gte: ["$fp.payment_date", { $literal: args[0] }] },
              { $lte: ["$fp.payment_date", { $literal: args[1] }] },
            ],
          }),
        ],
      },
      false,
    );
    return store.read("fee_payments", [
      { $replaceWith: { fp: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.student_id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },
      {
        $lookup: {
          from: "fee_invoices",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.fp.invoice_id"] } } }],
          as: "fi",
        },
      },
      { $unwind: { path: "$fi", preserveNullAndEmptyArrays: true } },
      { $match: { $expr: { $and: [{ $eq: ["$fp.status", "Success"] }, filters] } } },
      { $set: { order0: "$fp.payment_date" } },
      { $sort: { order0: -1 } },
      { $limit: 500 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fp.id", null] },
          receipt_no: { $ifNull: ["$fp.receipt_no", null] },
          payment_date: { $ifNull: ["$fp.payment_date", null] },
          amount: { $ifNull: ["$fp.amount", null] },
          payment_method: { $ifNull: ["$fp.payment_method", null] },
          razorpay_payment_id: { $ifNull: ["$fp.razorpay_payment_id", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_id: { $ifNull: ["$s.id", null] },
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
          academic_year: { $ifNull: ["$fi.academic_year", null] },
        },
      },
    ]);
  },
  async readFeeReceipts1(store, p, ctx, now) {
    return store.read("fee_receipts", [
      { $match: { $expr: { $eq: ["$receipt_no", { $literal: p[0] }] } } },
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
  async readFeeInvoiceItems3(store, p, ctx, now) {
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
