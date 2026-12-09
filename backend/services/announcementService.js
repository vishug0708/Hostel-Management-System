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
    "Holidays"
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
    "Specific Students"
];

const ANNOUNCEMENT_STATUSES = [
    "Draft",
    "Scheduled",
    "Published",
    "Expired",
    "Archived"
];

const formatDateTimeUtcSelect = (col, alias = col) => {
    return `CASE WHEN ${col} IS NOT NULL THEN DATE_FORMAT(${col}, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS ${alias}`;
};

const toPlainTargets = (rawTargets = {}) => {
    const hostels = Array.isArray(rawTargets.hostels)
        ? [...new Set(rawTargets.hostels.map((h) => String(h || "").trim()).filter(Boolean))]
        : [];

    const blocks = Array.isArray(rawTargets.blocks)
        ? rawTargets.blocks
            .map((b) => ({
                hostel_name: String(b?.hostel_name || b?.hostel || "").trim(),
                block_name: String(b?.block_name || b?.block || "").trim()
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
        studentIds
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
        const [roomsFound] = await conn.query(
            `SELECT id, hostel, block, room_no FROM rooms WHERE id IN (?)`,
            [targets.roomIds]
        );
        if (roomsFound.length !== targets.roomIds.length) {
            return { error: "One or more selected rooms do not exist." };
        }
        targets.resolvedRooms = roomsFound;
    }

    if (audienceType === "Specific Students") {
        if (targets.studentIds.length === 0) {
            return { error: "Please select at least one student." };
        }
        const [studentsFound] = await conn.query(
            `SELECT id FROM students WHERE id IN (?)`,
            [targets.studentIds]
        );
        if (studentsFound.length !== targets.studentIds.length) {
            return { error: "One or more selected students do not exist." };
        }
    }

    return { targets };
};

const replaceAnnouncementTargets = async (conn, announcementId, audienceType, targets) => {
    await conn.query(
        "DELETE FROM announcement_targets WHERE announcement_id = ?",
        [announcementId]
    );

    if (audienceType === "Specific Hostel") {
        for (const hostelName of targets.hostels) {
            await conn.query(
                `INSERT INTO announcement_targets (announcement_id, target_type, hostel_name)
                 VALUES (?, 'hostel', ?)`,
                [announcementId, hostelName]
            );
        }
    } else if (audienceType === "Specific Block") {
        for (const blk of targets.blocks) {
            await conn.query(
                `INSERT INTO announcement_targets (announcement_id, target_type, hostel_name, block_name)
                 VALUES (?, 'block', ?, ?)`,
                [announcementId, blk.hostel_name || null, blk.block_name]
            );
        }
    } else if (audienceType === "Specific Room") {
        const roomMap = new Map(
            (targets.resolvedRooms || []).map((r) => [Number(r.id), r])
        );
        for (const roomId of targets.roomIds) {
            const room = roomMap.get(Number(roomId));
            await conn.query(
                `INSERT INTO announcement_targets
                 (announcement_id, target_type, hostel_name, block_name, room_id)
                 VALUES (?, 'room', ?, ?, ?)`,
                [announcementId, room?.hostel || null, room?.block || null, roomId]
            );
        }
    } else if (audienceType === "Specific Students") {
        for (const studentId of targets.studentIds) {
            await conn.query(
                `INSERT INTO announcement_targets (announcement_id, target_type, student_id)
                 VALUES (?, 'student', ?)`,
                [announcementId, studentId]
            );
        }
    }
};

const fetchTargetsFromDb = async (conn, announcementId) => {
    const [rows] = await conn.query(
        `SELECT
            t.id,
            t.target_type,
            t.hostel_name,
            t.block_name,
            t.room_id,
            t.student_id,
            r.room_no,
            r.block AS room_block,
            r.hostel AS room_hostel,
            s.name AS student_name,
            s.email AS student_email,
            s.mobile AS student_mobile
        FROM announcement_targets t
        LEFT JOIN rooms r ON r.id = t.room_id
        LEFT JOIN students s ON s.id = t.student_id
        WHERE t.announcement_id = ?
        ORDER BY t.id ASC`,
        [announcementId]
    );

    const hostels = [];
    const blocks = [];
    const roomIds = [];
    const studentIds = [];
    const details = {
        hostels: [],
        blocks: [],
        rooms: [],
        students: []
    };

    for (const row of rows) {
        if (row.target_type === "hostel" && row.hostel_name) {
            hostels.push(row.hostel_name);
            details.hostels.push(row.hostel_name);
        } else if (row.target_type === "block" && row.block_name) {
            blocks.push({
                hostel_name: row.hostel_name || "",
                block_name: row.block_name
            });
            details.blocks.push({
                hostel_name: row.hostel_name || "",
                block_name: row.block_name
            });
        } else if (row.target_type === "room" && row.room_id) {
            roomIds.push(Number(row.room_id));
            details.rooms.push({
                id: Number(row.room_id),
                room_no: row.room_no || "",
                block: row.room_block || row.block_name || "",
                hostel: row.room_hostel || row.hostel_name || ""
            });
        } else if (row.target_type === "student" && row.student_id) {
            studentIds.push(Number(row.student_id));
            details.students.push({
                id: Number(row.student_id),
                name: row.student_name || `Student #${row.student_id}`,
                email: row.student_email || "",
                mobile: row.student_mobile || ""
            });
        }
    }

    return {
        targets: { hostels, blocks, roomIds, studentIds },
        details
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
                hostel_room_label: hostelRoomLabel || "—"
            });
        }
    };

    const fetchStudents = async (whereSql = "", params = []) => {
        const [rows] = await conn.query(
            `SELECT
                s.id,
                s.name,
                s.email,
                s.hostel AS student_hostel,
                r.hostel AS room_hostel,
                r.block AS room_block,
                r.room_no AS room_no
            FROM students s
            LEFT JOIN room_allocation ra
                ON ra.student_id = s.id AND ra.status = 'Allocated'
            LEFT JOIN rooms r
                ON r.id = ra.room_id
            ${whereSql}
            ORDER BY s.id ASC`,
            params
        );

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
        const [rows] = await conn.query(
            `SELECT id, name, email
             FROM rectors
             WHERE LOWER(COALESCE(status, 'active')) = 'active'
             ORDER BY id ASC`
        );
        for (const row of rows) {
            addRecipient("rector", row.id, row.name, row.email, "Hostel Administration");
        }
    };

    const fetchActiveStaff = async () => {
        const [rows] = await conn.query(
            `SELECT id, name, email, role
             FROM staff
             WHERE LOWER(COALESCE(status, 'active')) = 'active'
             ORDER BY id ASC`
        );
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
            .map((h) => String(h || "").trim().toLowerCase())
            .filter(Boolean);
        if (hostels.length > 0) {
            await fetchStudents(
                `WHERE LOWER(TRIM(COALESCE(NULLIF(r.hostel, ''), NULLIF(s.hostel, ''), ''))) IN (?)`,
                [hostels]
            );
        }
    } else if (audienceType === "Specific Block") {
        const blocks = targets?.blocks || [];
        if (blocks.length > 0) {
            const blockConditions = [];
            const params = [];
            for (const b of blocks) {
                if (b.hostel_name) {
                    blockConditions.push(
                        "(LOWER(TRIM(r.hostel)) = LOWER(TRIM(?)) AND LOWER(TRIM(r.block)) = LOWER(TRIM(?)))"
                    );
                    params.push(b.hostel_name, b.block_name);
                } else {
                    blockConditions.push("LOWER(TRIM(r.block)) = LOWER(TRIM(?))");
                    params.push(b.block_name);
                }
            }
            await fetchStudents(
                `WHERE ra.id IS NOT NULL AND (${blockConditions.join(" OR ")})`,
                params
            );
        }
    } else if (audienceType === "Specific Room") {
        const roomIds = targets?.roomIds || [];
        if (roomIds.length > 0) {
            await fetchStudents(
                `WHERE ra.room_id IN (?)`,
                [roomIds]
            );
        }
    } else if (audienceType === "Specific Students") {
        const studentIds = targets?.studentIds || [];
        if (studentIds.length > 0) {
            await fetchStudents(
                `WHERE s.id IN (?)`,
                [studentIds]
            );
        }
    }

    return Array.from(recipientMap.values());
};

const getTargetOptions = async (searchStudent = "") => {
    const [hostelRows] = await db.query(`
        SELECT DISTINCT TRIM(hostel) AS hostel
        FROM rooms
        WHERE hostel IS NOT NULL AND TRIM(hostel) <> ''
        UNION
        SELECT DISTINCT TRIM(hostel) AS hostel
        FROM students
        WHERE hostel IS NOT NULL AND TRIM(hostel) <> ''
        ORDER BY hostel ASC
    `);

    const [blockRows] = await db.query(`
        SELECT DISTINCT
            TRIM(hostel) AS hostel_name,
            TRIM(block) AS block_name
        FROM rooms
        WHERE block IS NOT NULL AND TRIM(block) <> ''
        ORDER BY hostel_name ASC, block_name ASC
    `);

    const [roomRows] = await db.query(`
        SELECT
            r.id,
            r.hostel,
            r.block,
            r.room_no,
            r.status,
            COUNT(CASE WHEN ra.status = 'Allocated' THEN 1 END) AS occupied_beds
        FROM rooms r
        LEFT JOIN room_allocation ra ON ra.room_id = r.id
        GROUP BY r.id, r.hostel, r.block, r.room_no, r.status
        ORDER BY r.hostel ASC, r.block ASC, r.room_no ASC
    `);

    const cleanSearch = String(searchStudent || "").trim();
    const studentParams = [];
    let studentWhere = "";
    if (cleanSearch) {
        const like = `%${cleanSearch}%`;
        studentWhere = `WHERE s.name LIKE ? OR s.email LIKE ? OR s.mobile LIKE ? OR CAST(s.id AS CHAR) LIKE ?`;
        studentParams.push(like, like, like, like);
    }

    const [studentRows] = await db.query(
        `SELECT
            s.id,
            s.name,
            s.email,
            s.mobile,
            COALESCE(NULLIF(r.hostel, ''), s.hostel) AS hostel,
            r.block,
            r.room_no
        FROM students s
        LEFT JOIN room_allocation ra
            ON ra.student_id = s.id AND ra.status = 'Allocated'
        LEFT JOIN rooms r
            ON r.id = ra.room_id
        ${studentWhere}
        ORDER BY s.name ASC, s.id ASC
        LIMIT 250`,
        studentParams
    );

    return {
        hostels: hostelRows.map((h) => h.hostel).filter(Boolean),
        blocks: blockRows.map((b) => ({
            hostel_name: b.hostel_name || "",
            block_name: b.block_name
        })),
        rooms: roomRows.map((r) => ({
            id: Number(r.id),
            hostel: r.hostel || "",
            block: r.block || "",
            room_no: r.room_no || "",
            status: r.status || "Available",
            occupied_beds: Number(r.occupied_beds || 0)
        })),
        students: studentRows.map((s) => ({
            id: Number(s.id),
            name: s.name || "",
            email: s.email || "",
            mobile: s.mobile || "",
            hostel: s.hostel || "",
            block: s.block || "",
            room_no: s.room_no || ""
        }))
    };
};

const publishAnnouncementInTx = async (conn, announcementId) => {
    const [annRows] = await conn.query(
        `SELECT
            id,
            announcement_code,
            title,
            description,
            audience_type,
            status,
            send_email,
            DATE_FORMAT(publish_at, '%Y-%m-%d %H:%i:%s') AS publish_at_utc,
            DATE_FORMAT(expires_at, '%Y-%m-%d %H:%i:%s') AS expires_at_utc
        FROM announcements
        WHERE id = ? AND deleted_at IS NULL
        FOR UPDATE`,
        [announcementId]
    );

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
            statusCode: 400
        };
    }

    const { targets } = await fetchTargetsFromDb(conn, announcementId);
    const recipients = await resolveEligibleRecipients(conn, ann.audience_type, targets);

    let recipientsCreated = 0;
    let emailJobsQueued = 0;
    const sendEmail = Number(ann.send_email) === 1;

    for (const rec of recipients) {
        const hasValidEmail = isValidEmailAddress(rec.recipient_email);
        const initialEmailStatus = !sendEmail
            ? "not_requested"
            : hasValidEmail
                ? "pending"
                : "skipped";

        const [insertRecResult] = await conn.query(
            `INSERT IGNORE INTO announcement_recipients
            (
                announcement_id,
                recipient_role,
                recipient_id,
                recipient_name,
                recipient_email,
                hostel_room_label,
                is_read,
                email_status
            )
            VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
            [
                announcementId,
                rec.recipient_role,
                rec.recipient_id,
                rec.recipient_name,
                rec.recipient_email,
                rec.hostel_room_label,
                initialEmailStatus
            ]
        );

        if (insertRecResult.affectedRows > 0) {
            recipientsCreated += 1;
            const recipientRowId = insertRecResult.insertId;

            if (sendEmail) {
                const idempotencyKey = `ann-${announcementId}-${rec.recipient_role}-${rec.recipient_id}`;
                const deliveryStatus = hasValidEmail ? "pending" : "skipped";
                const lastError = hasValidEmail ? null : "Recipient email missing or invalid.";

                const [jobRes] = await conn.query(
                    `INSERT IGNORE INTO announcement_email_jobs
                    (
                        announcement_id,
                        announcement_recipient_id,
                        recipient_role,
                        recipient_user_id,
                        recipient_email,
                        idempotency_key,
                        delivery_status,
                        last_error
                    )
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        announcementId,
                        recipientRowId,
                        rec.recipient_role,
                        rec.recipient_id,
                        rec.recipient_email,
                        idempotencyKey,
                        deliveryStatus,
                        lastError
                    ]
                );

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

    await conn.query(
        `UPDATE announcements
         SET status = ?,
             published_at = COALESCE(published_at, UTC_TIMESTAMP()),
             publish_at = COALESCE(publish_at, UTC_TIMESTAMP()),
             announcement_date = DATE(CONVERT_TZ(UTC_TIMESTAMP(), '+00:00', '+05:30')),
             scheduler_claim_token = NULL
         WHERE id = ?`,
        [nextStatus, announcementId]
    );

    return {
        status: nextStatus,
        recipientsCreated,
        emailJobsQueued,
        totalRecipients: recipients.length
    };
};

const getRecipientFeed = async ({ recipientRole, userId }) => {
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
            ${formatDateTimeUtcSelect("a.published_at", "published_at")},
            ${formatDateTimeUtcSelect("a.expires_at", "expires_at")},
            ${formatDateTimeUtcSelect("a.created_at", "created_at")},
            ar.is_read,
            ${formatDateTimeUtcSelect("ar.read_at", "read_at")},
            (SELECT COUNT(*) FROM announcement_attachments att WHERE att.announcement_id = a.id) AS attachment_count
        FROM announcement_recipients ar
        INNER JOIN announcements a
            ON a.id = ar.announcement_id
        WHERE ar.recipient_role = ?
          AND ar.recipient_id = ?
          AND a.deleted_at IS NULL
          AND a.status = 'Published'
          AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())
        ORDER BY
            CASE WHEN a.priority = 'Urgent' THEN 1 ELSE 2 END ASC,
            COALESCE(a.published_at, a.created_at) DESC,
            a.id DESC`,
        [recipientRole, Number(userId)]
    );

    return rows.map((row) => ({
        ...row,
        id: Number(row.id),
        is_read: Boolean(row.is_read),
        attachment_count: Number(row.attachment_count || 0)
    }));
};

const getRecipientUnreadCount = async ({ recipientRole, userId }) => {
    const [[row]] = await db.query(
        `SELECT COUNT(*) AS unreadCount
         FROM announcement_recipients ar
         INNER JOIN announcements a ON a.id = ar.announcement_id
         WHERE ar.recipient_role = ?
           AND ar.recipient_id = ?
           AND ar.is_read = 0
           AND a.deleted_at IS NULL
           AND a.status = 'Published'
           AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())`,
        [recipientRole, Number(userId)]
    );

    return Number(row?.unreadCount || 0);
};

const getRecipientAnnouncementDetails = async ({
    recipientRole,
    userId,
    announcementId,
    markRead = true
}) => {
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
            ${formatDateTimeUtcSelect("a.published_at", "published_at")},
            ${formatDateTimeUtcSelect("a.expires_at", "expires_at")},
            ${formatDateTimeUtcSelect("a.created_at", "created_at")},
            ar.id AS recipient_record_id,
            ar.is_read,
            ${formatDateTimeUtcSelect("ar.read_at", "read_at")}
        FROM announcement_recipients ar
        INNER JOIN announcements a ON a.id = ar.announcement_id
        WHERE ar.recipient_role = ?
          AND ar.recipient_id = ?
          AND a.id = ?
          AND a.deleted_at IS NULL
          AND a.status = 'Published'
          AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())
        LIMIT 1`,
        [recipientRole, Number(userId), Number(announcementId)]
    );

    if (rows.length === 0) {
        return null;
    }

    const row = rows[0];
    if (markRead && !row.is_read) {
        await db.query(
            `UPDATE announcement_recipients
             SET is_read = 1,
                 read_at = COALESCE(read_at, UTC_TIMESTAMP())
             WHERE id = ? AND is_read = 0`,
            [row.recipient_record_id]
        );
        const [[updated]] = await db.query(
            `SELECT is_read, ${formatDateTimeUtcSelect("read_at", "read_at")}
             FROM announcement_recipients WHERE id = ?`,
            [row.recipient_record_id]
        );
        row.is_read = Boolean(updated?.is_read);
        row.read_at = updated?.read_at || null;
    } else {
        row.is_read = Boolean(row.is_read);
    }

    const [attachments] = await db.query(
        `SELECT
            id,
            announcement_id,
            original_name,
            mime_type,
            file_size,
            ${formatDateTimeUtcSelect("uploaded_at", "uploaded_at")}
        FROM announcement_attachments
        WHERE announcement_id = ?
        ORDER BY id ASC`,
        [Number(announcementId)]
    );

    return {
        ...row,
        id: Number(row.id),
        attachments: attachments.map((att) => ({
            ...att,
            id: Number(att.id),
            announcement_id: Number(att.announcement_id),
            file_size: Number(att.file_size || 0)
        }))
    };
};

const markRecipientAnnouncementRead = async ({ recipientRole, userId, announcementId }) => {
    const [rows] = await db.query(
        `SELECT ar.id
         FROM announcement_recipients ar
         INNER JOIN announcements a ON a.id = ar.announcement_id
         WHERE ar.recipient_role = ?
           AND ar.recipient_id = ?
           AND a.id = ?
           AND a.deleted_at IS NULL
           AND a.status = 'Published'
           AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())
         LIMIT 1`,
        [recipientRole, Number(userId), Number(announcementId)]
    );

    if (rows.length === 0) {
        return false;
    }

    await db.query(
        `UPDATE announcement_recipients
         SET is_read = 1,
             read_at = COALESCE(read_at, UTC_TIMESTAMP())
         WHERE id = ? AND is_read = 0`,
        [rows[0].id]
    );
    return true;
};

const markAllRecipientAnnouncementsRead = async ({ recipientRole, userId }) => {
    const [result] = await db.query(
        `UPDATE announcement_recipients ar
         INNER JOIN announcements a ON a.id = ar.announcement_id
         SET ar.is_read = 1,
             ar.read_at = COALESCE(ar.read_at, UTC_TIMESTAMP())
         WHERE ar.recipient_role = ?
           AND ar.recipient_id = ?
           AND ar.is_read = 0
           AND a.deleted_at IS NULL
           AND a.status = 'Published'
           AND (a.expires_at IS NULL OR a.expires_at > UTC_TIMESTAMP())`,
        [recipientRole, Number(userId)]
    );

    return Number(result.affectedRows || 0);
};

/**
 * Identify MySQL errors caused by pending announcement schema migration.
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
            ? "Announcement database schema is not migrated yet. Please run backend/sql/announcements_migration.sql on the database."
            : fallbackMessage
    });
};

module.exports = {
    ANNOUNCEMENT_CATEGORIES,
    ANNOUNCEMENT_PRIORITIES,
    AUDIENCE_TYPES,
    ANNOUNCEMENT_STATUSES,
    formatDateTimeUtcSelect,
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
    sendAnnouncementErrorResponse
};
