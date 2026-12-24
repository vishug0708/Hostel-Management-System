const db = require("./config/database");
const records = require("./config/records");
const bcrypt = require("bcryptjs");
async function main() {
  const security = process.argv.includes("--security");
  const role = security ? "security" : "admin";
  const collection = security ? "security" : "admins";
  const key = role.toUpperCase();
  const email = (process.env[key + "_EMAIL"] || "").trim().toLowerCase();
  const password = process.env[key + "_PASSWORD"] || "";
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12 || Buffer.byteLength(password) > 72)
    throw Error(key + " email and password required (12+ characters, 72 bytes maximum)");
  if ((await records.find(collection, { email }, "id")).length)
    throw Error("Email already registered. Existing password unchanged.");
  const result = await records.write(collection, {
    insert: {
      email,
      name: process.env[key + "_NAME"] || role,
      ...(security
        ? { hostel: process.env.SECURITY_HOSTEL || null, hostel_name: process.env.SECURITY_HOSTEL || null }
        : {}),
      password: await bcrypt.hash(password, 12),
    },
  });
  console.log("Created account ID", result.insertId);
}
main()
  .catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  })
  .finally(() => db.close());
