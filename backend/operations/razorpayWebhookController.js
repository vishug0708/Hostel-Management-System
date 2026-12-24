const { number } = require("../config/model");
module.exports = {
  async createSalaryPayoutWebhookLogs1(store, p, ctx, now) {
    return store.add(
      "salary_payout_webhook_logs",
      [{ razorpay_payout_id: p[0], event_name: p[1], payload: p[2] }],
      "ignore",
      [],
    );
  },
  async readSalary7(store, p, ctx, now) {
    return store.read("salary", [
      { $match: { $expr: { $eq: ["$razorpay_payout_id", { $literal: p[0] }] } } },
      { $replaceWith: { salary: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary.id", null] },
          person_id: { $ifNull: ["$salary.person_id", null] },
          person_type: { $ifNull: ["$salary.person_type", null] },
          payment_status: { $ifNull: ["$salary.payment_status", null] },
        },
      },
    ]);
  },
  async updateSalary3(store, p, ctx, now) {
    return store.change(
      "salary",
      {
        $and: [
          { $eq: ["$id", { $literal: number(p[2]) }] },
          {
            $and: [
              { $ne: [{ $ifNull: ["$payment_status", null] }, null] },
              { $ne: [{ $ifNull: ["paid", null] }, null] },
              { $ne: ["$payment_status", "paid"] },
            ],
          },
        ],
      },
      {
        payment_status: "paid",
        payment_date: { $literal: p[0] },
        payment_method: "RazorpayX Test",
        transaction_reference: { $literal: p[1] },
        razorpay_status: "processed",
      },
    );
  },
  async updateSalary4(store, p, ctx, now) {
    return store.change(
      "salary",
      { $eq: ["$id", { $literal: number(p[0]) }] },
      { payment_status: "pending", payment_date: null, razorpay_status: "reversed" },
    );
  },
  async updateSalary5(store, p, ctx, now) {
    return store.change(
      "salary",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { payment_status: "pending", payment_date: null, razorpay_status: { $literal: p[0] } },
    );
  },
  async updateSalary6(store, p, ctx, now) {
    return store.change(
      "salary",
      { $eq: ["$id", { $literal: number(p[1]) }] },
      { razorpay_status: { $literal: p[0] } },
    );
  },
};
