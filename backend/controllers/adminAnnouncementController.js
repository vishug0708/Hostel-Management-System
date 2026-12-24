const operations = require("../operations/adminAnnouncementController");
const fs = require("fs");
const db = require("../config/database");
const {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_PRIORITIES,
  AUDIENCE_TYPES,
  ANNOUNCEMENT_STATUSES,

  validateAudienceAndTargets,
  replaceAnnouncementTargets,
  fetchTargetsFromDb,
  resolveEligibleRecipients,
  getTargetOptions,
  publishAnnouncementInTx,
  sendAnnouncementErrorResponse,
} = require("../services/announcementService");
const {
  persistValidatedAttachment,
  resolveSafeAttachmentPath,
  deleteStoredAttachmentFile,
} = require("../middleware/announcementUploadMiddleware");
const { processPendingEmailJobs } = require("../services/announcementEmailService");
const { ensureFreshAnnouncementState, runSchedulerCycle } = require("../services/announcementScheduler");
const {
  sanitizePlainText,
  parseISTDateTimeInput,
  generateAnnouncementCode,
} = require("../utils/announcementCodeGenerator");

const parseJsonField = (value, fallback) => {
  if (value === undefined || value === null || value === "") return fallback;
  if (typeof value === "object") return value;
  try {
    return JSON.parse(String(value));
  } catch {
    return fallback;
  }
};

const parseRequestTargets = (body = {}) => {
  const parsedTargets = parseJsonField(body.targets, null);
  if (parsedTargets && typeof parsedTargets === "object") {
    return parsedTargets;
  }

  return {
    hostels: parseJsonField(body.hostels, []),
    blocks: parseJsonField(body.blocks, []),
    roomIds: parseJsonField(body.roomIds, []),
    studentIds: parseJsonField(body.studentIds, []),
  };
};

const parseBooleanFlag = (value) => {
  if (typeof value === "boolean") return value;
  const str = String(value ?? "")
    .trim()
    .toLowerCase();
  return str === "1" || str === "true" || str === "yes" || str === "on";
};

const getAnnouncements = async (req, res) => {
  try {
    await ensureFreshAnnouncementState();

    const search = String(req.query.search || "").trim();
    const category = String(req.query.category || "").trim();
    const status = String(req.query.status || "").trim();

    const clauses = ["notDeleted;"];
    const params = [];

    if (search) {
      const like = `%${search}%`;
      clauses.push("search;");
      params.push(like, like);
    }

    if (category && category !== "All") {
      if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: "Invalid category filter.",
        });
      }
      clauses.push("category;");
      params.push(category);
    }

    if (status && status !== "All") {
      if (!ANNOUNCEMENT_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status filter.",
        });
      }
      clauses.push("status;");
      params.push(status);
    }

    const [rows] = await db.run(operations.readAnnouncements1, params, { flags: clauses });

    const announcements = rows.map((row) => ({
      ...row,
      id: Number(row.id),
      send_email: Boolean(row.send_email),
      attachment_count: Number(row.attachment_count || 0),
      total_recipients: Number(row.total_recipients || 0),
      read_recipients: Number(row.read_recipients || 0),
    }));

    return res.status(200).json({
      success: true,
      announcements,
    });
  } catch (error) {
    console.error("Admin Get Announcements Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load announcements.");
  }
};

const getAnnouncementStats = async (req, res) => {
  try {
    await ensureFreshAnnouncementState();

    const [[row]] = await db.run(operations.readAnnouncements2, []);

    return res.status(200).json({
      success: true,
      stats: {
        totalAnnouncements: Number(row?.totalAnnouncements || 0),
        publishedCount: Number(row?.publishedCount || 0),
        scheduledCount: Number(row?.scheduledCount || 0),
        draftCount: Number(row?.draftCount || 0),
        expiredCount: Number(row?.expiredCount || 0),
        archivedCount: Number(row?.archivedCount || 0),
      },
    });
  } catch (error) {
    console.error("Admin Announcement Stats Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load announcement statistics.");
  }
};

const getTargets = async (req, res) => {
  try {
    const searchStudent = String(req.query.searchStudent || "").trim();
    const data = await getTargetOptions(searchStudent);

    return res.status(200).json({
      success: true,
      ...data,
    });
  } catch (error) {
    console.error("Get Announcement Targets Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load target options.");
  }
};

const estimateRecipients = async (req, res) => {
  try {
    const audienceType = String(req.body.audience_type || "").trim();
    const rawTargets = parseRequestTargets(req.body);
    const validation = await validateAudienceAndTargets(db, audienceType, rawTargets);

    if (validation.error) {
      return res.status(400).json({
        success: false,
        message: validation.error,
      });
    }

    const recipients = await resolveEligibleRecipients(db, audienceType, validation.targets);

    const emailEligibleCount = recipients.filter((r) =>
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.recipient_email || "").trim()),
    ).length;

    return res.status(200).json({
      success: true,
      totalRecipients: recipients.length,
      emailEligibleCount,
    });
  } catch (error) {
    console.error("Estimate Announcement Recipients Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to estimate recipient count.");
  }
};

const getAnnouncementById = async (req, res) => {
  try {
    await ensureFreshAnnouncementState();

    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement ID.",
      });
    }

    const [rows] = await db.run(operations.readAnnouncements3, [id]);

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Announcement not found.",
      });
    }

    const ann = rows[0];
    const { targets, details } = await fetchTargetsFromDb(db, id);

    const [attachments] = await db.run(operations.readAnnouncementAttachments1, [id]);

    const [[readStats]] = await db.run(operations.readAnnouncementRecipients1, [id]);

    const totalRecipients = Number(readStats?.totalRecipients || 0);
    const readCount = Number(readStats?.readCount || 0);
    const unreadCount = Number(readStats?.unreadCount || 0);
    const readPercentage = totalRecipients > 0 ? Math.round((readCount / totalRecipients) * 1000) / 10 : 0;

    const [[emailStats]] = await db.run(operations.readAnnouncementEmailJobs1, [id]);

    return res.status(200).json({
      success: true,
      announcement: {
        ...ann,
        id: Number(ann.id),
        send_email: Boolean(ann.send_email),
        targets,
        targetDetails: details,
        attachments: attachments.map((att) => ({
          ...att,
          id: Number(att.id),
          announcement_id: Number(att.announcement_id),
          file_size: Number(att.file_size || 0),
        })),
      },
      readSummary: {
        totalRecipients,
        readCount,
        unreadCount,
        readPercentage,
      },
      emailSummary: {
        totalJobs: Number(emailStats?.totalJobs || 0),
        sentCount: Number(emailStats?.sentCount || 0),
        pendingCount: Number(emailStats?.pendingCount || 0),
        failedCount: Number(emailStats?.failedCount || 0),
        skippedCount: Number(emailStats?.skippedCount || 0),
      },
    });
  } catch (error) {
    console.error("Admin Get Announcement By ID Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load announcement details.");
  }
};

const createAnnouncement = async (req, res) => {
  const savedFilePaths = [];
  let conn;

  try {
    const adminId = Number(req.user?.id || 0) || null;
    const title = sanitizePlainText(req.body.title);
    const description = sanitizePlainText(req.body.description);
    const category = String(req.body.category || "General").trim();
    const priority = String(req.body.priority || "Normal").trim();
    const audienceType = String(req.body.audience_type || "Everyone").trim();
    const action = String(req.body.action || "draft")
      .trim()
      .toLowerCase();
    const sendEmail = parseBooleanFlag(req.body.send_email) ? 1 : 0;

    if (!title || title.length > 200) {
      return res.status(400).json({
        success: false,
        message: title ? "Title must be 200 characters or fewer." : "Announcement title is required.",
      });
    }

    if (!description) {
      return res.status(400).json({
        success: false,
        message: "Announcement description is required.",
      });
    }

    if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement category.",
      });
    }

    if (!ANNOUNCEMENT_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement priority.",
      });
    }

    if (!["draft", "publish", "schedule"].includes(action)) {
      return res.status(400).json({
        success: false,
        message: "Invalid creation action.",
      });
    }

    let publishUtc = null;
    let publishDateObj = null;
    if (action === "schedule") {
      const parsedPublish = parseISTDateTimeInput(req.body.publish_date, req.body.publish_time);
      if (!parsedPublish || parsedPublish.error) {
        return res.status(400).json({
          success: false,
          message: parsedPublish?.error || "Publish date and time are required for scheduled announcements.",
        });
      }
      if (parsedPublish.date <= new Date()) {
        return res.status(400).json({
          success: false,
          message: "Scheduled publish date and time must be in the future.",
        });
      }
      publishUtc = parsedPublish.utcTimestamp;
      publishDateObj = parsedPublish.date;
    }

    let expiresUtc = null;
    if (req.body.expiry_date) {
      const parsedExpiry = parseISTDateTimeInput(req.body.expiry_date, req.body.expiry_time || "23:59");
      if (!parsedExpiry || parsedExpiry.error) {
        return res.status(400).json({
          success: false,
          message: parsedExpiry?.error || "Invalid expiry date or time.",
        });
      }
      const compareRef = publishDateObj || new Date();
      if (parsedExpiry.date <= compareRef) {
        return res.status(400).json({
          success: false,
          message: "Expiry date and time must be after the publish date and time.",
        });
      }
      expiresUtc = parsedExpiry.utcTimestamp;
    }

    const rawTargets = parseRequestTargets(req.body);
    const audienceValidation = await validateAudienceAndTargets(db, audienceType, rawTargets);
    if (audienceValidation.error) {
      return res.status(400).json({
        success: false,
        message: audienceValidation.error,
      });
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const persistedAttachments = [];
    for (const file of uploadedFiles) {
      const meta = await persistValidatedAttachment(file);
      savedFilePaths.push(meta.storage_path);
      persistedAttachments.push(meta);
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const announcementCode = await generateAnnouncementCode(conn);
    const initialStatus = action === "schedule" ? "Scheduled" : "Draft";
    const announcementDate =
      action === "schedule" && req.body.publish_date
        ? String(req.body.publish_date).trim()
        : new Intl.DateTimeFormat("en-CA", {
            timeZone: "Asia/Kolkata",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }).format(new Date());

    const [insertRes] = await conn.run(operations.createAnnouncements1, [
      announcementCode,
      title,
      description,
      description,
      category,
      priority,
      audienceType,
      initialStatus,
      adminId,
      announcementDate,
      publishUtc,
      expiresUtc,
      sendEmail,
      persistedAttachments[0]?.original_name || null,
    ]);

    const announcementId = Number(insertRes.insertId);
    await replaceAnnouncementTargets(conn, announcementId, audienceType, audienceValidation.targets);

    for (const att of persistedAttachments) {
      await conn.run(operations.createAnnouncementAttachments1, [
        announcementId,
        att.original_name,
        att.stored_name,
        att.storage_path,
        att.storage_provider,
        att.mime_type,
        att.file_size,
      ]);
    }

    let publishSummary = null;
    if (action === "publish") {
      publishSummary = await publishAnnouncementInTx(conn, announcementId);
      if (publishSummary.error) {
        throw new Error(publishSummary.error);
      }
    }

    await conn.commit();

    if (action === "publish" && sendEmail === 1 && publishSummary?.emailJobsQueued > 0) {
      setImmediate(() => {
        processPendingEmailJobs({ announcementId, batchSize: 100 }).catch((err) =>
          console.error("Async Announcement Email Error:", err.message),
        );
      });
    }

    const successMessage =
      action === "publish"
        ? "Announcement published successfully."
        : action === "schedule"
          ? "Announcement scheduled successfully."
          : "Announcement draft saved successfully.";

    return res.status(201).json({
      success: true,
      message: successMessage,
      announcement: {
        id: announcementId,
        announcement_code: announcementCode,
        status: publishSummary?.status || initialStatus,
      },
      publishSummary,
    });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback error
      }
    }
    for (const p of savedFilePaths) {
      await deleteStoredAttachmentFile(p);
    }
    console.error("Admin Create Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to save announcement.");
  } finally {
    if (conn) conn.release();
  }
};

const updateAnnouncement = async (req, res) => {
  const newlySavedFilePaths = [];
  const filesToDeleteAfterCommit = [];
  let conn;

  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid announcement ID.",
      });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [existingRows] = await conn.run(operations.readAnnouncements4, [id]);

    if (existingRows.length === 0) {
      await conn.rollback();
      return res.status(404).json({
        success: false,
        message: "Announcement not found.",
      });
    }

    const existing = existingRows[0];
    if (existing.status === "Archived" || existing.status === "Expired") {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: `Cannot edit an announcement that is ${existing.status}.`,
      });
    }

    const title = sanitizePlainText(req.body.title);
    const description = sanitizePlainText(req.body.description);
    const category = String(req.body.category || "General").trim();
    const priority = String(req.body.priority || "Normal").trim();

    if (!title || title.length > 200) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: title ? "Title must be 200 characters or fewer." : "Announcement title is required.",
      });
    }

    if (!description) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: "Announcement description is required.",
      });
    }

    if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid announcement category.",
      });
    }

    if (!ANNOUNCEMENT_PRIORITIES.includes(priority)) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: "Invalid announcement priority.",
      });
    }

    const isPublished = existing.status === "Published";
    const action = String(req.body.action || (isPublished ? "save" : "draft"))
      .trim()
      .toLowerCase();

    let publishUtc = undefined;
    let publishDateObj = null;
    if (!isPublished && action === "schedule") {
      const parsedPublish = parseISTDateTimeInput(req.body.publish_date, req.body.publish_time);
      if (!parsedPublish || parsedPublish.error) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: parsedPublish?.error || "Publish date and time are required.",
        });
      }
      if (parsedPublish.date <= new Date()) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: "Scheduled publish date and time must be in the future.",
        });
      }
      publishUtc = parsedPublish.utcTimestamp;
      publishDateObj = parsedPublish.date;
    }

    let expiresUtc = null;
    if (req.body.expiry_date) {
      const parsedExpiry = parseISTDateTimeInput(req.body.expiry_date, req.body.expiry_time || "23:59");
      if (!parsedExpiry || parsedExpiry.error) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: parsedExpiry?.error || "Invalid expiry date or time.",
        });
      }
      const compareRef = isPublished ? new Date() : publishDateObj || new Date();
      if (parsedExpiry.date <= compareRef) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: "Expiry date and time must be in the future.",
        });
      }
      expiresUtc = parsedExpiry.utcTimestamp;
    }

    let nextAudienceType = existing.audience_type;
    let validatedTargets = null;
    if (!isPublished) {
      nextAudienceType = String(req.body.audience_type || existing.audience_type).trim();
      const rawTargets = parseRequestTargets(req.body);
      const validation = await validateAudienceAndTargets(conn, nextAudienceType, rawTargets);
      if (validation.error) {
        await conn.rollback();
        return res.status(400).json({
          success: false,
          message: validation.error,
        });
      }
      validatedTargets = validation.targets;
    }

    const removeIds = parseJsonField(req.body.removeAttachmentIds, []);
    const cleanRemoveIds = Array.isArray(removeIds)
      ? [...new Set(removeIds.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))]
      : [];

    if (cleanRemoveIds.length > 0) {
      const [attRows] = await conn.run(operations.readAnnouncementAttachments2, [id, cleanRemoveIds]);
      for (const att of attRows) {
        filesToDeleteAfterCommit.push(att.storage_path);
      }
      await conn.run(operations.removeAnnouncementAttachments1, [id, cleanRemoveIds]);
    }

    const [[attCountRow]] = await conn.run(operations.readAnnouncementAttachments3, [id]);
    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    if (Number(attCountRow?.cnt || 0) + uploadedFiles.length > 5) {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: "A maximum of 5 attachments is allowed per announcement.",
      });
    }

    for (const file of uploadedFiles) {
      const meta = await persistValidatedAttachment(file);
      newlySavedFilePaths.push(meta.storage_path);
      await conn.run(operations.createAnnouncementAttachments2, [
        id,
        meta.original_name,
        meta.stored_name,
        meta.storage_path,
        meta.storage_provider,
        meta.mime_type,
        meta.file_size,
      ]);
    }

    const [[firstAtt]] = await conn.run(operations.readAnnouncementAttachments4, [id]);

    if (isPublished) {
      // Preserve recipient snapshot, announcement_code, read tracking & never resend emails on edit
      await conn.run(operations.updateAnnouncements1, [
        title,
        description,
        description,
        category,
        priority,
        expiresUtc,
        firstAtt?.original_name || null,
        id,
      ]);
    } else {
      const sendEmail =
        req.body.send_email !== undefined
          ? parseBooleanFlag(req.body.send_email)
            ? 1
            : 0
          : Number(existing.send_email);

      const nextStatus = action === "schedule" ? "Scheduled" : "Draft";
      const nextPublishAt = action === "schedule" ? publishUtc : null;

      await conn.run(operations.updateAnnouncements2, [
        title,
        description,
        description,
        category,
        priority,
        nextAudienceType,
        nextStatus,
        nextPublishAt,
        expiresUtc,
        sendEmail,
        firstAtt?.original_name || null,
        id,
      ]);

      await replaceAnnouncementTargets(conn, id, nextAudienceType, validatedTargets);
    }

    let publishSummary = null;
    if (!isPublished && action === "publish") {
      publishSummary = await publishAnnouncementInTx(conn, id);
      if (publishSummary.error) {
        await conn.rollback();
        for (const p of newlySavedFilePaths) {
          await deleteStoredAttachmentFile(p);
        }
        return res.status(publishSummary.statusCode || 400).json({
          success: false,
          message: publishSummary.error,
        });
      }
    }

    await conn.commit();

    for (const p of filesToDeleteAfterCommit) {
      await deleteStoredAttachmentFile(p);
    }

    const shouldSendEmailNow =
      !isPublished &&
      action === "publish" &&
      parseBooleanFlag(req.body.send_email ?? existing.send_email) &&
      publishSummary?.emailJobsQueued > 0;

    if (shouldSendEmailNow) {
      setImmediate(() => {
        processPendingEmailJobs({ announcementId: id, batchSize: 100 }).catch((err) =>
          console.error("Async Publish Email Error:", err.message),
        );
      });
    }

    return res.status(200).json({
      success: true,
      message: isPublished
        ? "Published announcement updated cleanly without resending emails or altering recipient records."
        : action === "publish"
          ? "Announcement updated and published successfully."
          : action === "schedule"
            ? "Announcement updated and scheduled successfully."
            : "Announcement draft updated successfully.",
    });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore rollback failure
      }
    }
    for (const p of newlySavedFilePaths) {
      await deleteStoredAttachmentFile(p);
    }
    console.error("Admin Update Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to update announcement.");
  } finally {
    if (conn) conn.release();
  }
};

const publishAnnouncement = async (req, res) => {
  let conn;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [[row]] = await conn.run(operations.readAnnouncements5, [id]);
    const result = await publishAnnouncementInTx(conn, id);

    if (result.error) {
      await conn.rollback();
      return res.status(result.statusCode || 400).json({
        success: false,
        message: result.error,
      });
    }

    await conn.commit();

    if (Number(row?.send_email) === 1 && result.emailJobsQueued > 0) {
      setImmediate(() => {
        processPendingEmailJobs({ announcementId: id, batchSize: 100 }).catch((err) =>
          console.error("Async Announcement Email Error:", err.message),
        );
      });
    }

    return res.status(200).json({
      success: true,
      message: "Announcement published successfully.",
      ...result,
    });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore
      }
    }
    console.error("Publish Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to publish announcement.");
  } finally {
    if (conn) conn.release();
  }
};

const scheduleAnnouncement = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const parsedPublish = parseISTDateTimeInput(req.body.publish_date, req.body.publish_time);
    if (!parsedPublish || parsedPublish.error) {
      return res.status(400).json({
        success: false,
        message: parsedPublish?.error || "Publish date and time are required.",
      });
    }
    if (parsedPublish.date <= new Date()) {
      return res.status(400).json({
        success: false,
        message: "Scheduled publish date and time must be in the future.",
      });
    }

    const [rows] = await db.run(operations.readAnnouncements6, [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Announcement not found." });
    }

    if (!["Draft", "Scheduled"].includes(rows[0].status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot schedule an announcement with status ${rows[0].status}.`,
      });
    }

    if (rows[0].expires_at_utc) {
      const expDate = new Date(`${rows[0].expires_at_utc.replace(" ", "T")}Z`);
      if (expDate <= parsedPublish.date) {
        return res.status(400).json({
          success: false,
          message: "Scheduled publish time must be before the announcement expiry time.",
        });
      }
    }

    await db.run(operations.updateAnnouncements3, [parsedPublish.utcTimestamp, id]);

    return res.status(200).json({
      success: true,
      message: "Announcement scheduled successfully.",
    });
  } catch (error) {
    console.error("Schedule Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to schedule announcement.");
  }
};

const cancelSchedule = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const [rows] = await db.run(operations.readAnnouncements7, [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Announcement not found." });
    }
    if (rows[0].status !== "Scheduled") {
      return res.status(400).json({
        success: false,
        message: "Only Scheduled announcements can have their schedule cancelled.",
      });
    }

    await db.run(operations.updateAnnouncements4, [id]);

    return res.status(200).json({
      success: true,
      message: "Scheduled publication cancelled. Announcement moved back to Draft.",
    });
  } catch (error) {
    console.error("Cancel Schedule Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to cancel scheduled announcement.");
  }
};

const archiveAnnouncement = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const [rows] = await db.run(operations.readAnnouncements8, [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Announcement not found." });
    }
    if (!["Published", "Expired"].includes(rows[0].status)) {
      return res.status(400).json({
        success: false,
        message: "Only Published or Expired announcements can be archived.",
      });
    }

    await db.run(operations.updateAnnouncements5, [id]);

    return res.status(200).json({
      success: true,
      message: "Announcement archived successfully.",
    });
  } catch (error) {
    console.error("Archive Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to archive announcement.");
  }
};

const deleteAnnouncement = async (req, res) => {
  let conn;
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    conn = await db.getConnection();
    await conn.beginTransaction();

    const [rows] = await conn.run(operations.readAnnouncements9, [id]);
    if (rows.length === 0) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: "Announcement not found." });
    }

    await conn.run(operations.updateAnnouncements6, [id]);

    // Cancel unsent queued/pending email jobs cleanly
    await conn.run(operations.updateAnnouncementEmailJobs1, [id]);
    await conn.run(operations.updateAnnouncementRecipients1, [id]);

    await conn.commit();

    return res.status(200).json({
      success: true,
      message: "Announcement removed from active feeds while preserving audit history.",
    });
  } catch (error) {
    if (conn) {
      try {
        await conn.rollback();
      } catch {
        // ignore
      }
    }
    console.error("Delete Announcement Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to delete announcement.");
  } finally {
    if (conn) conn.release();
  }
};

const getAnnouncementRecipients = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const search = String(req.query.search || "").trim();
    const readStatus = String(req.query.readStatus || "All")
      .trim()
      .toLowerCase();

    const clauses = ["announcement_id;"];
    const params = [id];

    if (readStatus === "read") {
      clauses.push("read;");
    } else if (readStatus === "unread") {
      clauses.push("unread;");
    }

    if (search) {
      const like = `%${search}%`;
      clauses.push("search_1246;");
      params.push(like, like, like);
    }

    const [rows] = await db.run(operations.readAnnouncementRecipients2, params, { flags: clauses });

    return res.status(200).json({
      success: true,
      recipients: rows.map((r) => ({
        ...r,
        id: Number(r.id),
        recipient_id: Number(r.recipient_id),
        is_read: Boolean(r.is_read),
        attempt_count: Number(r.attempt_count || 0),
      })),
    });
  } catch (error) {
    console.error("Get Announcement Recipients Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load announcement recipients.");
  }
};

const getAnnouncementReadStatus = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const [[stats]] = await db.run(operations.readAnnouncementRecipients3, [id]);

    const totalRecipients = Number(stats?.totalRecipients || 0);
    const readCount = Number(stats?.readCount || 0);
    const unreadCount = Number(stats?.unreadCount || 0);
    const readPercentage = totalRecipients > 0 ? Math.round((readCount / totalRecipients) * 1000) / 10 : 0;

    return res.status(200).json({
      success: true,
      readSummary: {
        totalRecipients,
        readCount,
        unreadCount,
        readPercentage,
      },
    });
  } catch (error) {
    console.error("Get Read Status Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load read tracking statistics.");
  }
};

const getAnnouncementEmailStatus = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, message: "Invalid announcement ID." });
    }

    const [[stats]] = await db.run(operations.readAnnouncementEmailJobs2, [id]);

    return res.status(200).json({
      success: true,
      emailSummary: {
        totalJobs: Number(stats?.totalJobs || 0),
        sentCount: Number(stats?.sentCount || 0),
        pendingCount: Number(stats?.pendingCount || 0),
        failedCount: Number(stats?.failedCount || 0),
        skippedCount: Number(stats?.skippedCount || 0),
      },
    });
  } catch (error) {
    console.error("Get Email Status Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load email delivery statistics.");
  }
};

const downloadAttachment = async (req, res) => {
  try {
    const announcementId = Number(req.params.id);
    const attachmentId = Number(req.params.attachmentId);
    if (!Number.isInteger(announcementId) || !Number.isInteger(attachmentId)) {
      return res.status(400).json({ success: false, message: "Invalid attachment request." });
    }

    const [rows] = await db.run(operations.readAnnouncementAttachments5, [attachmentId, announcementId]);

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const att = rows[0];
    const safePath = resolveSafeAttachmentPath(att.storage_path);
    if (!safePath || !fs.existsSync(safePath)) {
      return res.status(404).json({
        success: false,
        message: "Attachment file is unavailable on server storage.",
      });
    }

    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Type", att.mime_type || "application/octet-stream");
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(att.original_name)}"`);
    return res.sendFile(safePath);
  } catch (error) {
    console.error("Admin Download Attachment Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Failed to load attachment.");
  }
};

const runSchedulerEndpoint = async (req, res) => {
  try {
    const result = await runSchedulerCycle();
    return res.status(200).json({
      success: true,
      message: "Announcement scheduler cycle executed.",
      result,
    });
  } catch (error) {
    console.error("Run Scheduler Endpoint Error:", error);
    return sendAnnouncementErrorResponse(res, error, "Scheduler execution failed.");
  }
};

module.exports = {
  getAnnouncements,
  getAnnouncementStats,
  getTargets,
  estimateRecipients,
  getAnnouncementById,
  createAnnouncement,
  updateAnnouncement,
  publishAnnouncement,
  scheduleAnnouncement,
  cancelSchedule,
  archiveAnnouncement,
  deleteAnnouncement,
  getAnnouncementRecipients,
  getAnnouncementReadStatus,
  getAnnouncementEmailStatus,
  downloadAttachment,
  runSchedulerEndpoint,
};
