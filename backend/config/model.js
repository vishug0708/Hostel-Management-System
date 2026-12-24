const schema = require("./schema.json");
const keys = {
  hostel_cancellation_inspections: ["cancellation_id"],
  salary_payout_webhook_logs: ["razorpay_payout_id,event_name"],
  gate_pass: ["verification_code"],
  payments: ["transaction_id"],
  admins: ["email"],
  students: ["email"],
  rooms: ["room_no"],
  rectors: ["email", "rector_id"],
  staff: ["staff_id", "email"],
  security: ["email"],
  complaints: ["complaint_code"],
  announcement_sequences: ["seq_key"],
  hostel_cancellation_sequences: ["seq_key"],
  announcements: ["announcement_code"],
  announcement_recipients: ["announcement_id,recipient_role,recipient_id"],
  announcement_email_jobs: ["idempotency_key", "announcement_id,recipient_role,recipient_user_id"],
  employee_holidays: ["holiday_date"],
  employee_leave_balances: ["person_type,person_id,leave_year"],
  employee_schedules: ["person_type,person_id"],
  salary: ["person_type,person_id,salary_month,salary_year", "transaction_reference", "receipt_number"],
  salary_accounts: ["person_type,person_id"],
  salary_notifications: [
    "person_type,person_id,notification_type,period_key",
    "salary_id,person_type,person_id,notification_type",
  ],
  staff_attendance: ["person_type,staff_id,attendance_date"],
  cricket_staff_grounds: ["staff_id,ground_id"],
  fee_invoices: ["invoice_no"],
  fee_receipts: ["receipt_no"],
  visitor_requests: ["request_code"],
  visitor_members: ["visitor_request_id,visitor_number", "pass_code", "qr_token_hash"],
  visitor_member_photos: ["visitor_member_id"],
  hostel_cancellation_webhook_events: ["gateway_event_id"],
  hostel_cancellation_financials: ["cancellation_id"],
  hostel_cancellation_checkout: ["cancellation_id", "pass_code", "qr_token_hash"],
  hostel_cancellation_requests: ["cancellation_code"],
  hostel_cancellation_refunds: ["razorpay_refund_id"],
};
const stamp = (d = new Date()) => d.toISOString().slice(0, 19).replace("T", " ");
const number = (x) => (x == null || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : x);
const array = (x, numeric) => [x].flat().map((v) => (numeric ? number(v) : v));
const pattern = (x) =>
  String(x ?? "")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replaceAll("%", ".*")
    .replaceAll("_", ".");
function criteria(flags, p, choices, blocks = false) {
  const tests = [];
  for (const token of [flags].flat().join("").split(";")) {
    if (!Object.hasOwn(choices, token)) continue;
    const [count, build] = choices[token];
    tests.push(build(p.splice(0, count)));
  }
  return tests.length ? { [blocks ? "$or" : "$and"]: tests } : true;
}
function document(t, id, data) {
  const doc = { _id: id, id };
  for (const [k, v] of Object.entries(schema[t])) {
    if (k === "id") continue;
    doc[k] = v?.default === "utcNow" ? stamp() : v;
  }
  return { ...doc, ...data, _id: id, id };
}
const model = {
  fields: (tables) =>
    tables.flatMap((TABLE_NAME) =>
      Object.keys(schema[TABLE_NAME]).map((COLUMN_NAME) => ({
        TABLE_NAME,
        COLUMN_NAME,
        Field: COLUMN_NAME,
        IS_NULLABLE: "YES",
      })),
    ),
};
module.exports = { stamp, schema, keys, number, array, pattern, criteria, document, model };
