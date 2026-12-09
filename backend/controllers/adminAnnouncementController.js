const fs = require("fs");
const db = require("../config/database");
const {
    ANNOUNCEMENT_CATEGORIES,
    ANNOUNCEMENT_PRIORITIES,
    AUDIENCE_TYPES,
    ANNOUNCEMENT_STATUSES,
    formatDateTimeUtcSelect,
    validateAudienceAndTargets,
    replaceAnnouncementTargets,
    fetchTargetsFromDb,
    resolveEligibleRecipients,
    getTargetOptions,
    publishAnnouncementInTx
} = require("../services/announcementService");
const {
    persistValidatedAttachment,
    resolveSafeAttachmentPath,
    deleteStoredAttachmentFile
} = require("../middleware/announcementUploadMiddleware");
const { processPendingEmailJobs } = require("../services/announcementEmailService");
const { ensureFreshAnnouncementState, runSchedulerCycle } = require("../services/announcementScheduler");
const {
    sanitizePlainText,
    parseISTDateTimeInput,
    generateAnnouncementCode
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
        studentIds: parseJsonField(body.studentIds, [])
    };
};

const parseBooleanFlag = (value) => {
    if (typeof value === "boolean") return value;
    const str = String(value ?? "").trim().toLowerCase();
    return str === "1" || str === "true" || str === "yes" || str === "on";
};

const getAnnouncements = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();

        const search = String(req.query.search || "").trim();
        const category = String(req.query.category || "").trim();
        const status = String(req.query.status || "").trim();

        const clauses = ["a.deleted_at IS NULL"];
        const params = [];

        if (search) {
            const like = `%${search}%`;
            clauses.push("(a.title LIKE ? OR a.announcement_code LIKE ?)");
            params.push(like, like);
        }

        if (category && category !== "All") {
            if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid category filter."
                });
            }
            clauses.push("a.category = ?");
            params.push(category);
        }

        if (status && status !== "All") {
            if (!ANNOUNCEMENT_STATUSES.includes(status)) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid status filter."
                });
            }
            clauses.push("a.status = ?");
            params.push(status);
        }

        const [rows] = await db.query(
            `SELECT
                a.id,
                a.announcement_code,
                a.title,
                COALESCE(a.description, a.message) AS description,
                a.category,
                a.priority,
                a.audience_type,
                a.status,
                a.send_email,
                ${formatDateTimeUtcSelect("a.publish_at", "publish_at")},
                ${formatDateTimeUtcSelect("a.published_at", "published_at")},
                ${formatDateTimeUtcSelect("a.expires_at", "expires_at")},
                ${formatDateTimeUtcSelect("a.created_at", "created_at")},
                ${formatDateTimeUtcSelect("a.updated_at", "updated_at")},
                adm.name AS created_by_name,
                (SELECT COUNT(*) FROM announcement_attachments att WHERE att.announcement_id = a.id) AS attachment_count,
                (SELECT COUNT(*) FROM announcement_recipients ar WHERE ar.announcement_id = a.id) AS total_recipients,
                (SELECT COUNT(*) FROM announcement_recipients ar WHERE ar.announcement_id = a.id AND ar.is_read = 1) AS read_recipients
            FROM announcements a
            LEFT JOIN admins adm ON adm.id = a.created_by
            WHERE ${clauses.join(" AND ")}
            ORDER BY
                COALESCE(a.published_at, a.publish_at, a.created_at) DESC,
                a.id DESC`,
            params
        );

        const announcements = rows.map((row) => ({
            ...row,
            id: Number(row.id),
            send_email: Boolean(row.send_email),
            attachment_count: Number(row.attachment_count || 0),
            total_recipients: Number(row.total_recipients || 0),
            read_recipients: Number(row.read_recipients || 0)
        }));

        return res.status(200).json({
            success: true,
            announcements
        });
    } catch (error) {
        console.error("Admin Get Announcements Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcements."
        });
    }
};

const getAnnouncementStats = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();

        const [[row]] = await db.query(
            `SELECT
                COUNT(*) AS totalAnnouncements,
                COALESCE(SUM(CASE WHEN status = 'Published' THEN 1 ELSE 0 END), 0) AS publishedCount,
                COALESCE(SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END), 0) AS scheduledCount,
                COALESCE(SUM(CASE WHEN status = 'Draft' THEN 1 ELSE 0 END), 0) AS draftCount,
                COALESCE(SUM(CASE WHEN status = 'Expired' THEN 1 ELSE 0 END), 0) AS expiredCount,
                COALESCE(SUM(CASE WHEN status = 'Archived' THEN 1 ELSE 0 END), 0) AS archivedCount
            FROM announcements
            WHERE deleted_at IS NULL`
        );

        return res.status(200).json({
            success: true,
            stats: {
                totalAnnouncements: Number(row?.totalAnnouncements || 0),
                publishedCount: Number(row?.publishedCount || 0),
                scheduledCount: Number(row?.scheduledCount || 0),
                draftCount: Number(row?.draftCount || 0),
                expiredCount: Number(row?.expiredCount || 0),
                archivedCount: Number(row?.archivedCount || 0)
            }
        });
    } catch (error) {
        console.error("Admin Announcement Stats Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcement statistics."
        });
    }
};

const getTargets = async (req, res) => {
    try {
        const searchStudent = String(req.query.searchStudent || "").trim();
        const data = await getTargetOptions(searchStudent);

        return res.status(200).json({
            success: true,
            ...data
        });
    } catch (error) {
        console.error("Get Announcement Targets Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load target options."
        });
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
                message: validation.error
            });
        }

        const recipients = await resolveEligibleRecipients(
            db,
            audienceType,
            validation.targets
        );

        const emailEligibleCount = recipients.filter((r) =>
            /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(r.recipient_email || "").trim())
        ).length;

        return res.status(200).json({
            success: true,
            totalRecipients: recipients.length,
            emailEligibleCount
        });
    } catch (error) {
        console.error("Estimate Announcement Recipients Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to estimate recipient count."
        });
    }
};

const getAnnouncementById = async (req, res) => {
    try {
        await ensureFreshAnnouncementState();

        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement ID."
            });
        }

        const [rows] = await db.query(
            `SELECT
                a.id,
                a.announcement_code,
                a.title,
                COALESCE(a.description, a.message) AS description,
                a.category,
                a.priority,
                a.audience_type,
                a.status,
                a.created_by,
                a.send_email,
                ${formatDateTimeUtcSelect("a.publish_at", "publish_at")},
                ${formatDateTimeUtcSelect("a.published_at", "published_at")},
                ${formatDateTimeUtcSelect("a.expires_at", "expires_at")},
                ${formatDateTimeUtcSelect("a.created_at", "created_at")},
                ${formatDateTimeUtcSelect("a.updated_at", "updated_at")},
                adm.name AS created_by_name,
                adm.email AS created_by_email
            FROM announcements a
            LEFT JOIN admins adm ON adm.id = a.created_by
            WHERE a.id = ? AND a.deleted_at IS NULL
            LIMIT 1`,
            [id]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Announcement not found."
            });
        }

        const ann = rows[0];
        const { targets, details } = await fetchTargetsFromDb(db, id);

        const [attachments] = await db.query(
            `SELECT
                id,
                announcement_id,
                original_name,
                mime_type,
                file_size,
                storage_provider,
                ${formatDateTimeUtcSelect("uploaded_at", "uploaded_at")}
            FROM announcement_attachments
            WHERE announcement_id = ?
            ORDER BY id ASC`,
            [id]
        );

        const [[readStats]] = await db.query(
            `SELECT
                COUNT(*) AS totalRecipients,
                COALESCE(SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END), 0) AS readCount,
                COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unreadCount
            FROM announcement_recipients
            WHERE announcement_id = ?`,
            [id]
        );

        const totalRecipients = Number(readStats?.totalRecipients || 0);
        const readCount = Number(readStats?.readCount || 0);
        const unreadCount = Number(readStats?.unreadCount || 0);
        const readPercentage =
            totalRecipients > 0
                ? Math.round((readCount / totalRecipients) * 1000) / 10
                : 0;

        const [[emailStats]] = await db.query(
            `SELECT
                COUNT(*) AS totalJobs,
                COALESCE(SUM(CASE WHEN delivery_status = 'sent' THEN 1 ELSE 0 END), 0) AS sentCount,
                COALESCE(SUM(CASE WHEN delivery_status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS pendingCount,
                COALESCE(SUM(CASE WHEN delivery_status = 'failed' THEN 1 ELSE 0 END), 0) AS failedCount,
                COALESCE(SUM(CASE WHEN delivery_status = 'skipped' THEN 1 ELSE 0 END), 0) AS skippedCount
            FROM announcement_email_jobs
            WHERE announcement_id = ?`,
            [id]
        );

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
                    file_size: Number(att.file_size || 0)
                }))
            },
            readSummary: {
                totalRecipients,
                readCount,
                unreadCount,
                readPercentage
            },
            emailSummary: {
                totalJobs: Number(emailStats?.totalJobs || 0),
                sentCount: Number(emailStats?.sentCount || 0),
                pendingCount: Number(emailStats?.pendingCount || 0),
                failedCount: Number(emailStats?.failedCount || 0),
                skippedCount: Number(emailStats?.skippedCount || 0)
            }
        });
    } catch (error) {
        console.error("Admin Get Announcement By ID Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcement details."
        });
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
        const action = String(req.body.action || "draft").trim().toLowerCase();
        const sendEmail = parseBooleanFlag(req.body.send_email) ? 1 : 0;

        if (!title || title.length > 200) {
            return res.status(400).json({
                success: false,
                message: title
                    ? "Title must be 200 characters or fewer."
                    : "Announcement title is required."
            });
        }

        if (!description) {
            return res.status(400).json({
                success: false,
                message: "Announcement description is required."
            });
        }

        if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement category."
            });
        }

        if (!ANNOUNCEMENT_PRIORITIES.includes(priority)) {
            return res.status(400).json({
                success: false,
                message: "Invalid announcement priority."
            });
        }

        if (!["draft", "publish", "schedule"].includes(action)) {
            return res.status(400).json({
                success: false,
                message: "Invalid creation action."
            });
        }

        let publishUtc = null;
        let publishDateObj = null;
        if (action === "schedule") {
            const parsedPublish = parseISTDateTimeInput(
                req.body.publish_date,
                req.body.publish_time
            );
            if (!parsedPublish || parsedPublish.error) {
                return res.status(400).json({
                    success: false,
                    message: parsedPublish?.error || "Publish date and time are required for scheduled announcements."
                });
            }
            if (parsedPublish.date <= new Date()) {
                return res.status(400).json({
                    success: false,
                    message: "Scheduled publish date and time must be in the future."
                });
            }
            publishUtc = parsedPublish.mysqlUtc;
            publishDateObj = parsedPublish.date;
        }

        let expiresUtc = null;
        if (req.body.expiry_date) {
            const parsedExpiry = parseISTDateTimeInput(
                req.body.expiry_date,
                req.body.expiry_time || "23:59"
            );
            if (!parsedExpiry || parsedExpiry.error) {
                return res.status(400).json({
                    success: false,
                    message: parsedExpiry?.error || "Invalid expiry date or time."
                });
            }
            const compareRef = publishDateObj || new Date();
            if (parsedExpiry.date <= compareRef) {
                return res.status(400).json({
                    success: false,
                    message: "Expiry date and time must be after the publish date and time."
                });
            }
            expiresUtc = parsedExpiry.mysqlUtc;
        }

        const rawTargets = parseRequestTargets(req.body);
        const audienceValidation = await validateAudienceAndTargets(db, audienceType, rawTargets);
        if (audienceValidation.error) {
            return res.status(400).json({
                success: false,
                message: audienceValidation.error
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
                    day: "2-digit"
                }).format(new Date());

        const [insertRes] = await conn.query(
            `INSERT INTO announcements
            (
                announcement_code,
                title,
                message,
                description,
                category,
                priority,
                audience_type,
                status,
                created_by,
                announcement_date,
                publish_at,
                expires_at,
                send_email,
                attachment
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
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
                persistedAttachments[0]?.original_name || null
            ]
        );

        const announcementId = Number(insertRes.insertId);
        await replaceAnnouncementTargets(
            conn,
            announcementId,
            audienceType,
            audienceValidation.targets
        );

        for (const att of persistedAttachments) {
            await conn.query(
                `INSERT INTO announcement_attachments
                (
                    announcement_id,
                    original_name,
                    stored_name,
                    storage_path,
                    storage_provider,
                    mime_type,
                    file_size
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    announcementId,
                    att.original_name,
                    att.stored_name,
                    att.storage_path,
                    att.storage_provider,
                    att.mime_type,
                    att.file_size
                ]
            );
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
                    console.error("Async Announcement Email Error:", err.message)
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
                status: publishSummary?.status || initialStatus
            },
            publishSummary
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
        return res.status(500).json({
            success: false,
            message: "Failed to save announcement."
        });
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
                message: "Invalid announcement ID."
            });
        }

        conn = await db.getConnection();
        await conn.beginTransaction();

        const [existingRows] = await conn.query(
            `SELECT
                id,
                announcement_code,
                status,
                audience_type,
                send_email,
                DATE_FORMAT(published_at, '%Y-%m-%dT%H:%i:%sZ') AS published_at
             FROM announcements
             WHERE id = ? AND deleted_at IS NULL
             FOR UPDATE`,
            [id]
        );

        if (existingRows.length === 0) {
            await conn.rollback();
            return res.status(404).json({
                success: false,
                message: "Announcement not found."
            });
        }

        const existing = existingRows[0];
        if (existing.status === "Archived" || existing.status === "Expired") {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: `Cannot edit an announcement that is ${existing.status}.`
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
                message: title
                    ? "Title must be 200 characters or fewer."
                    : "Announcement title is required."
            });
        }

        if (!description) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Announcement description is required."
            });
        }

        if (!ANNOUNCEMENT_CATEGORIES.includes(category)) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Invalid announcement category."
            });
        }

        if (!ANNOUNCEMENT_PRIORITIES.includes(priority)) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "Invalid announcement priority."
            });
        }

        const isPublished = existing.status === "Published";
        const action = String(req.body.action || (isPublished ? "save" : "draft")).trim().toLowerCase();

        let publishUtc = undefined;
        let publishDateObj = null;
        if (!isPublished && action === "schedule") {
            const parsedPublish = parseISTDateTimeInput(
                req.body.publish_date,
                req.body.publish_time
            );
            if (!parsedPublish || parsedPublish.error) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: parsedPublish?.error || "Publish date and time are required."
                });
            }
            if (parsedPublish.date <= new Date()) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Scheduled publish date and time must be in the future."
                });
            }
            publishUtc = parsedPublish.mysqlUtc;
            publishDateObj = parsedPublish.date;
        }

        let expiresUtc = null;
        if (req.body.expiry_date) {
            const parsedExpiry = parseISTDateTimeInput(
                req.body.expiry_date,
                req.body.expiry_time || "23:59"
            );
            if (!parsedExpiry || parsedExpiry.error) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: parsedExpiry?.error || "Invalid expiry date or time."
                });
            }
            const compareRef = isPublished
                ? new Date()
                : publishDateObj || new Date();
            if (parsedExpiry.date <= compareRef) {
                await conn.rollback();
                return res.status(400).json({
                    success: false,
                    message: "Expiry date and time must be in the future."
                });
            }
            expiresUtc = parsedExpiry.mysqlUtc;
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
                    message: validation.error
                });
            }
            validatedTargets = validation.targets;
        }

        const removeIds = parseJsonField(req.body.removeAttachmentIds, []);
        const cleanRemoveIds = Array.isArray(removeIds)
            ? [...new Set(removeIds.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))]
            : [];

        if (cleanRemoveIds.length > 0) {
            const [attRows] = await conn.query(
                `SELECT id, storage_path FROM announcement_attachments
                 WHERE announcement_id = ? AND id IN (?)`,
                [id, cleanRemoveIds]
            );
            for (const att of attRows) {
                filesToDeleteAfterCommit.push(att.storage_path);
            }
            await conn.query(
                `DELETE FROM announcement_attachments WHERE announcement_id = ? AND id IN (?)`,
                [id, cleanRemoveIds]
            );
        }

        const [[attCountRow]] = await conn.query(
            `SELECT COUNT(*) AS cnt FROM announcement_attachments WHERE announcement_id = ?`,
            [id]
        );
        const uploadedFiles = Array.isArray(req.files) ? req.files : [];
        if (Number(attCountRow?.cnt || 0) + uploadedFiles.length > 5) {
            await conn.rollback();
            return res.status(400).json({
                success: false,
                message: "A maximum of 5 attachments is allowed per announcement."
            });
        }

        for (const file of uploadedFiles) {
            const meta = await persistValidatedAttachment(file);
            newlySavedFilePaths.push(meta.storage_path);
            await conn.query(
                `INSERT INTO announcement_attachments
                (
                    announcement_id,
                    original_name,
                    stored_name,
                    storage_path,
                    storage_provider,
                    mime_type,
                    file_size
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    id,
                    meta.original_name,
                    meta.stored_name,
                    meta.storage_path,
                    meta.storage_provider,
                    meta.mime_type,
                    meta.file_size
                ]
            );
        }

        const [[firstAtt]] = await conn.query(
            `SELECT original_name FROM announcement_attachments WHERE announcement_id = ? ORDER BY id ASC LIMIT 1`,
            [id]
        );

        if (isPublished) {
            // Preserve recipient snapshot, announcement_code, read tracking & never resend emails on edit
            await conn.query(
                `UPDATE announcements
                 SET title = ?,
                     message = ?,
                     description = ?,
                     category = ?,
                     priority = ?,
                     expires_at = ?,
                     attachment = ?
                 WHERE id = ?`,
                [
                    title,
                    description,
                    description,
                    category,
                    priority,
                    expiresUtc,
                    firstAtt?.original_name || null,
                    id
                ]
            );
        } else {
            const sendEmail =
                req.body.send_email !== undefined
                    ? (parseBooleanFlag(req.body.send_email) ? 1 : 0)
                    : Number(existing.send_email);

            const nextStatus = action === "schedule" ? "Scheduled" : "Draft";
            const nextPublishAt = action === "schedule" ? publishUtc : null;

            await conn.query(
                `UPDATE announcements
                 SET title = ?,
                     message = ?,
                     description = ?,
                     category = ?,
                     priority = ?,
                     audience_type = ?,
                     status = ?,
                     publish_at = ?,
                     expires_at = ?,
                     send_email = ?,
                     attachment = ?
                 WHERE id = ?`,
                [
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
                    id
                ]
            );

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
                    message: publishSummary.error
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
                    console.error("Async Publish Email Error:", err.message)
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
                        : "Announcement draft updated successfully."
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
        return res.status(500).json({
            success: false,
            message: "Failed to update announcement."
        });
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

        const [[row]] = await conn.query(
            `SELECT send_email FROM announcements WHERE id = ? AND deleted_at IS NULL`,
            [id]
        );
        const result = await publishAnnouncementInTx(conn, id);

        if (result.error) {
            await conn.rollback();
            return res.status(result.statusCode || 400).json({
                success: false,
                message: result.error
            });
        }

        await conn.commit();

        if (Number(row?.send_email) === 1 && result.emailJobsQueued > 0) {
            setImmediate(() => {
                processPendingEmailJobs({ announcementId: id, batchSize: 100 }).catch((err) =>
                    console.error("Async Announcement Email Error:", err.message)
                );
            });
        }

        return res.status(200).json({
            success: true,
            message: "Announcement published successfully.",
            ...result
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
        return res.status(500).json({
            success: false,
            message: "Failed to publish announcement."
        });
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

        const parsedPublish = parseISTDateTimeInput(
            req.body.publish_date,
            req.body.publish_time
        );
        if (!parsedPublish || parsedPublish.error) {
            return res.status(400).json({
                success: false,
                message: parsedPublish?.error || "Publish date and time are required."
            });
        }
        if (parsedPublish.date <= new Date()) {
            return res.status(400).json({
                success: false,
                message: "Scheduled publish date and time must be in the future."
            });
        }

        const [rows] = await db.query(
            `SELECT id, status, DATE_FORMAT(expires_at, '%Y-%m-%d %H:%i:%s') AS expires_at_utc
             FROM announcements WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Announcement not found." });
        }

        if (!["Draft", "Scheduled"].includes(rows[0].status)) {
            return res.status(400).json({
                success: false,
                message: `Cannot schedule an announcement with status ${rows[0].status}.`
            });
        }

        if (rows[0].expires_at_utc) {
            const expDate = new Date(`${rows[0].expires_at_utc.replace(" ", "T")}Z`);
            if (expDate <= parsedPublish.date) {
                return res.status(400).json({
                    success: false,
                    message: "Scheduled publish time must be before the announcement expiry time."
                });
            }
        }

        await db.query(
            `UPDATE announcements
             SET status = 'Scheduled',
                 publish_at = ?,
                 scheduler_claim_token = NULL
             WHERE id = ?`,
            [parsedPublish.mysqlUtc, id]
        );

        return res.status(200).json({
            success: true,
            message: "Announcement scheduled successfully."
        });
    } catch (error) {
        console.error("Schedule Announcement Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to schedule announcement."
        });
    }
};

const cancelSchedule = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID." });
        }

        const [rows] = await db.query(
            `SELECT status FROM announcements WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Announcement not found." });
        }
        if (rows[0].status !== "Scheduled") {
            return res.status(400).json({
                success: false,
                message: "Only Scheduled announcements can have their schedule cancelled."
            });
        }

        await db.query(
            `UPDATE announcements
             SET status = 'Draft',
                 publish_at = NULL,
                 scheduler_claim_token = NULL
             WHERE id = ?`,
            [id]
        );

        return res.status(200).json({
            success: true,
            message: "Scheduled publication cancelled. Announcement moved back to Draft."
        });
    } catch (error) {
        console.error("Cancel Schedule Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to cancel scheduled announcement."
        });
    }
};

const archiveAnnouncement = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID." });
        }

        const [rows] = await db.query(
            `SELECT status FROM announcements WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
            [id]
        );
        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Announcement not found." });
        }
        if (!["Published", "Expired"].includes(rows[0].status)) {
            return res.status(400).json({
                success: false,
                message: "Only Published or Expired announcements can be archived."
            });
        }

        await db.query(
            `UPDATE announcements SET status = 'Archived' WHERE id = ?`,
            [id]
        );

        return res.status(200).json({
            success: true,
            message: "Announcement archived successfully."
        });
    } catch (error) {
        console.error("Archive Announcement Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to archive announcement."
        });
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

        const [rows] = await conn.query(
            `SELECT id, status FROM announcements WHERE id = ? AND deleted_at IS NULL FOR UPDATE`,
            [id]
        );
        if (rows.length === 0) {
            await conn.rollback();
            return res.status(404).json({ success: false, message: "Announcement not found." });
        }

        await conn.query(
            `UPDATE announcements
             SET deleted_at = UTC_TIMESTAMP(),
                 scheduler_claim_token = NULL
             WHERE id = ?`,
            [id]
        );

        // Cancel unsent queued/pending email jobs cleanly
        await conn.query(
            `UPDATE announcement_email_jobs
             SET delivery_status = 'skipped',
                 next_retry_at = NULL,
                 last_error = 'Cancelled because announcement was deleted.'
             WHERE announcement_id = ?
               AND delivery_status IN ('pending', 'failed')`,
            [id]
        );
        await conn.query(
            `UPDATE announcement_recipients
             SET email_status = 'skipped'
             WHERE announcement_id = ?
               AND email_status = 'pending'`,
            [id]
        );

        await conn.commit();

        return res.status(200).json({
            success: true,
            message: "Announcement removed from active feeds while preserving audit history."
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
        return res.status(500).json({
            success: false,
            message: "Failed to delete announcement."
        });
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
        const readStatus = String(req.query.readStatus || "All").trim().toLowerCase();

        const clauses = ["ar.announcement_id = ?"];
        const params = [id];

        if (readStatus === "read") {
            clauses.push("ar.is_read = 1");
        } else if (readStatus === "unread") {
            clauses.push("ar.is_read = 0");
        }

        if (search) {
            const like = `%${search}%`;
            clauses.push("(ar.recipient_name LIKE ? OR ar.recipient_email LIKE ? OR ar.hostel_room_label LIKE ?)");
            params.push(like, like, like);
        }

        const [rows] = await db.query(
            `SELECT
                ar.id,
                ar.recipient_role,
                ar.recipient_id,
                ar.recipient_name,
                ar.recipient_email,
                ar.hostel_room_label,
                ar.is_read,
                ${formatDateTimeUtcSelect("ar.read_at", "read_at")},
                ar.email_status,
                ${formatDateTimeUtcSelect("ar.email_sent_at", "email_sent_at")},
                j.delivery_status AS job_status,
                j.attempt_count,
                j.provider_message_id,
                j.last_error
            FROM announcement_recipients ar
            LEFT JOIN announcement_email_jobs j
                ON j.announcement_recipient_id = ar.id
            WHERE ${clauses.join(" AND ")}
            ORDER BY ar.is_read DESC, ar.recipient_role ASC, ar.recipient_name ASC`,
            params
        );

        return res.status(200).json({
            success: true,
            recipients: rows.map((r) => ({
                ...r,
                id: Number(r.id),
                recipient_id: Number(r.recipient_id),
                is_read: Boolean(r.is_read),
                attempt_count: Number(r.attempt_count || 0)
            }))
        });
    } catch (error) {
        console.error("Get Announcement Recipients Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load announcement recipients."
        });
    }
};

const getAnnouncementReadStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID." });
        }

        const [[stats]] = await db.query(
            `SELECT
                COUNT(*) AS totalRecipients,
                COALESCE(SUM(CASE WHEN is_read = 1 THEN 1 ELSE 0 END), 0) AS readCount,
                COALESCE(SUM(CASE WHEN is_read = 0 THEN 1 ELSE 0 END), 0) AS unreadCount
            FROM announcement_recipients
            WHERE announcement_id = ?`,
            [id]
        );

        const totalRecipients = Number(stats?.totalRecipients || 0);
        const readCount = Number(stats?.readCount || 0);
        const unreadCount = Number(stats?.unreadCount || 0);
        const readPercentage =
            totalRecipients > 0
                ? Math.round((readCount / totalRecipients) * 1000) / 10
                : 0;

        return res.status(200).json({
            success: true,
            readSummary: {
                totalRecipients,
                readCount,
                unreadCount,
                readPercentage
            }
        });
    } catch (error) {
        console.error("Get Read Status Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load read tracking statistics."
        });
    }
};

const getAnnouncementEmailStatus = async (req, res) => {
    try {
        const id = Number(req.params.id);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Invalid announcement ID." });
        }

        const [[stats]] = await db.query(
            `SELECT
                COUNT(*) AS totalJobs,
                COALESCE(SUM(CASE WHEN delivery_status = 'sent' THEN 1 ELSE 0 END), 0) AS sentCount,
                COALESCE(SUM(CASE WHEN delivery_status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS pendingCount,
                COALESCE(SUM(CASE WHEN delivery_status = 'failed' THEN 1 ELSE 0 END), 0) AS failedCount,
                COALESCE(SUM(CASE WHEN delivery_status = 'skipped' THEN 1 ELSE 0 END), 0) AS skippedCount
            FROM announcement_email_jobs
            WHERE announcement_id = ?`,
            [id]
        );

        return res.status(200).json({
            success: true,
            emailSummary: {
                totalJobs: Number(stats?.totalJobs || 0),
                sentCount: Number(stats?.sentCount || 0),
                pendingCount: Number(stats?.pendingCount || 0),
                failedCount: Number(stats?.failedCount || 0),
                skippedCount: Number(stats?.skippedCount || 0)
            }
        });
    } catch (error) {
        console.error("Get Email Status Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load email delivery statistics."
        });
    }
};

const downloadAttachment = async (req, res) => {
    try {
        const announcementId = Number(req.params.id);
        const attachmentId = Number(req.params.attachmentId);
        if (!Number.isInteger(announcementId) || !Number.isInteger(attachmentId)) {
            return res.status(400).json({ success: false, message: "Invalid attachment request." });
        }

        const [rows] = await db.query(
            `SELECT att.id, att.original_name, att.storage_path, att.mime_type
             FROM announcement_attachments att
             INNER JOIN announcements a ON a.id = att.announcement_id
             WHERE att.id = ? AND att.announcement_id = ? AND a.deleted_at IS NULL
             LIMIT 1`,
            [attachmentId, announcementId]
        );

        if (rows.length === 0) {
            return res.status(404).json({ success: false, message: "Attachment not found." });
        }

        const att = rows[0];
        const safePath = resolveSafeAttachmentPath(att.storage_path);
        if (!safePath || !fs.existsSync(safePath)) {
            return res.status(404).json({
                success: false,
                message: "Attachment file is unavailable on server storage."
            });
        }

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Type", att.mime_type || "application/octet-stream");
        res.setHeader(
            "Content-Disposition",
            `inline; filename="${encodeURIComponent(att.original_name)}"`
        );
        return res.sendFile(safePath);
    } catch (error) {
        console.error("Admin Download Attachment Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load attachment."
        });
    }
};

const runSchedulerEndpoint = async (req, res) => {
    try {
        const result = await runSchedulerCycle();
        return res.status(200).json({
            success: true,
            message: "Announcement scheduler cycle executed.",
            result
        });
    } catch (error) {
        console.error("Run Scheduler Endpoint Error:", error);
        return res.status(500).json({
            success: false,
            message: "Scheduler execution failed."
        });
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
    runSchedulerEndpoint
};
