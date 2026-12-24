const operations = require("../operations/announcementService");
const db = require("../config/database");
const { isValidEmailAddress } = require("./announcementEmailService");

const ANNOUNCEMENT_CATEGORIES = [
  "General",
  "Fees",
  "Maintenance",
  "Hostel Rules",
  "Events",
  "Emergency",
  "Mess",
  "Hostel Updates",
  "Holidays",
];

const ANNOUNCEMENT_PRIORITIES = ["Normal", "Important", "Urgent"];

const AUDIENCE_TYPES = [
  "Everyone",
  "All Students",
  "All Rectors",
  "All Staff",
  "Specific Hostel",
  "Specific Block",
  "Specific Room",
  "Specific Students",
];

const ANNOUNCEMENT_STATUSES = ["Draft", "Scheduled", "Published", "Expired", "Archived"];

const toPlainTargets = (rawTargets = {}) => {
  const hostels = Array.isArray(rawTargets.hostels)
    ? [...new Set(rawTargets.hostels.map((h) => String(h || "").trim()).filter(Boolean))]
    : [];

  const blocks = Array.isArray(rawTargets.blocks)
    ? rawTargets.blocks
        .map((b) => ({
          hostel_name: String(b?.hostel_name || b?.hostel || "").trim(),
          block_name: String(b?.block_name || b?.block || "").trim(),
        }))
        .filter((b) => b.block_name)
    : [];

  const dedupedBlocks = [];
  const blockSeen = new Set();
  for (const b of blocks) {
    const key = `${b.hostel_name.toLowerCase()}::${b.block_name.toLowerCase()}`;
    if (!blockSeen.has(key)) {
      blockSeen.add(key);
      dedupedBlocks.push(b);
    }
  }

  const roomIds = Array.isArray(rawTargets.roomIds)
    ? [...new Set(rawTargets.roomIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
    : [];

  const studentIds = Array.isArray(rawTargets.studentIds)
    ? [...new Set(rawTargets.studentIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0))]
    : [];

  return {
    hostels,
    blocks: dedupedBlocks,
    roomIds,
    studentIds,
  };
};

const validateAudienceAndTargets = async (conn, audienceType, rawTargets) => {
  if (!AUDIENCE_TYPES.includes(audienceType)) {
    return { error: "Invalid target audience type." };
  }

  const targets = toPlainTargets(rawTargets);

  if (audienceType === "Specific Hostel" && targets.hostels.length === 0) {
    return { error: "Please select at least one hostel." };
  }

  if (audienceType === "Specific Block" && targets.blocks.length === 0) {
    return { error: "Please select at least one block." };
  }

  if (audienceType === "Specific Room") {
    if (targets.roomIds.length === 0) {
      return { error: "Please select at least one room." };
    }
    const [roomsFound] = await conn.run(operations.readRooms8, [targets.roomIds]);
    if (roomsFound.length !== targets.roomIds.length) {
      return { error: "One or more selected rooms do not exist." };
    }
    targets.resolvedRooms = roomsFound;
  }

  if (audienceType === "Specific Students") {
    if (targets.studentIds.length === 0) {
      return { error: "Please select at least one student." };
    }
    const [studentsFound] = await conn.run(operations.readStudents29, [targets.studentIds]);
    if (studentsFound.length !== targets.studentIds.length) {
      return { error: "One or more selected students do not exist." };
    }
  }

  return { targets };
};

const replaceAnnouncementTargets = async (conn, announcementId, audienceType, targets) => {
  await conn.run(operations.removeAnnouncementTargets1, [announcementId]);

  if (audienceType === "Specific Hostel") {
    for (const hostelName of targets.hostels) {
      await conn.run(operations.createAnnouncementTargets1, [announcementId, hostelName]);
    }
  } else if (audienceType === "Specific Block") {
    for (const blk of targets.blocks) {
      await conn.run(operations.createAnnouncementTargets2, [
        announcementId,
        blk.hostel_name || null,
        blk.block_name,
      ]);
    }
  } else if (audienceType === "Specific Room") {
    const roomMap = new Map((targets.resolvedRooms || []).map((r) => [Number(r.id), r]));
    for (const roomId of targets.roomIds) {
      const room = roomMap.get(Number(roomId));
      await conn.run(operations.createAnnouncementTargets3, [
        announcementId,
        room?.hostel || null,
        room?.block || null,
        roomId,
      ]);
    }
  } else if (audienceType === "Specific Students") {
    for (const studentId of targets.studentIds) {
      await conn.run(operations.createAnnouncementTargets4, [announcementId, studentId]);
    }
  }
};

const fetchTargetsFromDb = async (conn, announcementId) => {
  const [rows] = await conn.run(operations.readAnnouncementTargets1, [announcementId]);

  const hostels = [];
  const blocks = [];
  const roomIds = [];
  const studentIds = [];
  const details = {
    hostels: [],
    blocks: [],
    rooms: [],
    students: [],
  };

  for (const row of rows) {
    if (row.target_type === "hostel" && row.hostel_name) {
      hostels.push(row.hostel_name);
      details.hostels.push(row.hostel_name);
    } else if (row.target_type === "block" && row.block_name) {
      blocks.push({
        hostel_name: row.hostel_name || "",
        block_name: row.block_name,
      });
      details.blocks.push({
        hostel_name: row.hostel_name || "",
        block_name: row.block_name,
      });
    } else if (row.target_type === "room" && row.room_id) {
      roomIds.push(Number(row.room_id));
      details.rooms.push({
        id: Number(row.room_id),
        room_no: row.room_no || "",
        block: row.room_block || row.block_name || "",
        hostel: row.room_hostel || row.hostel_name || "",
      });
    } else if (row.target_type === "student" && row.student_id) {
      studentIds.push(Number(row.student_id));
      details.students.push({
        id: Number(row.student_id),
        name: row.student_name || `Student #${row.student_id}`,
        email: row.student_email || "",
        mobile: row.student_mobile || "",
      });
    }
  }

  return {
    targets: { hostels, blocks, roomIds, studentIds },
    details,
  };
};

const resolveEligibleRecipients = async (conn, audienceType, targets) => {
  const recipientMap = new Map();

  const addRecipient = (role, id, name, email, hostelRoomLabel) => {
    const numericId = Number(id);
    if (!Number.isInteger(numericId) || numericId <= 0) return;
    const key = `${role}:${numericId}`;
    if (!recipientMap.has(key)) {
      recipientMap.set(key, {
        recipient_role: role,
        recipient_id: numericId,
        recipient_name: String(name || "").trim() || `${role} #${numericId}`,
        recipient_email: String(email || "").trim() || null,
        hostel_room_label: hostelRoomLabel || "—",
      });
    }
  };

  const fetchStudents = async (audienceFilters = "", params = []) => {
    const [rows] = await conn.run(operations.readStudents30, params, { flags: audienceFilters });

    for (const row of rows) {
      const hostel = row.room_hostel || row.student_hostel || "";
      const roomPart = row.room_no
        ? `${row.room_block ? `Block ${row.room_block} • ` : ""}Room ${row.room_no}`
        : "";
      const label = [hostel, roomPart].filter(Boolean).join(" • ") || "Unallocated";
      addRecipient("student", row.id, row.name, row.email, label);
    }
  };

  const fetchActiveRectors = async () => {
    const [rows] = await conn.run(operations.readRectors17, []);
    for (const row of rows) {
      addRecipient("rector", row.id, row.name, row.email, "Hostel Administration");
    }
  };

  const fetchActiveStaff = async () => {
    const [rows] = await conn.run(operations.readStaff19, []);
    for (const row of rows) {
      addRecipient("staff", row.id, row.name, row.email, row.role || "Hostel Staff");
    }
  };

  if (audienceType === "Everyone") {
    await fetchStudents();
    await fetchActiveRectors();
    await fetchActiveStaff();
  } else if (audienceType === "All Students") {
    await fetchStudents();
  } else if (audienceType === "All Rectors") {
    await fetchActiveRectors();
  } else if (audienceType === "All Staff") {
    await fetchActiveStaff();
  } else if (audienceType === "Specific Hostel") {
    const hostels = (targets?.hostels || [])
      .map((h) =>
        String(h || "")
          .trim()
          .toLowerCase(),
      )
      .filter(Boolean);
    if (hostels.length > 0) {
      await fetchStudents("hostel;", [hostels]);
    }
  } else if (audienceType === "Specific Block") {
    const blocks = targets?.blocks || [];
    if (blocks.length > 0) {
      const blockConditions = [];
      const params = [];
      for (const b of blocks) {
        if (b.hostel_name) {
          blockConditions.push("hostel_block;");
          params.push(b.hostel_name, b.block_name);
        } else {
          blockConditions.push("block;");
          params.push(b.block_name);
        }
      }
      await fetchStudents(blockConditions.join(""), params);
    }
  } else if (audienceType === "Specific Room") {
    const roomIds = targets?.roomIds || [];
    if (roomIds.length > 0) {
      await fetchStudents("room_id;", [roomIds]);
    }
  } else if (audienceType === "Specific Students") {
    const studentIds = targets?.studentIds || [];
    if (studentIds.length > 0) {
      await fetchStudents("id;", [studentIds]);
    }
  }

  return Array.from(recipientMap.values());
};

const getTargetOptions = async (searchStudent = "") => {
  const [hostelRows] = await db.run(operations.readInfo3, []);

  const [blockRows] = await db.run(operations.readRooms9, []);

  const [roomRows] = await db.run(operations.readRooms10, []);

  const cleanSearch = String(searchStudent || "").trim();
  const studentParams = [];
  let studentWhere = "";
  if (cleanSearch) {
    const like = `%${cleanSearch}%`;
    studentWhere = "search;";
    studentParams.push(like, like, like, like);
  }

  const [studentRows] = await db.run(operations.readStudents31, studentParams, { flags: studentWhere });

  return {
    hostels: hostelRows.map((h) => h.hostel).filter(Boolean),
    blocks: blockRows.map((b) => ({
      hostel_name: b.hostel_name || "",
      block_name: b.block_name,
    })),
    rooms: roomRows.map((r) => ({
      id: Number(r.id),
      hostel: r.hostel || "",
      block: r.block || "",
      room_no: r.room_no || "",
      status: r.status || "Available",
      occupied_beds: Number(r.occupied_beds || 0),
    })),
    students: studentRows.map((s) => ({
      id: Number(s.id),
      name: s.name || "",
      email: s.email || "",
      mobile: s.mobile || "",
      hostel: s.hostel || "",
      block: s.block || "",
      room_no: s.room_no || "",
    })),
  };
};

const publishAnnouncementInTx = async (conn, announcementId) => {
  const [annRows] = await conn.run(operations.readAnnouncements13, [announcementId]);

  if (annRows.length === 0) {
    return { error: "Announcement not found.", statusCode: 404 };
  }

  const ann = annRows[0];
  if (ann.status === "Published") {
    return { error: "Announcement is already published.", statusCode: 409 };
  }
  if (ann.status === "Archived" || ann.status === "Expired") {
    return {
      error: `Cannot publish an announcement in ${ann.status} state.`,
      statusCode: 400,
    };
  }

  const { targets } = await fetchTargetsFromDb(conn, announcementId);
  const recipients = await resolveEligibleRecipients(conn, ann.audience_type, targets);

  let recipientsCreated = 0;
  let emailJobsQueued = 0;
  const sendEmail = Number(ann.send_email) === 1;

  for (const rec of recipients) {
    const hasValidEmail = isValidEmailAddress(rec.recipient_email);
    const initialEmailStatus = !sendEmail ? "not_requested" : hasValidEmail ? "pending" : "skipped";

    const [insertRecResult] = await conn.run(operations.createAnnouncementRecipients1, [
      announcementId,
      rec.recipient_role,
      rec.recipient_id,
      rec.recipient_name,
      rec.recipient_email,
      rec.hostel_room_label,
      initialEmailStatus,
    ]);

    if (insertRecResult.affectedRows > 0) {
      recipientsCreated += 1;
      const recipientRowId = insertRecResult.insertId;

      if (sendEmail) {
        const idempotencyKey = `ann-${announcementId}-${rec.recipient_role}-${rec.recipient_id}`;
        const deliveryStatus = hasValidEmail ? "pending" : "skipped";
        const lastError = hasValidEmail ? null : "Recipient email missing or invalid.";

        const [jobRes] = await conn.run(operations.createAnnouncementEmailJobs1, [
          announcementId,
          recipientRowId,
          rec.recipient_role,
          rec.recipient_id,
          rec.recipient_email,
          idempotencyKey,
          deliveryStatus,
          lastError,
        ]);

        if (jobRes.affectedRows > 0 && hasValidEmail) {
          emailJobsQueued += 1;
        }
      }
    }
  }

  const nextStatus =
    ann.expires_at_utc && new Date(`${ann.expires_at_utc.replace(" ", "T")}Z`) <= new Date()
      ? "Expired"
      : "Published";

  await conn.run(operations.updateAnnouncements10, [nextStatus, announcementId]);

  return {
    status: nextStatus,
    recipientsCreated,
    emailJobsQueued,
    totalRecipients: recipients.length,
  };
};

const getRecipientFeed = async ({ recipientRole, userId }) => {
  const [rows] = await db.run(operations.readAnnouncementRecipients4, [recipientRole, Number(userId)]);

  return rows.map((row) => ({
    ...row,
    id: Number(row.id),
    is_read: Boolean(row.is_read),
    attachment_count: Number(row.attachment_count || 0),
  }));
};

const getRecipientUnreadCount = async ({ recipientRole, userId }) => {
  const [[row]] = await db.run(operations.readAnnouncementRecipients5, [recipientRole, Number(userId)]);

  return Number(row?.unreadCount || 0);
};

const getRecipientAnnouncementDetails = async ({ recipientRole, userId, announcementId, markRead = true }) => {
  const [rows] = await db.run(operations.readAnnouncementRecipients6, [
    recipientRole,
    Number(userId),
    Number(announcementId),
  ]);

  if (rows.length === 0) {
    return null;
  }

  const row = rows[0];
  if (markRead && !row.is_read) {
    await db.run(operations.updateAnnouncementRecipients5, [row.recipient_record_id]);
    const [[updated]] = await db.run(operations.readAnnouncementRecipients7, [row.recipient_record_id]);
    row.is_read = Boolean(updated?.is_read);
    row.read_at = updated?.read_at || null;
  } else {
    row.is_read = Boolean(row.is_read);
  }

  const [attachments] = await db.run(operations.readAnnouncementAttachments9, [Number(announcementId)]);

  return {
    ...row,
    id: Number(row.id),
    attachments: attachments.map((att) => ({
      ...att,
      id: Number(att.id),
      announcement_id: Number(att.announcement_id),
      file_size: Number(att.file_size || 0),
    })),
  };
};

const markRecipientAnnouncementRead = async ({ recipientRole, userId, announcementId }) => {
  const [rows] = await db.run(operations.readAnnouncementRecipients8, [
    recipientRole,
    Number(userId),
    Number(announcementId),
  ]);

  if (rows.length === 0) {
    return false;
  }

  await db.run(operations.updateAnnouncementRecipients6, [rows[0].id]);
  return true;
};

const markAllRecipientAnnouncementsRead = async ({ recipientRole, userId }) => {
  const [result] = await db.run(operations.updateAnnouncementRecipients7, [recipientRole, Number(userId)]);

  return Number(result.affectedRows || 0);
};

/**
 * Identify MongoDB errors caused by pending announcement schema migration.
 */
const isAnnouncementSchemaPendingError = (error) =>
  Boolean(error && (error.code === "ER_NO_SUCH_TABLE" || error.code === "ER_BAD_FIELD_ERROR"));

/**
 * Send a consistent HTTP 500 JSON error while surfacing pending schema migrations clearly.
 */
const sendAnnouncementErrorResponse = (res, error, fallbackMessage) => {
  const isSchemaPending = isAnnouncementSchemaPendingError(error);
  return res.status(500).json({
    success: false,
    code: isSchemaPending ? "MIGRATION_REQUIRED" : "SERVER_ERROR",
    message: isSchemaPending
      ? "Announcement collections are unavailable. Check MongoDB setup."
      : fallbackMessage,
  });
};

module.exports = {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  AUDIENCE_TYPES,
  ANNOUNCEMENT_STATUSES,

  toPlainTargets,
  validateAudienceAndTargets,
  replaceAnnouncementTargets,
  fetchTargetsFromDb,
  resolveEligibleRecipients,
  getTargetOptions,
  publishAnnouncementInTx,
  getRecipientFeed,
  getRecipientUnreadCount,
  getRecipientAnnouncementDetails,
  markRecipientAnnouncementRead,
  markAllRecipientAnnouncementsRead,
  isAnnouncementSchemaPendingError,
  sendAnnouncementErrorResponse,
};
