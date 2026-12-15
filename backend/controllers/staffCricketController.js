const db = require("../config/database");
const {
    verifySignedQrFormat,
    hashQrToken,
    getIndiaDateTimeParts,
    makeIndiaDate,
    toMysqlUtcDatetime,
    formatIstDateTimeDisplay,
    computeSlotWindow,
    evaluateBookingLifecycle,
    normalizeDateOnly
} = require("../utils/cricketHelpers");

let cachedSchemaCapabilities = null;

const getSchemaCapabilities = async () => {
    if (cachedSchemaCapabilities) return cachedSchemaCapabilities;
    try {
        const [cols] = await db.query(
            `SELECT TABLE_NAME, COLUMN_NAME, IS_NULLABLE
             FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE()
               AND TABLE_NAME IN ('cricket_bookings', 'cricket_booking_qr', 'cricket_booking_qr_logs')`
        );
        const set = new Set(cols.map((c) => `${c.TABLE_NAME}.${c.COLUMN_NAME}`));
        const bookingColMeta = cols.find(
            (c) => c.TABLE_NAME === "cricket_booking_qr_logs" && c.COLUMN_NAME === "booking_id"
        );
        const snapshot = {
            hasBookingVerifiedAt: set.has("cricket_bookings.qr_verified_at"),
            hasBookingVerifiedBy: set.has("cricket_bookings.qr_verified_by"),
            hasBookingVerifiedGround: set.has("cricket_bookings.verified_ground_id"),
            hasQrActivatesAt: set.has("cricket_booking_qr.activates_at"),
            hasQrTokenHash: set.has("cricket_booking_qr.qr_token_hash"),
            hasQrVerifiedGround: set.has("cricket_booking_qr.verified_ground_id"),
            hasLogGroundId: set.has("cricket_booking_qr_logs.ground_id"),
            hasLogAttemptedAction: set.has("cricket_booking_qr_logs.attempted_action"),
            hasLogIpAddress: set.has("cricket_booking_qr_logs.ip_address"),
            logsAllowNullRefs: String(bookingColMeta?.IS_NULLABLE || "").toUpperCase() === "YES"
        };
        if (
            snapshot.hasBookingVerifiedAt &&
            snapshot.hasQrActivatesAt &&
            snapshot.hasLogGroundId &&
            snapshot.logsAllowNullRefs
        ) {
            cachedSchemaCapabilities = snapshot;
        }
        return snapshot;
    } catch {
        return {
            hasBookingVerifiedAt: false,
            hasBookingVerifiedBy: false,
            hasBookingVerifiedGround: false,
            hasQrActivatesAt: false,
            hasQrTokenHash: false,
            hasQrVerifiedGround: false,
            hasLogGroundId: false,
            hasLogAttemptedAction: false,
            hasLogIpAddress: false,
            logsAllowNullRefs: false
        };
    }
};

const extractClientIp = (req) => {
    const fwd = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    return (fwd || req.ip || "").slice(0, 64) || null;
};

const writeQrAuditLog = async (
    queryable,
    caps,
    { bookingId = null, qrId = null, staffId, groundId = null, scanStatus, action = "VERIFY", ipAddress = null, remarks }
) => {
    if ((!bookingId || !qrId) && !caps.logsAllowNullRefs) {
        return;
    }
    try {
        if (caps.hasLogGroundId && caps.hasLogAttemptedAction && caps.hasLogIpAddress) {
            await queryable.query(
                `INSERT INTO cricket_booking_qr_logs
                 (booking_id, qr_id, scanned_by, ground_id, scan_status, attempted_action, ip_address, remarks)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [bookingId, qrId, staffId, groundId, scanStatus, action, ipAddress, String(remarks || "").slice(0, 255)]
            );
        } else {
            await queryable.query(
                `INSERT INTO cricket_booking_qr_logs
                 (booking_id, qr_id, scanned_by, scan_status, remarks)
                 VALUES (?, ?, ?, ?, ?)`,
                [bookingId, qrId, staffId, scanStatus, String(remarks || "").slice(0, 255)]
            );
        }
    } catch (err) {
        console.warn("Audit log write skipped:", err.message);
    }
};

const fetchPlayersByBookingId = async (queryable, bookingId) => {
    const [players] = await queryable.query(
        `SELECT id, booking_id, student_name, student_id, mobile
         FROM cricket_booking_players
         WHERE booking_id = ?
         ORDER BY id ASC`,
        [bookingId]
    );
    return players;
};

const buildBookingDetailSummary = (row, lifecycle, players = []) => ({
    booking_id: row.booking_id,
    id: row.booking_id,
    ground_id: Number(row.ground_id),
    ground_name: row.ground_name || "—",
    ground_location: row.ground_location || "",
    booking_date: lifecycle.booking_date,
    start_time: lifecycle.start_time,
    end_time: lifecycle.end_time,
    time_slot_label: lifecycle.time_slot_label,
    duration_minutes: lifecycle.duration_minutes,
    duration_label: lifecycle.duration_label,
    total_amount: Number(row.total_amount || 0),
    booking_status: row.booking_status,
    payment_status: row.payment_status,
    payment_method: row.payment_method || null,
    transaction_id: row.transaction_id || null,
    paid_at: row.paid_at || null,
    qr_state: lifecycle.qr_state,
    verification_status: lifecycle.verification_status,
    qr_status: lifecycle.qr_status_label,
    activates_at: lifecycle.activates_at,
    expires_at: lifecycle.expires_at,
    activates_at_label: lifecycle.activates_at_label,
    expires_at_label: lifecycle.expires_at_label,
    verified_at: row.qr_verified_at || row.used_at || null,
    verified_by_name: row.verified_by_name || null,
    student_id: row.student_db_id,
    student_identifier: row.student_identifier || "",
    student_name: row.student_name || "Student",
    student_mobile: row.student_mobile || "",
    student_email: row.student_email || "",
    player_count: players.length,
    players
});

const lookupQrRow = async (queryable, caps, qrToken, lockForUpdate = false) => {
    const verifiedCols = caps.hasBookingVerifiedAt
        ? `CASE WHEN b.qr_verified_at IS NOT NULL THEN DATE_FORMAT(b.qr_verified_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS qr_verified_at,`
        : `NULL AS qr_verified_at,`;

    const verifierJoin = caps.hasBookingVerifiedBy
        ? `LEFT JOIN staff vs ON vs.id = COALESCE(b.qr_verified_by, q.scanned_by)`
        : `LEFT JOIN staff vs ON vs.id = q.scanned_by`;

    const whereClause = caps.hasQrTokenHash
        ? `(q.qr_token = ? OR q.qr_token_hash = ?)`
        : `q.qr_token = ?`;
    const params = caps.hasQrTokenHash ? [qrToken, hashQrToken(qrToken)] : [qrToken];

    const [rows] = await queryable.query(
        `
        SELECT
            q.id AS qr_id,
            q.booking_id,
            q.qr_status,
            CASE WHEN q.used_at IS NOT NULL THEN DATE_FORMAT(q.used_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS used_at,
            q.scanned_by,
            q.scan_count,

            b.student_id AS student_db_id,
            b.ground_id,
            DATE_FORMAT(b.booking_date, '%Y-%m-%d') AS booking_date,
            TIME_FORMAT(b.start_time, '%H:%i:%s') AS start_time,
            TIME_FORMAT(b.end_time, '%H:%i:%s') AS end_time,
            b.total_amount,
            b.booking_status,
            b.payment_status,
            ${verifiedCols}

            CONCAT('STU-', s.id) AS student_identifier,
            s.name AS student_name,
            s.mobile AS student_mobile,
            s.email AS student_email,

            cg.name AS ground_name,
            cg.location AS ground_location,

            cp.transaction_id,
            cp.payment_method,
            CASE WHEN cp.paid_at IS NOT NULL THEN DATE_FORMAT(cp.paid_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS paid_at,

            vs.name AS verified_by_name
        FROM cricket_booking_qr q
        INNER JOIN cricket_bookings b
            ON b.id = q.booking_id
        INNER JOIN students s
            ON s.id = b.student_id
        INNER JOIN cricket_grounds cg
            ON cg.id = b.ground_id
        LEFT JOIN cricket_payments cp
            ON cp.booking_id = b.id
        ${verifierJoin}
        WHERE ${whereClause}
        LIMIT 1
        ${lockForUpdate ? "FOR UPDATE" : ""}
        `,
        params
    );

    return rows[0] || null;
};

// =====================================================
// GET CRICKET BOX STAFF DASHBOARD (& /stats compat)
// =====================================================

const getCricketDashboard = async (req, res) => {
    try {
        const staff = req.staff;
        const assignedGrounds = staff.assigned_grounds || [];
        const assignedGroundIds = staff.assigned_ground_ids || [];
        const india = getIndiaDateTimeParts(new Date());
        const todayDate = india.date;
        const caps = await getSchemaCapabilities();

        if (assignedGroundIds.length === 0) {
            return res.status(200).json({
                success: true,
                staff: {
                    id: staff.id,
                    staff_id: staff.staff_id,
                    name: staff.name,
                    role: staff.role,
                    role_label: staff.role_label,
                    photo: staff.photo
                },
                assigned_grounds: [],
                stats: {
                    assignedGroundsCount: 0,
                    todayBookings: 0,
                    upcomingBookings: 0,
                    activeQrNow: 0,
                    verifiedToday: 0,
                    scannedToday: 0,
                    validToday: 0,
                    expiredToday: 0,
                    rejectedToday: 0
                },
                today_date: todayDate,
                today_schedule: [],
                recent_activity: []
            });
        }

        const verifiedCols = caps.hasBookingVerifiedAt
            ? `CASE WHEN cb.qr_verified_at IS NOT NULL THEN DATE_FORMAT(cb.qr_verified_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS qr_verified_at,`
            : `NULL AS qr_verified_at,`;

        const verifierJoin = caps.hasBookingVerifiedBy
            ? `LEFT JOIN staff vs ON vs.id = COALESCE(cb.qr_verified_by, q.scanned_by)`
            : `LEFT JOIN staff vs ON vs.id = q.scanned_by`;

        const [todayRows] = await db.query(
            `
            SELECT
                cb.id,
                cb.id AS booking_id,
                cb.student_id AS student_db_id,
                cb.ground_id,
                DATE_FORMAT(cb.booking_date, '%Y-%m-%d') AS booking_date,
                TIME_FORMAT(cb.start_time, '%H:%i:%s') AS start_time,
                TIME_FORMAT(cb.end_time, '%H:%i:%s') AS end_time,
                cb.total_amount,
                cb.booking_status,
                cb.payment_status,
                ${verifiedCols}
                CONCAT('STU-', s.id) AS student_identifier,
                s.name AS student_name,
                s.mobile AS student_mobile,
                cg.name AS ground_name,
                cg.location AS ground_location,
                q.qr_status,
                CASE WHEN q.used_at IS NOT NULL THEN DATE_FORMAT(q.used_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS used_at,
                vs.name AS verified_by_name,
                (SELECT COUNT(*) FROM cricket_booking_players cbp WHERE cbp.booking_id = cb.id) AS player_count
            FROM cricket_bookings cb
            INNER JOIN students s ON s.id = cb.student_id
            INNER JOIN cricket_grounds cg ON cg.id = cb.ground_id
            LEFT JOIN cricket_booking_qr q ON q.booking_id = cb.id
            ${verifierJoin}
            WHERE cb.ground_id IN (?)
              AND cb.booking_date = ?
            ORDER BY cb.start_time ASC, cb.id DESC
            `,
            [assignedGroundIds, todayDate]
        );

        const now = new Date();
        const todaySchedule = todayRows.map((row) => {
            const lifecycle = evaluateBookingLifecycle(row, now);
            return {
                booking_id: row.booking_id,
                ground_id: Number(row.ground_id),
                ground_name: row.ground_name,
                ground_location: row.ground_location || "",
                student_name: row.student_name,
                student_identifier: row.student_identifier || "",
                student_mobile: row.student_mobile || "",
                booking_date: lifecycle.booking_date,
                start_time: lifecycle.start_time,
                end_time: lifecycle.end_time,
                time_slot_label: lifecycle.time_slot_label,
                duration_label: lifecycle.duration_label,
                total_amount: Number(row.total_amount || 0),
                booking_status: row.booking_status,
                payment_status: row.payment_status,
                qr_state: lifecycle.qr_state,
                verification_status: lifecycle.verification_status,
                verified_at: row.qr_verified_at || row.used_at || null,
                verified_by_name: row.verified_by_name || null,
                player_count: Number(row.player_count || 0)
            };
        });

        const dayStartUtc = toMysqlUtcDatetime(makeIndiaDate(todayDate, "00:00:00"));
        const dayEndUtc = toMysqlUtcDatetime(
            new Date(makeIndiaDate(todayDate, "00:00:00").getTime() + 24 * 60 * 60 * 1000)
        );

        const [logStatsRows] = await db.query(
            `
            SELECT
                COUNT(*) AS scannedToday,
                COALESCE(SUM(CASE WHEN l.scan_status = 'Valid' THEN 1 ELSE 0 END), 0) AS validToday,
                COALESCE(SUM(CASE WHEN l.scan_status IN ('Expired', 'Invalid', 'Already Used', 'Rejected') THEN 1 ELSE 0 END), 0) AS rejectedToday
            FROM cricket_booking_qr_logs l
            LEFT JOIN cricket_bookings b ON b.id = l.booking_id
            WHERE (b.ground_id IN (?) OR (l.booking_id IS NULL AND l.scanned_by = ?))
              AND l.scanned_at >= ?
              AND l.scanned_at < ?
            `,
            [assignedGroundIds, staff.id, dayStartUtc, dayEndUtc]
        );

        const [recentLogs] = await db.query(
            `
            SELECT
                l.id,
                l.booking_id,
                l.scan_status,
                l.remarks,
                CASE WHEN l.scanned_at IS NOT NULL THEN DATE_FORMAT(l.scanned_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS scanned_at,
                s.name AS student_name,
                CONCAT('STU-', s.id) AS student_identifier,
                cg.name AS ground_name,
                cg.location AS ground_location,
                st.name AS scanned_by_name
            FROM cricket_booking_qr_logs l
            LEFT JOIN cricket_bookings b ON b.id = l.booking_id
            LEFT JOIN students s ON s.id = b.student_id
            LEFT JOIN cricket_grounds cg ON cg.id = b.ground_id
            LEFT JOIN staff st ON st.id = l.scanned_by
            WHERE b.ground_id IN (?) OR (l.booking_id IS NULL AND l.scanned_by = ?)
            ORDER BY l.scanned_at DESC, l.id DESC
            LIMIT 8
            `,
            [assignedGroundIds, staff.id]
        );

        const logStats = logStatsRows[0] || {};
        const todayNonRejected = todaySchedule.filter((b) => b.booking_status !== "Rejected");
        const upcomingCount = todaySchedule.filter(
            (b) => b.qr_state === "NOT_YET_ACTIVE" || b.qr_state === "ACTIVE"
        ).length;
        const activeNowCount = todaySchedule.filter((b) => b.qr_state === "ACTIVE").length;
        const verifiedBookingsTodayCount = todaySchedule.filter((b) => b.qr_state === "USED").length;
        const expiredTodayCount = todaySchedule.filter((b) => b.qr_state === "EXPIRED").length;

        return res.status(200).json({
            success: true,
            staff: {
                id: staff.id,
                staff_id: staff.staff_id,
                name: staff.name,
                role: staff.role,
                role_label: staff.role_label,
                photo: staff.photo
            },
            assigned_grounds: assignedGrounds,
            today_date: todayDate,
            stats: {
                assignedGroundsCount: assignedGrounds.length,
                todayBookings: todayNonRejected.length,
                upcomingBookings: upcomingCount,
                activeQrNow: activeNowCount,
                verifiedToday: Math.max(Number(logStats.validToday || 0), verifiedBookingsTodayCount),
                scannedToday: Number(logStats.scannedToday || 0),
                validToday: Number(logStats.validToday || 0),
                expiredToday: expiredTodayCount,
                rejectedToday: Number(logStats.rejectedToday || 0)
            },
            today_schedule: todaySchedule,
            recent_activity: recentLogs
        });
    } catch (error) {
        console.error("Cricket Staff Dashboard Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load Cricket Box dashboard.",
            error: error.message
        });
    }
};

// =====================================================
// PREVIEW QR CODE (NON-DESTRUCTIVE CHECK BEFORE CONFIRM)
// =====================================================

const previewCricketQr = async (req, res) => {
    try {
        const staff = req.staff;
        const assignedGroundIds = staff.assigned_ground_ids || [];
        const qrToken = String(req.body.qr_token || "").trim();

        if (!qrToken) {
            return res.status(400).json({
                success: false,
                scan_status: "Invalid",
                action: "DENIED",
                message: "QR token is required."
            });
        }

        const sigCheck = verifySignedQrFormat(qrToken);
        if (qrToken.startsWith("CB1.") && !sigCheck.isValidSignature) {
            return res.status(404).json({
                success: false,
                scan_status: "Invalid",
                action: "DENIED",
                message: "Invalid or tampered QR code."
            });
        }

        const caps = await getSchemaCapabilities();
        const row = await lookupQrRow(db, caps, qrToken, false);

        if (!row) {
            return res.status(404).json({
                success: false,
                scan_status: "Invalid",
                action: "DENIED",
                message: "Invalid QR code. Booking not found."
            });
        }

        if (!assignedGroundIds.includes(Number(row.ground_id))) {
            return res.status(403).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: `Access denied. This booking belongs to ${row.ground_name}, which is not assigned to your staff account.`
            });
        }

        const players = await fetchPlayersByBookingId(db, row.booking_id);
        const now = new Date();
        const lifecycle = evaluateBookingLifecycle(row, now);
        const bookingSummary = buildBookingDetailSummary(row, lifecycle, players);

        if (lifecycle.qr_state === "CANCELLED") {
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: `Booking is ${row.booking_status === "Rejected" ? "rejected/cancelled" : "revoked"}.`,
                booking: bookingSummary
            });
        }

        if (row.booking_status !== "Confirmed" && lifecycle.qr_state !== "USED") {
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: "Booking is not confirmed yet.",
                booking: bookingSummary
            });
        }

        if (row.payment_status !== "Paid") {
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: "Payment has not been completed for this booking.",
                booking: bookingSummary
            });
        }

        if (lifecycle.qr_state === "USED") {
            const verifiedWhen = bookingSummary.verified_at
                ? formatIstDateTimeDisplay(bookingSummary.verified_at)
                : "";
            return res.status(409).json({
                success: false,
                scan_status: "Already Used",
                action: "COMPLETED",
                can_verify: false,
                message: verifiedWhen
                    ? `QR code has already been verified on ${verifiedWhen}.`
                    : "QR code has already been verified and cannot be reused.",
                booking: bookingSummary
            });
        }

        if (lifecycle.qr_state === "NOT_YET_ACTIVE") {
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                can_verify: false,
                message: `QR code is not active yet. Activates at ${lifecycle.activates_at_label} (15 min before slot start).`,
                booking: bookingSummary
            });
        }

        if (lifecycle.qr_state === "EXPIRED") {
            return res.status(400).json({
                success: false,
                scan_status: "Expired",
                action: "DENIED",
                can_verify: false,
                message: `QR code expired at ${lifecycle.expires_at_label} (15 min after slot end).`,
                booking: bookingSummary
            });
        }

        return res.status(200).json({
            success: true,
            scan_status: "Valid",
            action: "READY_TO_VERIFY",
            can_verify: true,
            message: "Booking QR is valid and within the verification window. Confirm verification to admit.",
            booking: bookingSummary
        });
    } catch (error) {
        console.error("Preview Cricket QR Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to validate QR code preview.",
            error: error.message
        });
    }
};

// =====================================================
// VERIFY CRICKET QR CODE (ATOMIC SINGLE-USE TRANSACTION)
// =====================================================

const verifyCricketQr = async (req, res) => {
    const staff = req.staff;
    const assignedGroundIds = staff.assigned_ground_ids || [];
    const qrToken = String(req.body.qr_token || "").trim();

    if (!qrToken) {
        return res.status(400).json({
            success: false,
            scan_status: "Invalid",
            action: "DENIED",
            message: "QR token is required."
        });
    }

    const caps = await getSchemaCapabilities();
    const ipAddress = extractClientIp(req);
    const sigCheck = verifySignedQrFormat(qrToken);

    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();

        if (qrToken.startsWith("CB1.") && !sigCheck.isValidSignature) {
            await writeQrAuditLog(connection, caps, {
                bookingId: null,
                qrId: null,
                staffId: staff.id,
                groundId: null,
                scanStatus: "Invalid",
                action: "VERIFY",
                ipAddress,
                remarks: "Invalid or tampered QR signature."
            });
            await connection.commit();
            return res.status(404).json({
                success: false,
                scan_status: "Invalid",
                action: "DENIED",
                message: "Invalid or tampered QR code."
            });
        }

        const row = await lookupQrRow(connection, caps, qrToken, true);

        if (!row) {
            await writeQrAuditLog(connection, caps, {
                bookingId: null,
                qrId: null,
                staffId: staff.id,
                groundId: null,
                scanStatus: "Invalid",
                action: "VERIFY",
                ipAddress,
                remarks: "QR token not found."
            });
            await connection.commit();
            return res.status(404).json({
                success: false,
                scan_status: "Invalid",
                action: "DENIED",
                message: "Invalid QR code."
            });
        }

        if (!assignedGroundIds.includes(Number(row.ground_id))) {
            const msg = `Access denied. You are not assigned to verify bookings for ${row.ground_name}.`;
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Rejected",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(403).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: msg
            });
        }

        const players = await fetchPlayersByBookingId(connection, row.booking_id);
        const now = new Date();

        if (row.booking_status === "Rejected" || row.qr_status === "Revoked") {
            const msg = `Booking is ${row.booking_status === "Rejected" ? "rejected/cancelled" : "revoked"}.`;
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Rejected",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        // Single-use enforcement (row lock held until commit)
        if (row.qr_status === "Used" || Boolean(row.used_at) || Boolean(row.qr_verified_at)) {
            const msg = "QR code has already been verified/used.";
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Already Used",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(409).json({
                success: false,
                scan_status: "Already Used",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        if (row.booking_status !== "Confirmed") {
            const msg = "Booking is not confirmed.";
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Rejected",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        if (row.payment_status !== "Paid") {
            const msg = "Payment has not been completed.";
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Rejected",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        const slotWindow = computeSlotWindow({
            bookingDate: row.booking_date,
            startTime: row.start_time,
            endTime: row.end_time
        });

        if (slotWindow && now.getTime() < slotWindow.activatesAtInstant.getTime()) {
            const msg = `QR code is not active yet. Activates at ${formatIstDateTimeDisplay(slotWindow.activatesAtInstant)} (15 minutes before slot start).`;
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Rejected",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(400).json({
                success: false,
                scan_status: "Rejected",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        if (slotWindow && now.getTime() >= slotWindow.expiresAtInstant.getTime()) {
            const msg = `QR code expired at ${formatIstDateTimeDisplay(slotWindow.expiresAtInstant)}.`;
            await connection.query(
                `UPDATE cricket_booking_qr SET qr_status = 'Expired' WHERE id = ? AND qr_status = 'Active'`,
                [row.qr_id]
            );
            await writeQrAuditLog(connection, caps, {
                bookingId: row.booking_id,
                qrId: row.qr_id,
                staffId: staff.id,
                groundId: row.ground_id,
                scanStatus: "Expired",
                action: "VERIFY",
                ipAddress,
                remarks: msg
            });
            await connection.commit();
            return res.status(400).json({
                success: false,
                scan_status: "Expired",
                action: "DENIED",
                message: msg,
                booking: buildBookingDetailSummary(row, evaluateBookingLifecycle(row, now), players)
            });
        }

        const verifiedUtcMysql = toMysqlUtcDatetime(now);
        const [qrUpdate] = caps.hasQrVerifiedGround
            ? await connection.query(
                  `UPDATE cricket_booking_qr
                   SET qr_status = 'Used',
                       used_at = ?,
                       scanned_by = ?,
                       verified_ground_id = ?,
                       scan_count = scan_count + 1
                   WHERE id = ?
                     AND qr_status IN ('Active', 'Expired')
                     AND used_at IS NULL`,
                  [verifiedUtcMysql, staff.id, row.ground_id, row.qr_id]
              )
            : await connection.query(
                  `UPDATE cricket_booking_qr
                   SET qr_status = 'Used',
                       used_at = ?,
                       scanned_by = ?,
                       scan_count = scan_count + 1
                   WHERE id = ?
                     AND qr_status IN ('Active', 'Expired')
                     AND used_at IS NULL`,
                  [verifiedUtcMysql, staff.id, row.qr_id]
              );

        if (!qrUpdate || qrUpdate.affectedRows !== 1) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                scan_status: "Already Used",
                action: "DENIED",
                message: "QR code has already been verified/used."
            });
        }

        if (caps.hasBookingVerifiedAt) {
            await connection.query(
                `UPDATE cricket_bookings
                 SET qr_verified_at = ?,
                     qr_verified_by = ?
                     ${caps.hasBookingVerifiedGround ? ", verified_ground_id = ?" : ""}
                 WHERE id = ?`,
                caps.hasBookingVerifiedGround
                    ? [verifiedUtcMysql, staff.id, row.ground_id, row.booking_id]
                    : [verifiedUtcMysql, staff.id, row.booking_id]
            );
        }

        await writeQrAuditLog(connection, caps, {
            bookingId: row.booking_id,
            qrId: row.qr_id,
            staffId: staff.id,
            groundId: row.ground_id,
            scanStatus: "Valid",
            action: "VERIFY",
            ipAddress,
            remarks: `Booking verified at ${row.ground_name} by ${staff.name}.`
        });

        await connection.commit();

        const verifiedRow = {
            ...row,
            qr_status: "Used",
            used_at: now.toISOString(),
            qr_verified_at: now.toISOString(),
            verified_by_name: staff.name
        };
        const updatedLifecycle = evaluateBookingLifecycle(verifiedRow, now);

        return res.status(200).json({
            success: true,
            scan_status: "Valid",
            action: "VERIFIED",
            message: "Booking verified successfully. QR code is now marked as used.",
            verified_at: now.toISOString(),
            verified_by: staff.name,
            booking: buildBookingDetailSummary(verifiedRow, updatedLifecycle, players)
        });
    } catch (error) {
        if (connection) {
            try {
                await connection.rollback();
            } catch {}
        }
        console.error("Verify Cricket QR Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to verify QR code.",
            error: error.message
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
};

// Backwards-compatible unified endpoint POST /api/staff/cricket-box/scan
const scanCricketQr = async (req, res) => {
    const action = String(req.body.action || "CHECK").trim().toUpperCase();
    if (action === "CHECK" || action === "PREVIEW") {
        return previewCricketQr(req, res);
    }
    if (action === "VERIFY" || action === "ENTRY" || action === "CONFIRM") {
        return verifyCricketQr(req, res);
    }
    if (action === "EXIT") {
        return res.status(400).json({
            success: false,
            scan_status: "Rejected",
            action: "DENIED",
            message: "Cricket Box QR verification is single-use upon entry. Separate exit verification is not required."
        });
    }
    return res.status(400).json({
        success: false,
        scan_status: "Rejected",
        action: "DENIED",
        message: "Invalid QR action."
    });
};

// =====================================================
// ASSIGNED GROUND BOOKING HISTORY & DETAILS
// =====================================================

const getAssignedGroundBookings = async (req, res) => {
    try {
        const staff = req.staff;
        const assignedGrounds = staff.assigned_grounds || [];
        const assignedGroundIds = staff.assigned_ground_ids || [];

        if (assignedGroundIds.length === 0) {
            return res.status(200).json({
                success: true,
                assigned_grounds: [],
                bookings: []
            });
        }

        const requestedGroundId = req.query.ground_id ? Number(req.query.ground_id) : null;
        if (requestedGroundId && !assignedGroundIds.includes(requestedGroundId)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. Requested ground is not assigned to you."
            });
        }

        const caps = await getSchemaCapabilities();
        const verifiedCols = caps.hasBookingVerifiedAt
            ? `CASE WHEN cb.qr_verified_at IS NOT NULL THEN DATE_FORMAT(cb.qr_verified_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS qr_verified_at,`
            : `NULL AS qr_verified_at,`;

        const verifierJoin = caps.hasBookingVerifiedBy
            ? `LEFT JOIN staff vs ON vs.id = COALESCE(cb.qr_verified_by, q.scanned_by)`
            : `LEFT JOIN staff vs ON vs.id = q.scanned_by`;

        const conditions = [`cb.ground_id IN (?)`];
        const params = [requestedGroundId ? [requestedGroundId] : assignedGroundIds];

        const fromDate = normalizeDateOnly(req.query.from_date || req.query.date);
        const toDate = normalizeDateOnly(req.query.to_date || req.query.date);
        if (fromDate) {
            conditions.push(`cb.booking_date >= ?`);
            params.push(fromDate);
        }
        if (toDate) {
            conditions.push(`cb.booking_date <= ?`);
            params.push(toDate);
        }

        const search = String(req.query.search || "").trim();
        if (search) {
            const like = `%${search}%`;
            conditions.push(`(s.name LIKE ? OR CONCAT('STU-', s.id) LIKE ? OR CAST(s.id AS CHAR) LIKE ? OR CAST(cb.id AS CHAR) LIKE ? OR cg.name LIKE ?)`);
            params.push(like, like, like, like, like);
        }

        const [rows] = await db.query(
            `
            SELECT
                cb.id,
                cb.id AS booking_id,
                cb.student_id AS student_db_id,
                cb.ground_id,
                DATE_FORMAT(cb.booking_date, '%Y-%m-%d') AS booking_date,
                TIME_FORMAT(cb.start_time, '%H:%i:%s') AS start_time,
                TIME_FORMAT(cb.end_time, '%H:%i:%s') AS end_time,
                cb.total_amount,
                cb.booking_status,
                cb.payment_status,
                CASE WHEN cb.created_at IS NOT NULL THEN DATE_FORMAT(cb.created_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS created_at,
                ${verifiedCols}
                CONCAT('STU-', s.id) AS student_identifier,
                s.name AS student_name,
                s.mobile AS student_mobile,
                cg.name AS ground_name,
                cg.location AS ground_location,
                cp.payment_method,
                cp.transaction_id,
                CASE WHEN cp.paid_at IS NOT NULL THEN DATE_FORMAT(cp.paid_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS paid_at,
                q.qr_status,
                CASE WHEN q.used_at IS NOT NULL THEN DATE_FORMAT(q.used_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS used_at,
                vs.name AS verified_by_name,
                (SELECT COUNT(*) FROM cricket_booking_players cbp WHERE cbp.booking_id = cb.id) AS player_count
            FROM cricket_bookings cb
            INNER JOIN students s ON s.id = cb.student_id
            INNER JOIN cricket_grounds cg ON cg.id = cb.ground_id
            LEFT JOIN cricket_payments cp ON cp.booking_id = cb.id
            LEFT JOIN cricket_booking_qr q ON q.booking_id = cb.id
            ${verifierJoin}
            WHERE ${conditions.join(" AND ")}
            ORDER BY cb.booking_date DESC, cb.start_time DESC, cb.id DESC
            LIMIT 250
            `,
            params
        );

        const now = new Date();
        const statusFilter = String(req.query.verification_status || req.query.status || "").trim().toLowerCase();

        let bookings = rows.map((row) => {
            const lifecycle = evaluateBookingLifecycle(row, now);
            return {
                booking_id: row.booking_id,
                ground_id: Number(row.ground_id),
                ground_name: row.ground_name,
                ground_location: row.ground_location || "",
                student_name: row.student_name,
                student_identifier: row.student_identifier || "",
                student_mobile: row.student_mobile || "",
                booking_date: lifecycle.booking_date,
                start_time: lifecycle.start_time,
                end_time: lifecycle.end_time,
                time_slot_label: lifecycle.time_slot_label,
                duration_label: lifecycle.duration_label,
                total_amount: Number(row.total_amount || 0),
                booking_status: row.booking_status,
                payment_status: row.payment_status,
                qr_state: lifecycle.qr_state,
                verification_status: lifecycle.verification_status,
                qr_status: lifecycle.qr_status_label,
                verified_at: row.qr_verified_at || row.used_at || null,
                verified_by_name: row.verified_by_name || null,
                player_count: Number(row.player_count || 0),
                created_at: row.created_at
            };
        });

        if (statusFilter && statusFilter !== "all") {
            bookings = bookings.filter((b) => {
                const v = String(b.verification_status || "").toLowerCase();
                const q = String(b.qr_state || "").toLowerCase();
                const bs = String(b.booking_status || "").toLowerCase();
                return v === statusFilter || q === statusFilter || bs === statusFilter;
            });
        }

        return res.status(200).json({
            success: true,
            assigned_grounds: assignedGrounds,
            bookings
        });
    } catch (error) {
        console.error("Get Assigned Ground Bookings Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load Cricket Box booking history.",
            error: error.message
        });
    }
};

const getAssignedGroundBookingById = async (req, res) => {
    try {
        const staff = req.staff;
        const assignedGroundIds = staff.assigned_ground_ids || [];
        const bookingId = Number(req.params.id);

        if (!Number.isInteger(bookingId) || bookingId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid booking ID."
            });
        }

        const caps = await getSchemaCapabilities();
        const verifiedCols = caps.hasBookingVerifiedAt
            ? `CASE WHEN cb.qr_verified_at IS NOT NULL THEN DATE_FORMAT(cb.qr_verified_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS qr_verified_at,`
            : `NULL AS qr_verified_at,`;

        const verifierJoin = caps.hasBookingVerifiedBy
            ? `LEFT JOIN staff vs ON vs.id = COALESCE(cb.qr_verified_by, q.scanned_by)`
            : `LEFT JOIN staff vs ON vs.id = q.scanned_by`;

        const [rows] = await db.query(
            `
            SELECT
                cb.id AS booking_id,
                cb.student_id AS student_db_id,
                cb.ground_id,
                DATE_FORMAT(cb.booking_date, '%Y-%m-%d') AS booking_date,
                TIME_FORMAT(cb.start_time, '%H:%i:%s') AS start_time,
                TIME_FORMAT(cb.end_time, '%H:%i:%s') AS end_time,
                cb.total_amount,
                cb.booking_status,
                cb.payment_status,
                cb.rector_remark,
                ${verifiedCols}
                CONCAT('STU-', s.id) AS student_identifier,
                s.name AS student_name,
                s.mobile AS student_mobile,
                s.email AS student_email,
                cg.name AS ground_name,
                cg.location AS ground_location,
                cp.transaction_id,
                cp.payment_method,
                CASE WHEN cp.paid_at IS NOT NULL THEN DATE_FORMAT(cp.paid_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS paid_at,
                q.qr_status,
                CASE WHEN q.used_at IS NOT NULL THEN DATE_FORMAT(q.used_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS used_at,
                vs.name AS verified_by_name
            FROM cricket_bookings cb
            INNER JOIN students s ON s.id = cb.student_id
            INNER JOIN cricket_grounds cg ON cg.id = cb.ground_id
            LEFT JOIN cricket_payments cp ON cp.booking_id = cb.id
            LEFT JOIN cricket_booking_qr q ON q.booking_id = cb.id
            ${verifierJoin}
            WHERE cb.id = ?
            LIMIT 1
            `,
            [bookingId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Booking not found."
            });
        }

        const row = rows[0];
        if (!assignedGroundIds.includes(Number(row.ground_id))) {
            return res.status(403).json({
                success: false,
                message: "Access denied. This booking belongs to a ground not assigned to you."
            });
        }

        const players = await fetchPlayersByBookingId(db, bookingId);
        const [scanLogs] = await db.query(
            `
            SELECT
                l.id,
                l.scan_status,
                l.remarks,
                CASE WHEN l.scanned_at IS NOT NULL THEN DATE_FORMAT(l.scanned_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS scanned_at,
                st.name AS scanned_by_name
            FROM cricket_booking_qr_logs l
            LEFT JOIN staff st ON st.id = l.scanned_by
            WHERE l.booking_id = ?
            ORDER BY l.scanned_at DESC, l.id DESC
            `,
            [bookingId]
        );

        const lifecycle = evaluateBookingLifecycle(row, new Date());
        return res.status(200).json({
            success: true,
            booking: {
                ...buildBookingDetailSummary(row, lifecycle, players),
                rector_remark: row.rector_remark || null
            },
            players,
            scan_logs: scanLogs
        });
    } catch (error) {
        console.error("Get Assigned Ground Booking By ID Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load booking details.",
            error: error.message
        });
    }
};

// =====================================================
// GET QR SCAN LOG HISTORY
// =====================================================

const getScanHistory = async (req, res) => {
    try {
        const staff = req.staff;
        const assignedGroundIds = staff.assigned_ground_ids || [];
        const allowedStatuses = ["Valid", "Expired", "Invalid", "Already Used", "Rejected"];
        const status = String(req.query.status || "").trim();

        let statusClause = "";
        const params = [];

        if (assignedGroundIds.length > 0) {
            params.push(assignedGroundIds, staff.id);
        } else {
            params.push(staff.id);
        }

        const scopeClause =
            assignedGroundIds.length > 0
                ? `(b.ground_id IN (?) OR (l.booking_id IS NULL AND l.scanned_by = ?))`
                : `l.scanned_by = ?`;

        if (allowedStatuses.includes(status)) {
            statusClause = `AND l.scan_status = ?`;
            params.push(status);
        }

        const [logs] = await db.query(
            `
            SELECT
                l.id,
                l.booking_id,
                l.qr_id,
                CASE WHEN l.scanned_at IS NOT NULL THEN DATE_FORMAT(l.scanned_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS scanned_at,
                l.scan_status,
                l.remarks,
                s.name AS student_name,
                CONCAT('STU-', s.id) AS student_identifier,
                cg.name AS ground_name,
                cg.location AS ground_location,
                st.name AS scanned_by_name
            FROM cricket_booking_qr_logs l
            LEFT JOIN cricket_bookings b ON b.id = l.booking_id
            LEFT JOIN students s ON s.id = b.student_id
            LEFT JOIN cricket_grounds cg ON cg.id = b.ground_id
            LEFT JOIN staff st ON st.id = l.scanned_by
            WHERE ${scopeClause}
            ${statusClause}
            ORDER BY l.scanned_at DESC, l.id DESC
            LIMIT 200
            `,
            params
        );

        return res.status(200).json({
            success: true,
            logs
        });
    } catch (error) {
        console.error("Cricket QR Scan History Error:", error);
        return res.status(500).json({
            success: false,
            message: "Failed to load scan history.",
            error: error.message
        });
    }
};

// =====================================================
// GET STAFF ATTENDANCE (REAL DB RECORDS ONLY)
// =====================================================

const getMyAttendance = async (req, res) => {
    try {
        const staff = req.staff;
        const month = String(req.query.month || "").trim();
        const fromDate = normalizeDateOnly(req.query.from_date);
        const toDate = normalizeDateOnly(req.query.to_date);

        const conditions = [`staff_id = ?`];
        const params = [staff.id];

        if (/^\d{4}-\d{2}$/.test(month)) {
            conditions.push(`DATE_FORMAT(attendance_date, '%Y-%m') = ?`);
            params.push(month);
        } else {
            if (fromDate) {
                conditions.push(`attendance_date >= ?`);
                params.push(fromDate);
            }
            if (toDate) {
                conditions.push(`attendance_date <= ?`);
                params.push(toDate);
            }
        }

        try {
            const [rows] = await db.query(
                `
                SELECT
                    id,
                    staff_id,
                    DATE_FORMAT(attendance_date, '%Y-%m-%d') AS attendance_date,
                    status,
                    TIME_FORMAT(check_in_time, '%H:%i:%s') AS check_in_time,
                    TIME_FORMAT(check_out_time, '%H:%i:%s') AS check_out_time,
                    remarks,
                    CASE WHEN created_at IS NOT NULL THEN DATE_FORMAT(created_at, '%Y-%m-%dT%H:%i:%sZ') ELSE NULL END AS created_at
                FROM staff_attendance
                WHERE ${conditions.join(" AND ")} AND person_type = 'staff'
                ORDER BY attendance_date DESC, id DESC
                LIMIT 120
                `,
                params
            );

            const summary = rows.reduce(
                (acc, row) => {
                    acc.totalDays += 1;
                    const st = String(row.status || "");
                    if (st === "Present") acc.presentDays += 1;
                    else if (st === "Absent") acc.absentDays += 1;
                    else if (st === "Leave") acc.leaveDays += 1;
                    else if (st === "Late") acc.lateDays += 1;
                    else if (st === "Half Day") acc.halfDays += 1;
                    return acc;
                },
                {
                    totalDays: 0,
                    presentDays: 0,
                    absentDays: 0,
                    leaveDays: 0,
                    lateDays: 0,
                    halfDays: 0
                }
            );

            return res.status(200).json({
                success: true,
                table_ready: true,
                summary,
                records: rows
            });
        } catch (dbErr) {
            if (dbErr && dbErr.code === "ER_NO_SUCH_TABLE") {
                return res.status(200).json({
                    success: true,
                    table_ready: false,
                    summary: {
                        totalDays: 0,
                        presentDays: 0,
                        absentDays: 0,
                        leaveDays: 0,
                        lateDays: 0,
                        halfDays: 0
                    },
                    records: []
                });
            }
            throw dbErr;
        }
    } catch (error) {
        console.error("Get Cricket Staff Attendance Error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load attendance records.",
            error: error.message
        });
    }
};

module.exports = {
    getCricketDashboard,
    getCricketStats: getCricketDashboard,
    previewCricketQr,
    verifyCricketQr,
    scanCricketQr,
    getAssignedGroundBookings,
    getAssignedGroundBookingById,
    getScanHistory,
    getMyAttendance
};
