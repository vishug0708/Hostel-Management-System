/**
 * Idempotent migration script to ensure all student documents in MongoDB
 * contain the required profile fields without overwriting any existing values.
 *
 * Usage: node backend/migrations/migrateStudentProfileFields.js
 */
require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });
const db = require("../config/database");

const DEFAULT_PROFILE_FIELDS = {
  date_of_birth: null,
  gender: null,
  address: null,
  admission_year: null,
  current_semester: null,
  parent_name: null,
  parent_mobile: null,
  parent_email: null,
  guardian_relationship: null,
};

async function migrateStudentProfileFields(targetDb = null) {
  const database = targetDb || (await db.connect());
  const students = database.collection("students");

  let totalUpdated = 0;
  for (const [field, defaultValue] of Object.entries(DEFAULT_PROFILE_FIELDS)) {
    const res = await students.updateMany(
      { [field]: { $exists: false } },
      { $set: { [field]: defaultValue } },
    );
    totalUpdated += Number(res.modifiedCount || 0);
  }

  return { totalUpdated };
}

if (require.main === module) {
  migrateStudentProfileFields()
    .then((res) => {
      console.log(`Student profile migration complete. Fields added across documents: ${res.totalUpdated}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error("Student profile migration failed:", err);
      process.exit(1);
    });
}

module.exports = { migrateStudentProfileFields, DEFAULT_PROFILE_FIELDS };
