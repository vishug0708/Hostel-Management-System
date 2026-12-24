const db = require("./database");
const { stamp, schema, document } = require("./model");
const collation = { locale: "en", strength: 2 };
const collection = async (t) => (await db.connect()).collection(t);
async function find(t, filter, fields, limit = 1) {
  const projection = { _id: 0 };
  if (fields) for (const f of fields.split(" ")) projection[f] = 1;
  return (await collection(t)).find(filter, { projection, collation }).sort({ _id: 1 }).limit(limit).toArray();
}
async function login(t, value) {
  const q = { [t === "staff" ? "staff_id" : "email"]: String(value).trim() };
  if (t === "security") q.status = "Active";
  return find(t, q);
}
// Native changes use numeric IDs shared by all collections.
async function write(t, action) {
  const mongo = await db.connect();
  return mongo.client.withSession((session) =>
    session.withTransaction(async () => {
      const seq = await mongo
        .collection("_sequences")
        .findOneAndUpdate(
          { _id: t },
          { $inc: { version: 1, value: action.insert ? 1 : 0 } },
          { session, upsert: true, returnDocument: "after" },
        );
      const c = mongo.collection(t);
      if (action.insert) {
        const id = seq.value;
        const doc = document(t, id, action.insert);
        await c.insertOne({ ...doc, ...action.insert }, { session });
        return { insertId: id };
      }
      const _id = Number(action.id);
      if (action.update) {
        const res = await c.updateOne(
          { _id },
          { $set: { ...action.update, updated_at: stamp() } },
          { session },
        );
        return { affectedRows: res.matchedCount };
      }
      if (t !== "rooms" || !action.remove) throw Error("Invalid operation");
      await mongo
        .collection("_sequences")
        .updateOne({ _id: "room_allocation" }, { $inc: { version: 1 } }, { session, upsert: true });
      if (await mongo.collection("room_allocation").findOne({ room_id: _id }, { session }))
        return { blocked: true };
      return {
        affectedRows: (await c.deleteOne({ _id }, { session })).deletedCount,
      };
    }),
  );
}
async function rooms() {
  return (await collection("rooms"))
    .aggregate(
      [
        {
          $lookup: {
            from: "room_allocation",
            localField: "id",
            foreignField: "room_id",
            pipeline: [{ $match: { status: "Allocated" } }, { $count: "count" }],
            as: "occupied",
          },
        },
        {
          $project: {
            _id: 0,
            id: 1,
            block: 1,
            room_no: 1,
            total_beds: 1,
            status: 1,
            hostel: 1,
            created_at: 1,
            allocated_beds: { $ifNull: [{ $first: "$occupied.count" }, 0] },
          },
        },
        { $sort: { block: 1, room_no: 1 } },
      ],
      { collation },
    )
    .toArray();
}
async function occupants(id) {
  return (await collection("room_allocation"))
    .aggregate(
      [
        { $match: { room_id: Number(id), status: "Allocated" } },
        {
          $lookup: {
            from: "students",
            localField: "student_id",
            foreignField: "_id",
            as: "student",
          },
        },
        {
          $project: {
            _id: 0,
            id: 1,
            student_id: 1,
            room_id: 1,
            bed_no: 1,
            allocation_date: 1,
            status: 1,
            student_name: { $first: "$student.name" },
            student_email: { $first: "$student.email" },
          },
        },
        { $sort: { bed_no: 1 } },
      ],
      { collation },
    )
    .toArray();
}
async function stats() {
  const count = (s) => ({ $sum: { $cond: [{ $eq: ["$status", s] }, 1, 0] } });
  const data = await (
    await collection("rooms")
  )
    .aggregate(
      [
        {
          $group: {
            _id: null,
            total_rooms: { $sum: 1 },
            total_beds: { $sum: "$total_beds" },
            available_rooms: count("Available"),
            occupied_rooms: count("Occupied"),
            maintenance_rooms: count("Maintenance"),
          },
        },
        { $unset: "_id" },
      ],
      { collation },
    )
    .toArray();
  return data.length
    ? data
    : [
        {
          total_rooms: 0,
          total_beds: 0,
          available_rooms: 0,
          occupied_rooms: 0,
          maintenance_rooms: 0,
        },
      ];
}
module.exports = { login, write, find, rooms, occupants, stats };
