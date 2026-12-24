// Syntax/execution checks on synthetic records. HTTP behavior is covered separately.
const crypto = require("node:crypto");
if (!process.env.MONGODB_TEST_URI)
  throw Error("Specify a disposable replica set in MONGODB_TEST_URI");
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI;
process.env.MONGODB_DB = "hostel_test_" + crypto.randomBytes(6).toString("hex");
process.env.EXPECT_TEST_DB = "1";
const db = require("../backend/config/database");
const { schema, document } = require("../backend/config/model");
const fixtures = require("./operation-cases.json");
async function check() {
  const mongo = await db.connect();
  for (const t of Object.keys(schema)) {
    const row = document(t, 2, { total_beds: 3, hostel_fee: 45000 });
    for (const k in row)
      if (row[k] == null)
        row[k] = /date|_at$/.test(k)
          ? "2026-12-01 12:00:00"
          : k.includes("time")
            ? "12:00:00"
            : k.endsWith("id")
              ? 2
              : "example";
    await mongo.collection(t).insertOne(row);
    await mongo.collection("_sequences").insertOne({ _id: t, value: 2 });
  }
  let count = 0;
  for (const [file, key, len, flags] of fixtures) {
    const op = require("../backend/operations/" + file)[key];
    const p = Array(len).fill(1);
    if (key === "createCricketStaffGrounds1") p[0] = [[1, 1, 1]];
    const ctx = {
      flags: flags || "",
      optSem: null,
      optYear: null,
      optCompleted: null,
      optAssigned: null,
      optRetry: null,
    };
    const conn = await db.getConnection();
    try {
      // MongoDB only allows $unionWith outside a transaction.
      if (key !== "readInfo3") await conn.beginTransaction();
      await conn.run(op, p, ctx);
      count++;
    } catch (e) {
      console.error(file, key, e.message);
      process.exitCode = 1;
    } finally {
      await conn.rollback();
    }
  }
  console.log("Operations executed successfully", count, "of", fixtures.length);
}
check()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      const mongo = await db.connect();
      if (/^hostel_test_[a-f0-9]{12}$/.test(mongo.databaseName))
        await mongo.dropDatabase();
    } finally {
      await db.close();
    }
  });
