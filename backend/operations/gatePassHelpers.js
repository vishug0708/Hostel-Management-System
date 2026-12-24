const { model, number } = require("../config/model");
module.exports = {
  async modelInfo5(store, p, ctx, now) {
    return model.fields(["gate_pass"]);
  },
  async modelInfo6(store, p, ctx, now) {
    return [{ cnt: 1 }];
  },
  async createGatePassSecurityLogs1(store, p, ctx, now) {
    return store.add(
      "gate_pass_security_logs",
      [
        {
          gate_pass_id: p[0],
          student_id: number(p[1]),
          security_id: number(p[2]),
          scan_action: p[3],
          verification_status: p[4],
          is_late_return: number(p[5]),
          late_duration_minutes: number(p[6]),
          remarks: p[7],
          scanned_at: now,
        },
      ],
      "insert",
      [],
    );
  },
};
