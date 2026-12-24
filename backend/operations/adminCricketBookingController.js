module.exports = {
  async readCricketBookings1(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $replaceWith: { cb: "$$ROOT" } },
      {
        $lookup: {
          from: "cricket_grounds",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.ground_id", "$id"] } } }],
          as: "cg",
        },
      },
      { $unwind: { path: "$cg", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "students",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.student_id", "$id"] } } }],
          as: "s",
        },
      },
      { $unwind: { path: "$s", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "cricket_payments",
          let: { parent: "$$ROOT" },
          pipeline: [{ $match: { $expr: { $eq: ["$$parent.cb.id", "$booking_id"] } } }],
          as: "cp",
        },
      },
      { $unwind: { path: "$cp", preserveNullAndEmptyArrays: true } },
      { $set: { order0: "$cb.created_at" } },
      { $sort: { order0: -1 } },
      {
        $replaceWith: {
          id: { $ifNull: ["$cb.id", null] },
          booking_id: { $ifNull: ["$cb.id", null] },
          student_id: { $ifNull: ["$cb.student_id", null] },
          ground_id: { $ifNull: ["$cb.ground_id", null] },
          booking_date: { $ifNull: ["$cb.booking_date", null] },
          start_time: { $ifNull: ["$cb.start_time", null] },
          end_time: { $ifNull: ["$cb.end_time", null] },
          total_amount: { $ifNull: ["$cb.total_amount", null] },
          booking_status: { $ifNull: ["$cb.booking_status", null] },
          payment_status: { $ifNull: ["$cb.payment_status", null] },
          rector_remark: { $ifNull: ["$cb.rector_remark", null] },
          approved_at: { $ifNull: ["$cb.approved_at", null] },
          rejected_at: { $ifNull: ["$cb.rejected_at", null] },
          created_at: { $ifNull: ["$cb.created_at", null] },
          ground_name: { $ifNull: ["$cg.name", null] },
          ground_location: { $ifNull: ["$cg.location", null] },
          student_name: { $ifNull: ["$s.name", null] },
          student_email: { $ifNull: ["$s.email", null] },
          transaction_id: { $ifNull: ["$cp.transaction_id", null] },
          payment_method: { $ifNull: ["$cp.payment_method", null] },
          paid_at: { $ifNull: ["$cp.paid_at", null] },
          refunded_at: { $ifNull: ["$cp.refunded_at", null] },
        },
      },
    ]);
  },
};
