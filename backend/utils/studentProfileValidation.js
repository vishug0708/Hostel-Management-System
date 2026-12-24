const ALLOWED_GENDERS = ["Male", "Female", "Other", "Prefer not to say"];
const ALLOWED_RELATIONSHIPS = [
  "Father",
  "Mother",
  "Brother",
  "Sister",
  "Uncle",
  "Aunt",
  "Grandfather",
  "Grandmother",
  "Guardian",
  "Other",
];
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function hasUnsafeMongoValue(val) {
  if (val === null || val === undefined) return false;
  if (typeof val === "object") return true;
  return false;
}

function assertSafeBodyStrings(body, keys) {
  for (const k of keys) {
    if (body && Object.prototype.hasOwnProperty.call(body, k)) {
      if (hasUnsafeMongoValue(body[k])) {
        return `Invalid value format for ${k}.`;
      }
    }
  }
  return null;
}

function normalizeOptionalString(val) {
  if (val === undefined) return undefined;
  if (val === null) return null;
  const trimmed = String(val).trim();
  return trimmed === "" ? null : trimmed;
}

function validateDateOfBirth(raw) {
  const dob = normalizeOptionalString(raw);
  if (dob === undefined || dob === null) return { value: dob };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
    return { error: "Date of birth must be in YYYY-MM-DD format." };
  }
  const [y, m, d] = dob.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return { error: "Please provide a valid date of birth." };
  }
  const todayIso = new Date().toISOString().slice(0, 10);
  if (dob > todayIso) {
    return { error: "Date of birth cannot be in the future." };
  }
  return { value: dob };
}

function validateGender(raw) {
  const gender = normalizeOptionalString(raw);
  if (gender === undefined || gender === null) return { value: gender };
  if (!ALLOWED_GENDERS.includes(gender)) {
    return { error: `Gender must be one of: ${ALLOWED_GENDERS.join(", ")}.` };
  }
  return { value: gender };
}

function validateRelationship(raw) {
  const rel = normalizeOptionalString(raw);
  if (rel === undefined || rel === null) return { value: rel };
  if (!ALLOWED_RELATIONSHIPS.includes(rel)) {
    return { error: `Guardian relationship must be one of: ${ALLOWED_RELATIONSHIPS.join(", ")}.` };
  }
  return { value: rel };
}

function validateOptionalMobile(raw, label = "Mobile number") {
  const mob = normalizeOptionalString(raw);
  if (mob === undefined || mob === null) return { value: mob };
  if (!/^\d{10}$/.test(mob)) {
    return { error: `${label} must contain exactly 10 digits.` };
  }
  return { value: mob };
}

function validateAdmissionYear(raw) {
  const str = normalizeOptionalString(raw);
  if (str === undefined || str === null) return { value: str };
  if (!/^\d{4}$/.test(str)) {
    return { error: "Admission year must be a 4-digit year." };
  }
  const yr = Number(str);
  const currentYear = new Date().getFullYear();
  if (yr < 1950 || yr > currentYear) {
    return { error: `Admission year cannot be in the future (max ${currentYear}).` };
  }
  return { value: yr };
}

function validateCurrentSemester(raw) {
  const str = normalizeOptionalString(raw);
  if (str === undefined || str === null) return { value: str };
  const cleaned = str.replace(/^semester\s+/i, "").trim();
  const sem = Number(cleaned);
  if (!Number.isInteger(sem) || sem < 1 || sem > 12) {
    return { error: "Current semester must be an integer between 1 and 12." };
  }
  return { value: sem };
}

module.exports = {
  ALLOWED_GENDERS,
  ALLOWED_RELATIONSHIPS,
  EMAIL_REGEX,
  assertSafeBodyStrings,
  normalizeOptionalString,
  validateDateOfBirth,
  validateGender,
  validateRelationship,
  validateOptionalMobile,
  validateAdmissionYear,
  validateCurrentSemester,
};
