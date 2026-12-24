const { number } = require("../config/model");
module.exports = {
  async readStaff10(store, p, ctx, now) {
    return store.read("staff", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { staff: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$staff.id", null] },
          person_code: { $ifNull: ["$staff.staff_id", null] },
          name: { $ifNull: ["$staff.name", null] },
          email: { $ifNull: ["$staff.email", null] },
          phone: { $ifNull: ["$staff.mobile", null] },
          status: { $ifNull: ["$staff.status", null] },
        },
      },
    ]);
  },
  async readRectors13(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          person_code: { $ifNull: ["$rectors.rector_id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          phone: { $ifNull: ["$rectors.phone", null] },
          status: { $ifNull: ["$rectors.status", null] },
        },
      },
    ]);
  },
  async readSalaryAccounts1(store, p, ctx, now) {
    return store.read("salary_accounts", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$person_id", { $literal: number(p[0]) }] },
              { $eq: ["$person_type", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { salary_accounts: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_accounts.id", null] },
          person_id: { $ifNull: ["$salary_accounts.person_id", null] },
          person_type: { $ifNull: ["$salary_accounts.person_type", null] },
          account_holder_name: { $ifNull: ["$salary_accounts.account_holder_name", null] },
          bank_account_number: { $ifNull: ["$salary_accounts.bank_account_number", null] },
          ifsc_code: { $ifNull: ["$salary_accounts.ifsc_code", null] },
          vpa: { $ifNull: ["$salary_accounts.vpa", null] },
          razorpay_contact_id: { $ifNull: ["$salary_accounts.razorpay_contact_id", null] },
          razorpay_fund_account_id: { $ifNull: ["$salary_accounts.razorpay_fund_account_id", null] },
          status: { $ifNull: ["$salary_accounts.status", null] },
          created_at: { $ifNull: ["$salary_accounts.created_at", null] },
          updated_at: { $ifNull: ["$salary_accounts.updated_at", null] },
        },
      },
    ]);
  },
  async readSalaryAccounts2(store, p, ctx, now) {
    return store.read("salary_accounts", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$person_id", { $literal: number(p[0]) }] },
              { $eq: ["$person_type", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { salary_accounts: "$$ROOT" } },

      { $limit: 1 },
      { $replaceWith: { $mergeObjects: ["$salary_accounts", {}] } },
      { $unset: "_id" },
    ]);
  },
  async createSalaryAccounts1(store, p, ctx, now) {
    return store.add(
      "salary_accounts",
      [
        {
          person_id: number(p[0]),
          person_type: p[1],
          account_holder_name: p[2],
          bank_account_number: p[3],
          ifsc_code: p[4],
          vpa: p[5],
          razorpay_contact_id: p[6],
          razorpay_fund_account_id: p[7],
          status: "active",
        },
      ],
      "merge",
      [
        "account_holder_name",
        "bank_account_number",
        "ifsc_code",
        "vpa",
        "razorpay_contact_id",
        "razorpay_fund_account_id",
        "status",
      ],
    );
  },
  async readSalaryAccounts3(store, p, ctx, now) {
    return store.read("salary_accounts", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$person_id", { $literal: number(p[0]) }] },
              { $eq: ["$person_type", { $literal: p[1] }] },
            ],
          },
        },
      },
      { $replaceWith: { salary_accounts: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$salary_accounts.id", null] },
          person_id: { $ifNull: ["$salary_accounts.person_id", null] },
          person_type: { $ifNull: ["$salary_accounts.person_type", null] },
          account_holder_name: { $ifNull: ["$salary_accounts.account_holder_name", null] },
          bank_account_number: { $ifNull: ["$salary_accounts.bank_account_number", null] },
          ifsc_code: { $ifNull: ["$salary_accounts.ifsc_code", null] },
          vpa: { $ifNull: ["$salary_accounts.vpa", null] },
          razorpay_contact_id: { $ifNull: ["$salary_accounts.razorpay_contact_id", null] },
          razorpay_fund_account_id: { $ifNull: ["$salary_accounts.razorpay_fund_account_id", null] },
          status: { $ifNull: ["$salary_accounts.status", null] },
          created_at: { $ifNull: ["$salary_accounts.created_at", null] },
          updated_at: { $ifNull: ["$salary_accounts.updated_at", null] },
        },
      },
    ]);
  },
  async updateSalaryAccounts1(store, p, ctx, now) {
    return store.change(
      "salary_accounts",
      {
        $and: [
          { $eq: ["$person_id", { $literal: number(p[0]) }] },
          { $eq: ["$person_type", { $literal: p[1] }] },
        ],
      },
      { status: "inactive" },
    );
  },
};
