require("dotenv").config({
  path: require("path").join(__dirname, "../.env"),
  quiet: true,
});
const { MongoClient } = require("mongodb");
const { schema, keys, stamp, document } = require("./model");
let client, mongo, ready;
const collation = { locale: "en", strength: 2 };
async function init() {
  if (!process.env.MONGODB_URI || !process.env.MONGODB_DB) throw Error("Set MONGODB_URI and MONGODB_DB");
  client = new MongoClient(process.env.MONGODB_URI, {
    promoteBuffers: true,
    serverSelectionTimeoutMS: 10000,
  });
  await client.connect();
  mongo = client.db(process.env.MONGODB_DB);
  const info = await mongo.command({ hello: 1 });
  if (!info.setName && info.msg !== "isdbgrid")
    throw Error("Use Atlas or a replica set for multi-document transactions");
  if (process.env.EXPECT_TEST_DB && !/^hostel_test_[a-f0-9]{12}$/.test(mongo.databaseName))
    throw Error("Test database name required");
  const existing = new Set((await mongo.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const t of [...Object.keys(schema), "_sequences"]) {
    if (!existing.has(t))
      await mongo
        .createCollection(
          t,
          t === "_sequences"
            ? {}
            : {
                validator: {
                  $jsonSchema: {
                    bsonType: "object",
                    required: ["id"],
                    properties: { id: { bsonType: ["int", "long", "double"], minimum: 1 } },
                  },
                },
              },
        )
        .catch((e) => {
          if (e.code !== 48) throw e;
        });
    if (t === "_sequences") continue;
    const collection = mongo.collection(t);
    await collection.createIndex({ id: 1 }, { unique: true });
    for (const index of require("./indexes.json")[t] || []) await collection.createIndex(index, { collation });
    for (const key of keys[t] || []) {
      const cols = key.split(",");
      await mongo.collection(t).createIndex(Object.fromEntries(cols.map((k) => [k, 1])), {
        unique: true,
        collation,
        partialFilterExpression: Object.fromEntries(cols.map((k) => [k, { $type: ["number", "string"] }])),
      });
    }
  }
  await mongo.collection("room_allocation").createIndex({ room_id: 1, status: 1 });
  await mongo
    .collection("room_allocation")
    .createIndex({ student_id: 1 }, { unique: true, partialFilterExpression: { status: "Allocated" } });
  await mongo
    .collection("room_allocation")
    .createIndex({ room_id: 1, bed_no: 1 }, { unique: true, partialFilterExpression: { status: "Allocated" } });
  return mongo;
}
function connect() {
  return (ready ??= init());
}
async function close() {
  await client?.close();
  ready = null;
}
// All operations run on MongoDB. A request can share one transaction across services.
class Store {
  constructor(session) {
    this.session = session;
  }
  options() {
    return { session: this.session, collation };
  }
  async read(t, pipe) {
    return mongo.collection(t).aggregate(pipe, this.options()).toArray();
  }
  async nextCancellation() {
    const seq = await mongo
      .collection("hostel_cancellation_sequences")
      .findOneAndUpdate(
        { seq_key: "HC" },
        { $inc: { last_number: 1 }, $setOnInsert: { _id: 1, id: 1, created_at: stamp() } },
        { ...this.options(), upsert: true, returnDocument: "after" },
      );

    return { insertId: seq.last_number, affectedRows: 1 };
  }
  async change(t, expr, changes) {
    const result = await mongo
      .collection(t)
      .updateMany({ $expr: expr }, [{ $set: { updated_at: stamp(), ...changes } }], this.options());
    return { affectedRows: result.matchedCount, changedRows: result.modifiedCount };
  }
  async changeJoined(t, pipe) {
    const rows = await this.read(t, pipe);
    if (!rows.length) return { affectedRows: 0 };
    const result = await mongo.collection(t).bulkWrite(
      rows.map(({ id, changes }) => ({
        updateOne: { filter: { _id: id }, update: { $set: { ...changes, updated_at: stamp() } } },
      })),
      { session: this.session },
    );
    return { affectedRows: result.matchedCount };
  }
  async claimAnnouncements(token) {
    const c = mongo.collection("announcements");
    const filter = {
      status: "Scheduled",
      deleted_at: null,
      publish_at: { $ne: null, $lte: stamp() },
      scheduler_claim_token: null,
    };
    const rows = await c
      .find(filter, { ...this.options(), projection: { _id: 1 } })
      .limit(10)
      .toArray();
    const result = await c.updateMany(
      { ...filter, _id: { $in: rows.map((x) => x._id) } },
      { $set: { scheduler_claim_token: token } },
      this.options(),
    );
    return { affectedRows: result.modifiedCount };
  }
  async remove(t, expr) {
    const result = await mongo.collection(t).deleteMany({ $expr: expr }, this.options());
    return { affectedRows: result.deletedCount };
  }
  async add(t, rows, mode = "insert", fields = []) {
    const c = mongo.collection(t);
    let insertId = 0,
      affectedRows = 0;
    for (const row of rows) {
      const session = this.session;
      const seq = await mongo
        .collection("_sequences")
        .findOneAndUpdate({ _id: t }, row.id != null ? { $max: { value: row.id } } : { $inc: { value: 1 } }, {
          session,
          upsert: true,
          returnDocument: "after",
        });
      const id = row.id ?? seq.value;
      if (mode !== "insert") {
        const options = (keys[t] || [])
          .map((k) => k.split(","))
          .filter((parts) => parts.every((k) => row[k] != null))
          .map((parts) => Object.fromEntries(parts.map((k) => [k, row[k]])));
        if (row.id != null) options.push({ _id: id });
        if (!options.length) throw Error("Missing unique key for " + t);
        const prev = await c.findOne({ $or: options }, { ...this.options(), projection: { _id: 1 } });
        if (prev) {
          if (mode === "merge") {
            const changes = Object.fromEntries(fields.map((k) => [k, row[k]]));
            await c.updateOne({ _id: prev._id }, { $set: { ...changes, updated_at: stamp() } }, { session });
            affectedRows++;
          }
          continue;
        }
      }
      await c.insertOne(document(t, id, row), { session });
      if (!insertId) insertId = id;
      affectedRows++;
    }
    return { insertId, affectedRows };
  }
}
class Connection {
  constructor() {
    this.pending = Promise.resolve();
    this.store = new Store();
  }
  async beginTransaction() {
    await connect();
    if (this.session) throw Error("Nested transaction");
    this.session = client.startSession();
    this.session.startTransaction({ readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
    this.store = new Store(this.session);
  }
  async run(operation, params = [], ctx = {}) {
    await connect();
    const args = () => params.map((v) => (v instanceof Date ? stamp(v) : (v ?? null)));
    const task = async (store) => operation(store, args(), ctx, stamp());
    try {
      if (this.session) {
        const job = this.pending.then(() => task(this.store));
        this.pending = job.catch(() => {});
        return [await job];
      }
      if (/^(create|update|remove)/.test(operation.name)) {
        const output = await client.withSession((session) =>
          session.withTransaction(() => task(new Store(session))),
        );
        return [output];
      }
      return [await task(this.store)];
    } catch (e) {
      if (e.code === 11000) e.code = "ER_DUP_ENTRY";
      e.operation = operation.name;
      throw e;
    }
  }
  async finish(commit) {
    const session = this.session;
    if (!session) return;
    this.session = null;
    await this.pending;
    try {
      if (session.inTransaction()) await (commit ? session.commitTransaction() : session.abortTransaction());
    } finally {
      await session.endSession();
      this.store = new Store();
    }
  }
  commit() {
    return this.finish(true);
  }
  rollback() {
    return this.finish(false);
  }
  release() {
    if (this.session) return this.rollback();
  }
}
module.exports = Object.assign(new Connection(), {
  connect,
  close,
  getConnection: async () => new Connection(),
});
