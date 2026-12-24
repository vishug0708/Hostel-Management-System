const assert = require("node:assert/strict");
const crypto = require("node:crypto");
if (!process.env.MONGODB_TEST_URI) throw Error("Set MONGODB_TEST_URI to a disposable test replica set");
process.env.MONGODB_URI = process.env.MONGODB_TEST_URI;
process.env.MONGODB_DB = "hostel_test_" + crypto.randomBytes(6).toString("hex");
process.env.JWT_SECRET = crypto.randomBytes(32).toString("hex");
process.env.EXPECT_TEST_DB = "1";
process.env.SEED_DEMO_FEES = "true";
process.env.DOTENV_CONFIG_QUIET = "true";
const db = require("./config/database");
const app = require("./server");
const password = crypto.randomBytes(12).toString("hex");
let server, token;
async function test() {
  const mongo = await db.connect();
  await require("./services/feeService").initFeeTables();
  const email = "admin@example.org";
  await require("./config/records").write("admins", {
    insert: { email, password: await require("bcryptjs").hash(password, 10), name: "Test" },
  });
  server = app.listen(0, "127.0.0.1");
  await require("node:events").once(server, "listening");
  async function api(path, body, status = 200, method = body ? "POST" : "GET") {
    const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + (token || ""),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    console.log(method, path, response.status);
    assert.equal(response.status, status, data.error || data.message);
    return data;
  }
  await api("test-db");
  await api("admin/rooms", undefined, 401);
  token = (await api("auth/admin/login", { email, password })).token;
  assert(token);
  const student = {
    name: "Test",
    mobile: "9876543210",
    email: "student@example.org",
    password,
    confirm_password: password,
    parent_email: "parent@example.org",
    college: "ABC",
    course: "CS",
    hostel: "Boys",
  };
  await api("admin/students", student, 201);
  await api("admin/students", student, 409);
  await api("admin/students");
  await api("admin/students/1");
  const login = await api("student/auth/login", {
    email: student.email,
    password,
  });
  assert(login.token);
  const room = {
    block: "A",
    room_no: "A101",
    total_beds: 3,
    status: "Available",
    hostel: "Boys",
  };
  await api("admin/rooms", room, 201);
  await api("admin/rooms");
  await api("admin/rooms/1");
  await api("admin/rooms/stats");
  await api("admin/dashboard");
  await api("admin/students/1", student, 200, "PUT");
  await api("admin/rooms/1", room, 200, "PUT");
  const assignment = {
    fee_structure_id: 1,
    student_ids: [1],
    academic_year: "2026-2027",
    semester: "Semester 1",
    issue_date: "2026-12-01",
    due_date: "2026-12-31",
  };
  const assigned = await api("admin/fees/assign", assignment, 201);
  assert.equal(Number(assigned.invoices[0].totalAmount), 45000);
  await api("admin/fees/assign", assignment, 409);
  const bills = await api("admin/fees/invoices?search=Test&semester=1&academic_year=2026-2027");
  assert.equal(bills.total, 1);
  assert.equal(bills.invoices.length, 1);
  assert.equal((await api("admin/fees/invoices?search=Nomatch")).total, 0);
  await api("admin/fees/invoices/1");
  await api("admin/fees/eligible-students?search=Test&semester=1&academic_year=2026-2027");
  await api("admin/fees/student/1");
  await api("admin/fees/dashboard?academic_year=2026-2027&semester=1");
  await api(
    "admin/announcements",
    {
      title: "Testing",
      description: "A synthetic student announcement",
      action: "publish",
      audience_type: "All Students",
      send_email: false,
    },
    201,
  );
  assert.equal(await mongo.collection("announcement_recipients").countDocuments(), 1);
  await api("admin/announcements?search=Testing");
  await api("admin/announcements/1/recipients");
  await api("admin/announcements/targets");
  await api("admin/cricket-reports?from_date=2026-12-01&to_date=2026-12-31");
  await api("admin/leaves/settings");
  await api("admin/leaves");
  await api("admin/attendance");
  for (const path of [
    "profile",
    "fees/dashboard",
    "fees/structures",
    "fees/pending",
    "fees/reports",
    "staff",
    "rectors",
    "complaints",
    "announcements",
    "announcements/stats",
    "salary",
    "cricket-grounds",
  ])
    await api("admin/" + path).catch((e) => {
      console.log("FAILED", path, e.message);
      process.exitCode = 1;
    });
  const conn = await db.getConnection();
  await conn.beginTransaction();
  await conn.run(async function updateBeds(store) {
    return store.change("rooms", { $eq: ["$id", 1] }, { total_beds: 4 });
  });
  await conn.rollback();
  assert.equal((await mongo.collection("rooms").findOne({ _id: 1 })).total_beds, 3);
  const originalToken = token;
  const records = require("./config/records");
  const hash = await require("bcryptjs").hash(password, 10);
  for (const [table, path] of [
    ["staff", "staff/auth/login"],
    ["security", "security/auth/login"],
    ["rectors", "rector/login"],
  ]) {
    const email = table + "@example.org";
    await records.write(table, {
      insert: {
        email,
        password: hash,
        name: "Test",
        ...(table === "staff" ? { staff_id: "S01", role: "Cleaner" } : {}),
      },
    });
    token = (await api(path, { email, password, staff_id: "S01" })).token;
    assert(token);
  }
  await api("rector/dashboard");
  await api("rector/room-allocation/students");
  await api("rector/room-allocation/rooms");
  await api("rector/room-allocation/allocate", { student_id: 1, room_id: 1 }, 201);
  await api("rector/room-allocation/allocate", { student_id: 1, room_id: 1 }, 409);
  token = originalToken;
  const listed = await api("admin/rooms");
  assert.equal(listed.rooms[0].allocated_beds, 1);
  await api("admin/rooms/1", undefined, 400, "DELETE");
  await api("admin/rooms", { ...room, room_no: "A102" }, 201);
  await api("admin/rooms/2", undefined, 200, "DELETE");
  await db.run(require("./operations/adminStaffController").createCricketStaffGrounds1, [
    [
      [1, 2, 1],
      [1, 3, 1],
    ],
  ]);
  assert.equal(await mongo.collection("cricket_staff_grounds").countDocuments(), 2);
  assert.equal((await require("./config/records").occupants(1))[0].student_name, "Test");
  await api("admin/rooms/1");
  const admin = token;
  await api("student/attendance/1", undefined, 403);
  await api("security/dashboard/1", undefined, 403);
  await api("student/fees/my-invoices", undefined, 403);
  token = login.token;
  await api("admin/rooms", undefined, 403);
  for (const p of ["dashboard", "profile", "room", "leaves", "notifications", "attendance/1"])
    await api("student/" + p).catch((e) => {
      console.log("FAILED", p, e.message);
      process.exitCode = 1;
    });

  await api("student/attendance/2", undefined, 403);
  const invoices = await api("student/fees/my-invoices");
  assert.equal(invoices.summary.totalPayable, 45000);
  assert.equal(invoices.invoices[0].items.length, 4);
  await api("student/announcements");
  if (!process.exitCode) console.log("PASS");
}
test()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    server?.close();
    try {
      const mongo = await db.connect();
      if (/^hostel_test_[a-f0-9]{12}$/.test(mongo.databaseName)) await mongo.dropDatabase();
    } finally {
      await db.close();
    }
  });
