const { number, array } = require("../config/model");
module.exports = {
  async readStudents19(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          student_id: { $ifNull: ["$students.student_id", null] },
          name: { $ifNull: ["$students.name", null] },
          email: { $ifNull: ["$students.email", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
          date_of_birth: { $ifNull: ["$students.date_of_birth", null] },
          gender: { $ifNull: ["$students.gender", null] },
          address: { $ifNull: ["$students.address", null] },
          admission_year: { $ifNull: ["$students.admission_year", null] },
          current_semester: { $ifNull: ["$students.current_semester", null] },
          hostel_fee: { $ifNull: ["$students.hostel_fee", null] },
          photo: { $ifNull: ["$students.photo", null] },
          parent_name: { $ifNull: ["$students.parent_name", null] },
          parent_mobile: { $ifNull: ["$students.parent_mobile", null] },
          parent_email: { $ifNull: ["$students.parent_email", null] },
          guardian_relationship: { $ifNull: ["$students.guardian_relationship", null] },
          college: { $ifNull: ["$students.college", null] },
          course: { $ifNull: ["$students.course", null] },
          hostel: { $ifNull: ["$students.hostel", null] },
          status: { $ifNull: ["$students.status", "Active"] },
          admission_status: { $ifNull: ["$students.admission_status", "Active"] },
          created_at: { $ifNull: ["$students.created_at", null] },
          updated_at: { $ifNull: ["$students.updated_at", null] },
        },
      },
    ]);
  },
  async readRoomAllocation12(store, p, ctx, now) {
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
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          room_hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readFeeInvoices15(store, p, ctx, now) {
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
      { $limit: 1 },
      {
        $replaceWith: {
          academic_year: { $ifNull: ["$fee_invoices.academic_year", null] },
          semester: { $ifNull: ["$fee_invoices.semester", null] },
          semester_number: { $ifNull: ["$fee_invoices.semester_number", null] },
        },
      },
    ]);
  },
  async readStudents20(store, p, ctx, now) {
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
          photo: { $ifNull: ["$students.photo", null] },
          date_of_birth: { $ifNull: ["$students.date_of_birth", null] },
          gender: { $ifNull: ["$students.gender", null] },
          address: { $ifNull: ["$students.address", null] },
          parent_name: { $ifNull: ["$students.parent_name", null] },
          parent_mobile: { $ifNull: ["$students.parent_mobile", null] },
          guardian_relationship: { $ifNull: ["$students.guardian_relationship", null] },
        },
      },
    ]);
  },
  async readStudents21(store, p, ctx, now) {
    return store.read("students", [
      {
        $match: {
          $expr: {
            $and: [
              {
                $eq: [
                  {
                    $toLower: { $convert: { input: "$email", to: "string", onNull: "", onError: "" } },
                  },
                  { $literal: p[0] },
                ],
              },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$id", null] }, null] },
                  { $ne: [{ $ifNull: [{ $literal: number(p[1]) }, null] }, null] },
                  { $ne: ["$id", { $literal: number(p[1]) }] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
  async readStudents22(store, p, ctx, now) {
    return store.read("students", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$mobile", { $literal: p[0] }] },
              {
                $and: [
                  { $ne: [{ $ifNull: ["$id", null] }, null] },
                  { $ne: [{ $ifNull: [{ $literal: number(p[1]) }, null] }, null] },
                  { $ne: ["$id", { $literal: number(p[1]) }] },
                ],
              },
            ],
          },
        },
      },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { id: { $ifNull: ["$students.id", null] } } },
    ]);
  },
  async updateStudents7(store, p, ctx, now) {
    return store.change(
      "students",
      { $eq: ["$id", { $literal: number(p[4]) }] },
      {
        name: { $literal: p[0] },
        email: { $literal: p[1] },
        mobile: { $literal: p[2] },
        photo: { $literal: p[3] },
      },
    );
  },
  async readStudents23(store, p, ctx, now) {
    return store.read("students", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { students: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$students.id", null] },
          student_id: { $ifNull: ["$students.student_id", null] },
          name: { $ifNull: ["$students.name", null] },
          email: { $ifNull: ["$students.email", null] },
          mobile: { $ifNull: ["$students.mobile", null] },
          date_of_birth: { $ifNull: ["$students.date_of_birth", null] },
          gender: { $ifNull: ["$students.gender", null] },
          address: { $ifNull: ["$students.address", null] },
          admission_year: { $ifNull: ["$students.admission_year", null] },
          current_semester: { $ifNull: ["$students.current_semester", null] },
          hostel_fee: { $ifNull: ["$students.hostel_fee", null] },
          photo: { $ifNull: ["$students.photo", null] },
          parent_name: { $ifNull: ["$students.parent_name", null] },
          parent_mobile: { $ifNull: ["$students.parent_mobile", null] },
          parent_email: { $ifNull: ["$students.parent_email", null] },
          guardian_relationship: { $ifNull: ["$students.guardian_relationship", null] },
          college: { $ifNull: ["$students.college", null] },
          course: { $ifNull: ["$students.course", null] },
          hostel: { $ifNull: ["$students.hostel", null] },
          status: { $ifNull: ["$students.status", "Active"] },
          admission_status: { $ifNull: ["$students.admission_status", "Active"] },
          created_at: { $ifNull: ["$students.created_at", null] },
          updated_at: { $ifNull: ["$students.updated_at", null] },
        },
      },
    ]);
  },
  async readRoomAllocation13(store, p, ctx, now) {
    return store.read("room_allocation", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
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
      {
        $replaceWith: {
          id: { $ifNull: ["$ra.id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          created_at: { $ifNull: ["$ra.created_at", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
        },
      },
    ]);
  },
  async readLeaveRequests2(store, p, ctx, now) {
    return store.read("leave_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { leave_requests: "$$ROOT" } },

      { $set: { order0: "$leave_requests.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$leave_requests.id", null] },
          from_date: { $ifNull: ["$leave_requests.from_date", null] },
          to_date: { $ifNull: ["$leave_requests.to_date", null] },
          reason: { $ifNull: ["$leave_requests.reason", null] },
          status: { $ifNull: ["$leave_requests.status", null] },
          created_at: { $ifNull: ["$leave_requests.created_at", null] },
        },
      },
    ]);
  },
  async readGatePass20(store, p, ctx, now) {
    return store.read("gate_pass", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { gate_pass: "$$ROOT" } },

      { $set: { order0: "$gate_pass.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$gate_pass.id", null] },
          purpose: { $ifNull: ["$gate_pass.purpose", null] },
          destination: { $ifNull: ["$gate_pass.destination", null] },
          out_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$gate_pass.out_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          return_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: {
                    $convert: { input: "$gate_pass.return_date", to: "date", onError: null, onNull: null },
                  },
                  onNull: null,
                },
              },
              null,
            ],
          },
          rector: { $ifNull: ["$gate_pass.rector", null] },
          otp_verified: { $ifNull: ["$gate_pass.otp_verified", null] },
          otp_verified_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.otp_verified_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$gate_pass.otp_verified_at",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          security_exit: { $ifNull: ["$gate_pass.security_exit", null] },
          security_exit_time: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.exit_datetime", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$gate_pass.exit_datetime",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.security_exit_time", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: {
                                $dateToString: {
                                  format: "%Y-%m-%d %H:%M:%S",
                                  date: {
                                    $dateAdd: {
                                      startDate: {
                                        $convert: {
                                          input: "$gate_pass.security_exit_time",
                                          to: "date",
                                          onError: null,
                                          onNull: null,
                                        },
                                      },
                                      unit: "minute",
                                      amount: -330,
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
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          security_entry: { $ifNull: ["$gate_pass.security_entry", null] },
          security_entry_time: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.security_entry_time", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$gate_pass.security_entry_time",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.entry_datetime", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: {
                                $dateToString: {
                                  format: "%Y-%m-%d %H:%M:%S",
                                  date: {
                                    $dateAdd: {
                                      startDate: {
                                        $convert: {
                                          input: "$gate_pass.entry_datetime",
                                          to: "date",
                                          onError: null,
                                          onNull: null,
                                        },
                                      },
                                      unit: "minute",
                                      amount: -330,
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
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          created_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$gate_pass.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$gate_pass.created_at",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readFeeInvoices16(store, p, ctx, now) {
    return store.read("fee_invoices", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_invoices: "$$ROOT" } },

      { $set: { order0: "$fee_invoices.semester_number", order1: "$fee_invoices.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_invoices.id", null] },
          invoice_no: { $ifNull: ["$fee_invoices.invoice_no", null] },
          invoice_number: { $ifNull: ["$fee_invoices.invoice_number", null] },
          academic_year: { $ifNull: ["$fee_invoices.academic_year", null] },
          semester: { $ifNull: ["$fee_invoices.semester", null] },
          semester_number: { $ifNull: ["$fee_invoices.semester_number", null] },
          issue_date: { $ifNull: ["$fee_invoices.issue_date", null] },
          due_date: { $ifNull: ["$fee_invoices.due_date", null] },
          total_amount: { $ifNull: ["$fee_invoices.total_amount", null] },
          paid_amount: { $ifNull: ["$fee_invoices.paid_amount", null] },
          balance_amount: { $ifNull: ["$fee_invoices.balance_amount", null] },
          status: { $ifNull: ["$fee_invoices.status", null] },
          created_at: { $ifNull: ["$fee_invoices.created_at", null] },
        },
      },
    ]);
  },
  async readFeePayments9(store, p, ctx, now) {
    return store.read("fee_payments", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_payments: "$$ROOT" } },

      { $set: { order0: "$fee_payments.id" } },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_payments.id", null] },
          invoice_id: { $ifNull: ["$fee_payments.invoice_id", null] },
          amount: { $ifNull: ["$fee_payments.amount", null] },
          payment_method: { $ifNull: ["$fee_payments.payment_method", null] },
          payment_date: { $ifNull: ["$fee_payments.payment_date", null] },
          receipt_no: { $ifNull: ["$fee_payments.receipt_no", null] },
          status: { $ifNull: ["$fee_payments.status", null] },
          created_at: { $ifNull: ["$fee_payments.created_at", null] },
        },
      },
    ]);
  },
  async readFeeReceipts2(store, p, ctx, now) {
    return store.read("fee_receipts", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { fee_receipts: "$$ROOT" } },

      { $set: { order0: "$fee_receipts.id" } },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$fee_receipts.id", null] },
          receipt_no: { $ifNull: ["$fee_receipts.receipt_no", null] },
          receipt_number: { $ifNull: ["$fee_receipts.receipt_number", null] },
          amount: { $ifNull: ["$fee_receipts.amount", null] },
          payment_date: { $ifNull: ["$fee_receipts.payment_date", null] },
          issued_at: { $ifNull: ["$fee_receipts.issued_at", null] },
        },
      },
    ]);
  },
  async readComplaints35(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      { $set: { order0: "$complaints.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$complaints.id", null] },
          complaint_code: { $ifNull: ["$complaints.complaint_code", null] },
          category: { $ifNull: ["$complaints.category", null] },
          subject: { $ifNull: ["$complaints.subject", null] },
          assigned_staff_name: { $ifNull: ["$complaints.assigned_staff_name", null] },
          assigned_at: { $ifNull: ["$complaints.assigned_at", null] },
          status: { $ifNull: ["$complaints.status", null] },
          resolution_marked_at: { $ifNull: ["$complaints.resolution_marked_at", null] },
          otp_verified: { $ifNull: ["$complaints.otp_verified", null] },
          otp_verified_at: { $ifNull: ["$complaints.otp_verified_at", null] },
          closed_at: { $ifNull: ["$complaints.closed_at", null] },
          rating: { $ifNull: ["$complaints.rating", null] },
          rated_at: { $ifNull: ["$complaints.rated_at", null] },
          created_at: { $ifNull: ["$complaints.created_at", null] },
        },
      },
    ]);
  },
  async readCricketBookings13(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.cb.ground_id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_booking_qr",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$booking_id", "$$parent.cb.id"] } } }],
          as: "q",
        },
      },
      { $unwind: { path: "$q", preserveNullAndEmptyArrays: true } },

      { $set: { order0: "$cb.id" } },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          booking_date: {
            $ifNull: [
              {
                $dateToString: {
                  format: "%Y-%m-%d",
                  date: { $convert: { input: "$cb.booking_date", to: "date", onError: null, onNull: null } },
                  onNull: null,
                },
              },
              null,
            ],
          },
          start_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.start_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.start_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          end_time: {
            $ifNull: [
              {
                $cond: [
                  { $ne: [{ $ifNull: ["$cb.end_time", null] }, null] },
                  {
                    $substrBytes: [
                      { $convert: { input: "$cb.end_time", to: "string", onNull: "", onError: "" } },
                      0,
                      8,
                    ],
                  },
                  null,
                ],
              },
              null,
            ],
          },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          approved_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.approved_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.approved_at", to: "date", onError: null, onNull: null },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          rejected_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.rejected_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.rejected_at", to: "date", onError: null, onNull: null },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          created_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cb.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$cb.created_at", to: "date", onError: null, onNull: null },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          ground_name: { $ifNull: ["$cg.name", null] },
          paid_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$cp.paid_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$cp.paid_at", to: "date", onError: null, onNull: null } },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          qr_status: { $ifNull: ["$q.qr_status", null] },
          used_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$q.used_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: { $convert: { input: "$q.used_at", to: "date", onError: null, onNull: null } },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readNotifications1(store, p, ctx, now) {
    return store.read("notifications", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { notifications: "$$ROOT" } },

      { $set: { order0: "$notifications.notification_date", order1: "$notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$notifications.id", null] },
          title: { $ifNull: ["$notifications.title", null] },
          message: { $ifNull: ["$notifications.message", null] },
          type: { $ifNull: ["$notifications.type", null] },
          status: { $ifNull: ["$notifications.status", null] },
          notification_date: { $ifNull: ["$notifications.notification_date", null] },
        },
      },
    ]);
  },
  async readVisitorRequests6(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      { $set: { order0: "$visitor_requests.id" } },
      { $sort: { order0: -1 } },
      { $limit: 15 },
      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_requests.id", null] },
          request_code: { $ifNull: ["$visitor_requests.request_code", null] },
          total_visitors: { $ifNull: ["$visitor_requests.total_visitors", null] },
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
          rector_status: { $ifNull: ["$visitor_requests.rector_status", null] },
          visit_status: { $ifNull: ["$visitor_requests.visit_status", null] },
          approved_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$visitor_requests.approved_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$visitor_requests.approved_at",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          rejected_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$visitor_requests.rejected_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$visitor_requests.rejected_at",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          created_at: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$visitor_requests.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$visitor_requests.created_at",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readVisitorMembers8(store, p, ctx, now) {
    p = [p];
    return store.read("visitor_members", [
      { $match: { $expr: { $in: ["$visitor_request_id", { $literal: array(p[0], true) }] } } },
      { $replaceWith: { visitor_members: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$visitor_members.id", null] },
          visitor_request_id: { $ifNull: ["$visitor_members.visitor_request_id", null] },
          pass_code: { $ifNull: ["$visitor_members.pass_code", null] },
          full_name: { $ifNull: ["$visitor_members.full_name", null] },
          visit_status: { $ifNull: ["$visitor_members.visit_status", null] },
          actual_entry_time: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: {
                        $not: [{ $eq: [{ $ifNull: ["$visitor_members.actual_entry_time", null] }, null] }],
                      },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$visitor_members.actual_entry_time",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          actual_exit_time: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: {
                        $not: [{ $eq: [{ $ifNull: ["$visitor_members.actual_exit_time", null] }, null] }],
                      },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: {
                              input: "$visitor_members.actual_exit_time",
                              to: "date",
                              onError: null,
                              onNull: null,
                            },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
        },
      },
    ]);
  },
  async readHostelCancellationActivityLogs5(store, p, ctx, now) {
    return store.read("hostel_cancellation_activity_logs", [
      { $replaceWith: { l: "$$ROOT" } },
      {
        $lookup: {
          from: "hostel_cancellation_requests",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$id", "$$parent.l.cancellation_id"] } } }],
          as: "r",
        },
      },
      { $unwind: { path: "$r", preserveNullAndEmptyArrays: false } },
      { $match: { $expr: { $eq: ["$r.student_id", { $literal: number(p[0]) }] } } },
      { $set: { order0: "$l.id" } },
      { $sort: { order0: -1 } },
      { $limit: 20 },
      {
        $replaceWith: {
          id: { $ifNull: ["$l.id", null] },
          cancellation_id: { $ifNull: ["$l.cancellation_id", null] },
          event_key: { $ifNull: ["$l.event_key", null] },
          title: { $ifNull: ["$l.title", null] },
          description: { $ifNull: ["$l.description", null] },
          status_badge: { $ifNull: ["$l.status_badge", null] },
          timestamp: {
            $ifNull: [
              {
                $switch: {
                  branches: [
                    {
                      case: { $not: [{ $eq: [{ $ifNull: ["$l.created_at", null] }, null] }] },
                      then: {
                        $dateToString: {
                          format: "%Y-%m-%dT%H:%M:%SZ",
                          date: {
                            $convert: { input: "$l.created_at", to: "date", onError: null, onNull: null },
                          },
                          onNull: null,
                        },
                      },
                    },
                  ],
                  default: null,
                },
              },
              null,
            ],
          },
          cancellation_code: { $ifNull: ["$r.cancellation_code", null] },
        },
      },
    ]);
  },
  async readRoomAllocation14(store, p, ctx, now) {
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
          allocation_id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          room_id: { $ifNull: ["$ra.room_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          room_no: { $ifNull: ["$r.room_no", null] },
          block: { $ifNull: ["$r.block", null] },
          total_beds: { $ifNull: ["$r.total_beds", null] },
          hostel: { $ifNull: ["$r.hostel", null] },
          room_status: { $ifNull: ["$r.status", null] },
        },
      },
    ]);
  },
  async readRoomAllocation15(store, p, ctx, now) {
    return store.read("room_allocation", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$room_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Allocated"] }],
          },
        },
      },
      { $replaceWith: { ra: "$$ROOT" } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.ra.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: false } },

      { $set: { order0: "$ra.bed_no", order1: "$ra.id" } },
      { $sort: { order0: 1, order1: -1 } },
      {
        $replaceWith: {
          allocation_id: { $ifNull: ["$ra.id", null] },
          student_id: { $ifNull: ["$ra.student_id", null] },
          bed_no: { $ifNull: ["$ra.bed_no", null] },
          allocation_date: { $ifNull: ["$ra.allocation_date", null] },
          status: { $ifNull: ["$ra.status", null] },
          id: { $ifNull: ["$s.id", null] },
          name: { $ifNull: ["$s.name", null] },
          email: { $ifNull: ["$s.email", null] },
          mobile: { $ifNull: ["$s.mobile", null] },
          photo: { $ifNull: ["$s.photo", null] },
        },
      },
    ]);
  },
  async readLeaveRequests3(store, p, ctx, now) {
    return store.read("leave_requests", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { leave_requests: "$$ROOT" } },

      { $set: { order0: "$leave_requests.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$leave_requests.id", null] },
          student_id: { $ifNull: ["$leave_requests.student_id", null] },
          from_date: { $ifNull: ["$leave_requests.from_date", null] },
          to_date: { $ifNull: ["$leave_requests.to_date", null] },
          reason: { $ifNull: ["$leave_requests.reason", null] },
          status: { $ifNull: ["$leave_requests.status", null] },
          created_at: { $ifNull: ["$leave_requests.created_at", null] },
        },
      },
    ]);
  },
  async createLeaveRequests1(store, p, ctx, now) {
    return store.add(
      "leave_requests",
      [{ student_id: number(p[0]), reason: p[1], from_date: p[2], to_date: p[3], status: "Pending" }],
      "insert",
      [],
    );
  },
  async readLeaveRequests4(store, p, ctx, now) {
    return store.read("leave_requests", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { leave_requests: "$$ROOT" } },

      {
        $replaceWith: {
          id: { $ifNull: ["$leave_requests.id", null] },
          student_id: { $ifNull: ["$leave_requests.student_id", null] },
          from_date: { $ifNull: ["$leave_requests.from_date", null] },
          to_date: { $ifNull: ["$leave_requests.to_date", null] },
          reason: { $ifNull: ["$leave_requests.reason", null] },
          status: { $ifNull: ["$leave_requests.status", null] },
          created_at: { $ifNull: ["$leave_requests.created_at", null] },
        },
      },
    ]);
  },
  async readNotifications2(store, p, ctx, now) {
    return store.read("notifications", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { notifications: "$$ROOT" } },

      { $set: { order0: "$notifications.notification_date", order1: "$notifications.id" } },
      { $sort: { order0: -1, order1: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$notifications.id", null] },
          student_id: { $ifNull: ["$notifications.student_id", null] },
          title: { $ifNull: ["$notifications.title", null] },
          message: { $ifNull: ["$notifications.message", null] },
          type: { $ifNull: ["$notifications.type", null] },
          status: { $ifNull: ["$notifications.status", null] },
          notification_date: { $ifNull: ["$notifications.notification_date", null] },
        },
      },
    ]);
  },
  async readNotifications3(store, p, ctx, now) {
    return store.read("notifications", [
      {
        $match: {
          $expr: {
            $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Unread"] }],
          },
        },
      },
      { $replaceWith: { notifications: "$$ROOT" } },

      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, notifications: { $first: "$notifications" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { unreadCount: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async updateNotifications1(store, p, ctx, now) {
    return store.change(
      "notifications",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[0]) }] },
          { $eq: ["$student_id", { $literal: number(p[1]) }] },
        ],
      },
      { status: "Read" },
    );
  },
  async updateNotifications2(store, p, ctx, now) {
    return store.change(
      "notifications",
      { $and: [{ $eq: ["$student_id", { $literal: number(p[0]) }] }, { $eq: ["$status", "Unread"] }] },
      { status: "Read" },
    );
  },
  async readAttendance1(store, p, ctx, now) {
    return store.read("attendance", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { attendance: "$$ROOT" } },

      { $set: { order0: "$attendance.attendance_date" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$attendance.id", null] },
          student_id: { $ifNull: ["$attendance.student_id", null] },
          attendance_date: { $ifNull: ["$attendance.attendance_date", null] },
          status: { $ifNull: ["$attendance.status", null] },
          created_at: { $ifNull: ["$attendance.created_at", null] },
        },
      },
    ]);
  },
  async readComplaints36(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $eq: ["$student_id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      { $set: { order0: "$complaints.id" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$complaints.id", null] },
          student_id: { $ifNull: ["$complaints.student_id", null] },
          subject: { $ifNull: ["$complaints.subject", null] },
          description: { $ifNull: ["$complaints.description", null] },
          status: { $ifNull: ["$complaints.status", null] },
          created_at: { $ifNull: ["$complaints.created_at", null] },
        },
      },
    ]);
  },
};
