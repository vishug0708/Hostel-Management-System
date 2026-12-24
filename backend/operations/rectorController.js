const { number } = require("../config/model");
module.exports = {
  async readStudents7(store, p, ctx, now) {
    return store.read("students", [
      { $replaceWith: { students: "$$ROOT" } },
      { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, students: { $first: "$students" } } }] } },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { totalStudents: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readLeaveRequests1(store, p, ctx, now) {
    return store.read("leave_requests", [
      { $match: { $expr: { $eq: ["$status", "Pending"] } } },
      { $replaceWith: { leave_requests: "$$ROOT" } },

      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, leave_requests: { $first: "$leave_requests" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { pendingLeaves: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readComplaints18(store, p, ctx, now) {
    return store.read("complaints", [
      { $match: { $expr: { $in: ["$status", ["Pending", "In Progress"]] } } },
      { $replaceWith: { complaints: "$$ROOT" } },

      {
        $facet: {
          rows: [{ $group: { _id: null, total0: { $sum: 1 }, complaints: { $first: "$complaints" } } }],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { pendingComplaints: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readCricketBookings4(store, p, ctx, now) {
    return store.read("cricket_bookings", [
      { $match: { $expr: { $eq: ["$booking_status", "Pending Approval"] } } },
      { $replaceWith: { cricket_bookings: "$$ROOT" } },

      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, cricket_bookings: { $first: "$cricket_bookings" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { pendingBookings: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readRoomAllocation2(store, p, ctx, now) {
    return store.read("room_allocation", [
      { $replaceWith: { room_allocation: "$$ROOT" } },
      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, room_allocation: { $first: "$room_allocation" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { allocatedRooms: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readRooms3(store, p, ctx, now) {
    return store.read("rooms", [
      { $replaceWith: { rooms: "$$ROOT" } },
      { $facet: { rows: [{ $group: { _id: null, total0: { $sum: 1 }, rooms: { $first: "$rooms" } } }] } },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { totalRooms: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readVisitorRequests1(store, p, ctx, now) {
    return store.read("visitor_requests", [
      { $match: { $expr: { $eq: ["$rector_status", "Pending"] } } },
      { $replaceWith: { visitor_requests: "$$ROOT" } },

      {
        $facet: {
          rows: [
            { $group: { _id: null, total0: { $sum: 1 }, visitor_requests: { $first: "$visitor_requests" } } },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { pendingVisitors: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readHostelCancellationRequests11(store, p, ctx, now) {
    return store.read("hostel_cancellation_requests", [
      {
        $match: {
          $expr: {
            $and: [
              { $eq: ["$rector_approval_status", "Pending"] },
              { $eq: ["$final_cancellation_status", "In Progress"] },
            ],
          },
        },
      },
      { $replaceWith: { hostel_cancellation_requests: "$$ROOT" } },

      {
        $facet: {
          rows: [
            {
              $group: {
                _id: null,
                total0: { $sum: 1 },
                hostel_cancellation_requests: { $first: "$hostel_cancellation_requests" },
              },
            },
          ],
        },
      },
      { $replaceWith: { $ifNull: [{ $first: "$rows" }, {}] } },
      { $replaceWith: { pendingCancellations: { $ifNull: [{ $ifNull: ["$total0", 0] }, null] } } },
    ]);
  },
  async readRectors9(store, p, ctx, now) {
    return store.read("rectors", [
      { $match: { $expr: { $eq: ["$id", { $literal: number(p[0]) }] } } },
      { $replaceWith: { rectors: "$$ROOT" } },

      { $limit: 1 },
      {
        $replaceWith: {
          id: { $ifNull: ["$rectors.id", null] },
          name: { $ifNull: ["$rectors.name", null] },
          email: { $ifNull: ["$rectors.email", null] },
          phone: { $ifNull: ["$rectors.phone", null] },
        },
      },
    ]);
  },
};
