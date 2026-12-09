const db = require("../config/database");

const ALLOWED_BOOKING_STATUSES = [
    "Pending Approval",
    "Confirmed",
    "Completed",
    "Rejected"
];

const isValidIsoDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split("-").map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));

    return (
        parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day
    );
};

const toNumber = (value) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
};

const getCricketReports = async (req, res) => {
    try {
        const rawFromDate =
            req.query.from_date === undefined || req.query.from_date === null
                ? ""
                : String(req.query.from_date).trim();

        const rawToDate =
            req.query.to_date === undefined || req.query.to_date === null
                ? ""
                : String(req.query.to_date).trim();

        const rawGroundId =
            req.query.ground_id === undefined || req.query.ground_id === null
                ? ""
                : String(req.query.ground_id).trim();

        const rawStatus =
            req.query.status === undefined || req.query.status === null
                ? ""
                : String(req.query.status).trim();

        const fromDate = rawFromDate && rawFromDate !== "undefined" && rawFromDate !== "null"
            ? rawFromDate
            : "";

        const toDate = rawToDate && rawToDate !== "undefined" && rawToDate !== "null"
            ? rawToDate
            : "";

        const status = rawStatus && rawStatus !== "All" && rawStatus !== "undefined" && rawStatus !== "null"
            ? rawStatus
            : "";

        let groundId = null;
        if (rawGroundId && rawGroundId !== "All" && rawGroundId !== "undefined" && rawGroundId !== "null") {
            const parsedGroundId = Number(rawGroundId);
            if (!Number.isInteger(parsedGroundId) || parsedGroundId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "Invalid ground filter."
                });
            }
            groundId = parsedGroundId;
        }

        if (fromDate && !isValidIsoDate(fromDate)) {
            return res.status(400).json({
                success: false,
                message: "Invalid From Date format. Expected YYYY-MM-DD."
            });
        }

        if (toDate && !isValidIsoDate(toDate)) {
            return res.status(400).json({
                success: false,
                message: "Invalid To Date format. Expected YYYY-MM-DD."
            });
        }

        if (fromDate && toDate && fromDate > toDate) {
            return res.status(400).json({
                success: false,
                message: "From Date cannot be after To Date."
            });
        }

        if (status && !ALLOWED_BOOKING_STATUSES.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid booking status filter."
            });
        }

        const bookingClauses = [];
        const bookingParams = [];

        if (fromDate) {
            bookingClauses.push("cb.booking_date >= ?");
            bookingParams.push(fromDate);
        }

        if (toDate) {
            bookingClauses.push("cb.booking_date <= ?");
            bookingParams.push(toDate);
        }

        if (groundId !== null) {
            bookingClauses.push("cb.ground_id = ?");
            bookingParams.push(groundId);
        }

        if (status) {
            bookingClauses.push("cb.booking_status = ?");
            bookingParams.push(status);
        }

        const whereClause = bookingClauses.length > 0
            ? `WHERE ${bookingClauses.join(" AND ")}`
            : "";

        const summarySql = `
            SELECT
                COUNT(*) AS totalBookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Confirmed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS confirmedBookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Pending Approval'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS pendingBookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Completed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS completedBookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Rejected'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS rejectedBookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS totalRevenue,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.payment_status = 'Paid'
                                AND cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS paidRevenue
            FROM cricket_bookings cb
            ${whereClause}
        `;

        const joinClauses = ["cb.ground_id = cg.id"];
        const groundParams = [];

        if (fromDate) {
            joinClauses.push("cb.booking_date >= ?");
            groundParams.push(fromDate);
        }

        if (toDate) {
            joinClauses.push("cb.booking_date <= ?");
            groundParams.push(toDate);
        }

        if (status) {
            joinClauses.push("cb.booking_status = ?");
            groundParams.push(status);
        }

        let groundWhereClause = "";
        if (groundId !== null) {
            groundWhereClause = "WHERE cg.id = ?";
            groundParams.push(groundId);
        }

        const groundSql = `
            SELECT
                cg.id AS ground_id,
                cg.name AS ground_name,
                cg.location,
                cg.status AS ground_status,
                COUNT(cb.id) AS total_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Confirmed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS confirmed_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Pending Approval'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS pending_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Completed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS completed_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.id IS NOT NULL
                                AND cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS total_revenue,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.id IS NOT NULL
                                AND cb.payment_status = 'Paid'
                                AND cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS paid_revenue
            FROM cricket_grounds cg
            LEFT JOIN cricket_bookings cb
                ON ${joinClauses.join(" AND ")}
            ${groundWhereClause}
            GROUP BY
                cg.id,
                cg.name,
                cg.location,
                cg.status
            ORDER BY
                total_bookings DESC,
                cg.name ASC
        `;

        const dailySql = `
            SELECT
                DATE_FORMAT(cb.booking_date, '%Y-%m-%d') AS booking_date,
                COUNT(*) AS total_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Confirmed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS confirmed_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Pending Approval'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS pending_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status = 'Completed'
                            THEN 1
                            ELSE 0
                        END
                    ),
                    0
                ) AS completed_bookings,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS total_revenue,
                COALESCE(
                    SUM(
                        CASE
                            WHEN cb.payment_status = 'Paid'
                                AND cb.booking_status <> 'Rejected'
                            THEN COALESCE(cb.total_amount, 0)
                            ELSE 0
                        END
                    ),
                    0
                ) AS paid_revenue
            FROM cricket_bookings cb
            ${whereClause}
            GROUP BY DATE_FORMAT(cb.booking_date, '%Y-%m-%d')
            ORDER BY booking_date DESC
        `;

        const groundsSql = `
            SELECT
                id,
                name,
                status
            FROM cricket_grounds
            ORDER BY name ASC
        `;

        const [
            [summaryRows],
            [groundRows],
            [dailyRows],
            [grounds]
        ] = await Promise.all([
            db.query(summarySql, bookingParams),
            db.query(groundSql, groundParams),
            db.query(dailySql, bookingParams),
            db.query(groundsSql)
        ]);

        const rawSummary = summaryRows[0] || {};
        const summary = {
            totalBookings: toNumber(rawSummary.totalBookings),
            confirmedBookings: toNumber(rawSummary.confirmedBookings),
            pendingBookings: toNumber(rawSummary.pendingBookings),
            completedBookings: toNumber(rawSummary.completedBookings),
            rejectedBookings: toNumber(rawSummary.rejectedBookings),
            totalRevenue: toNumber(rawSummary.totalRevenue),
            paidRevenue: toNumber(rawSummary.paidRevenue)
        };

        const groundReport = groundRows.map((row) => {
            const totalRev = toNumber(row.total_revenue);
            const paidRev = toNumber(row.paid_revenue);
            return {
                ground_id: toNumber(row.ground_id),
                ground_name: row.ground_name || "Unnamed Ground",
                location: row.location || "",
                ground_status: row.ground_status || "Active",
                total_bookings: toNumber(row.total_bookings),
                confirmed_bookings: toNumber(row.confirmed_bookings),
                pending_bookings: toNumber(row.pending_bookings),
                completed_bookings: toNumber(row.completed_bookings),
                total_revenue: totalRev,
                paid_revenue: paidRev,
                revenue: paidRev
            };
        });

        const dailyReport = dailyRows.map((row) => {
            const totalRev = toNumber(row.total_revenue);
            const paidRev = toNumber(row.paid_revenue);
            return {
                booking_date: row.booking_date,
                total_bookings: toNumber(row.total_bookings),
                confirmed_bookings: toNumber(row.confirmed_bookings),
                pending_bookings: toNumber(row.pending_bookings),
                completed_bookings: toNumber(row.completed_bookings),
                total_revenue: totalRev,
                paid_revenue: paidRev,
                revenue: paidRev
            };
        });

        return res.status(200).json({
            success: true,
            summary,
            groundReport,
            dailyReport,
            grounds
        });
    } catch (error) {
        console.error("Cricket Reports Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch cricket box reports.",
            error: error.message
        });
    }
};

module.exports = {
    getCricketReports
};
