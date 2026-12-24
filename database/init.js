// Run from npm run db:init in backend. Never clears data.
const db = require("../backend/config/database");
async function main() {
  const mongo = await db.connect();
  const { schema } = require("../backend/config/model");
  const collections = await mongo.listCollections({}, { nameOnly: true }).toArray();
  const existing = new Set(collections.map((c) => c.name));
  for (const t of [...Object.keys(schema), "_sequences"])
    if (!existing.has(t)) throw Error("Missing collection " + t);
  console.log(
    "Database ready:",
    mongo.databaseName,
    Object.keys(schema).length,
    "domain collections plus numeric ID counters",
  );
}
main()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
