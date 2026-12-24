const { number } = require("../config/model");
module.exports = {
  async readFeeStructures6(store, p, ctx, now) {
    return store.read("fee_structures", [
      { $match: { $expr: { $eq: ["$id", 1] } } },
      { $replaceWith: { fee_structures: "$$ROOT" } },

      { $replaceWith: { id: { $ifNull: ["$fee_structures.id", null] } } },
    ]);
  },
  async createFeeStructures2(store, p, ctx, now) {
    return store.add(
      "fee_structures",
      [
        {
          id: 1,
          title: "Standard Hostel Semester Fee",
          structure_name: "Standard Hostel Semester Fee",
          academic_year: "2026-2027",
          semester: "Semester 1",
          semester_number: 1,
          total_amount: 45000.0,
          is_active: 1,
          status: "active",
          description: "Initial standard semester hostel fee structure",
        },
      ],
      "insert",
      [],
    );
  },
  async createFeeStructureCharges3(store, p, ctx, now) {
    return store.add(
      "fee_structure_charges",
      [
        { fee_structure_id: 1, charge_name: "Accommodation Charges", amount: 25000.0, is_active: 1 },
        { fee_structure_id: 1, charge_name: "Mess Charges", amount: 15000.0, is_active: 1 },
        { fee_structure_id: 1, charge_name: "Maintenance Charges", amount: 2000.0, is_active: 1 },
        { fee_structure_id: 1, charge_name: "Light Bill", amount: 3000.0, is_active: 1 },
      ],
      "insert",
      [],
    );
  },
  async createFeeAuditLogs2(store, p, ctx, now) {
    return store.add(
      "fee_audit_logs",
      [{ action: p[0], entity_type: p[1], entity_id: p[2], performed_by: p[3], details: p[4] }],
      "insert",
      [],
    );
  },
  async createFeeEmailLogs1(store, p, ctx, now) {
    return store.add(
      "fee_email_logs",
      [
        {
          receipt_no: p[0],
          student_id: number(p[1]),
          recipient_email: p[2],
          status: p[3],
          error_message: p[4],
        },
      ],
      "insert",
      [],
    );
  },
  async createFeeEmailLogs2(store, p, ctx, now) {
    return store.add(
      "fee_email_logs",
      [
        {
          receipt_no: p[0],
          student_id: number(p[1]),
          recipient_email: p[2],
          status: "Failed",
          error_message: p[3],
        },
      ],
      "insert",
      [],
    );
  },
};
