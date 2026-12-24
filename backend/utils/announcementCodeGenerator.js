const operations = require("../operations/announcementCodeGenerator");
const sanitizePlainText = (value) => {
  if (value === undefined || value === null) return "";
  return String(value)
    .replace(/<[^>]*>/g, "")
    .replace(/\r\n/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
};

const toUtcString = (dateObj) => {
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) {
    return null;
  }
  return dateObj.toISOString().slice(0, 19).replace("T", " ");
};

const parseISTDateTimeInput = (dateStr, timeStr = "00:00") => {
  const cleanDate = String(dateStr || "").trim();
  if (!cleanDate) return null;

  const cleanTimeRaw = String(timeStr || "00:00").trim();
  const normalizedTime = /^\d{2}:\d{2}$/.test(cleanTimeRaw)
    ? `${cleanTimeRaw}:00`
    : /^\d{2}:\d{2}:\d{2}$/.test(cleanTimeRaw)
      ? cleanTimeRaw
      : null;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate) || !normalizedTime) {
    return { error: "Invalid date or time format." };
  }

  const parsed = new Date(`${cleanDate}T${normalizedTime}+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    return { error: "Invalid calendar date or time." };
  }

  const istCheck = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(parsed);

  const getPart = (type) => istCheck.find((p) => p.type === type)?.value || "";
  const formattedDate = `${getPart("year")}-${getPart("month")}-${getPart("day")}`;
  if (formattedDate !== cleanDate) {
    return { error: "Invalid calendar date." };
  }

  return {
    date: parsed,
    utcTimestamp: toUtcString(parsed),
  };
};

const generateAnnouncementCode = async (connection) => {
  const [rows] = await connection.run(operations.readAnnouncementSequences1, []);

  let nextNumber;
  if (rows.length === 0) {
    const [[maxRow]] = await connection.run(operations.readAnnouncements11, []);
    nextNumber = Number(maxRow?.maxId || 0) + 1;
    await connection.run(operations.createAnnouncementSequences1, [nextNumber]);
  } else {
    nextNumber = Number(rows[0].last_number || 0) + 1;
    await connection.run(operations.updateAnnouncementSequences1, [nextNumber]);
  }

  return `ANN-${String(nextNumber).padStart(3, "0")}`;
};

module.exports = {
  sanitizePlainText,
  toUtcString,
  parseISTDateTimeInput,
  generateAnnouncementCode,
};
