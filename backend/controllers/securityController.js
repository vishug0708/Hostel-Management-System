const db = require("../config/database");
const {
    GATE_PASS_DATE_SQL,
    GATE_PASS_TIME_SQL,
    GATE_PASS_EXIT_DATETIME_SQL,
    GATE_PASS_ENTRY_DATETIME_SQL,
    GATE_PASS_UTC_DATETIME_SQL,
    enrichGatePassRecord,
    getGatePassSchemaCapabilities
} = require("../utils/gatePassHelpers");

// ===============================
// GET SECURITY PROFILE
// ===============================
const getSecurityProfile = async (req, res) => {
    try {
        const securityId = req.params.id;

        const [rows] = await db.query(
            `SELECT
                id,
                name,
                email,
                mobile,
                hostel
             FROM security
             WHERE id = ?
             LIMIT 1`,
            [securityId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Security user not found."
            });
        }

        res.json({
            success: true,
            security: rows[0]
        });

    } catch (error) {
        console.error(
            "Get Security Profile Error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch security profile.",
            error: error.message
        });
    }
};


// ===============================
// SECURITY DASHBOARD
// ===============================
const getSecurityDashboard = async (req, res) => {
    try {
        const securityId = req.params.id;

        // Check security user
        const [securityRows] = await db.query(
            `SELECT
        id,
        name,
        email,
        mobile,
        hostel_name,
        shift,
        status,
        photo
     FROM security
     WHERE id = ?
     LIMIT 1`,
            [securityId]
        );

        if (securityRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Security user not found."
            });
        }

        // Total gate passes
        const [totalRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM gate_pass`
        );

        // Active / approved gate passes
        const [activeRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM gate_pass
             WHERE rector = 'Approved'
             AND security_exit = 'No'`
        );

        // Students currently outside
        const [outsideRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM gate_pass
             WHERE security_exit = 'Yes'
             AND security_entry = 'No'`
        );

        // Completed gate passes
        const [completedRows] = await db.query(
            `SELECT COUNT(*) AS total
             FROM gate_pass
             WHERE security_exit = 'Yes'
             AND security_entry = 'Yes'`
        );

        let visitorsInside = 0;
        let activeVisitorPasses = 0;
        try {
            const [insideVisRows] = await db.query(
                `SELECT COUNT(*) AS total
                 FROM visitor_members vm
                 INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
                 WHERE vm.actual_entry_time IS NOT NULL
                   AND vm.actual_exit_time IS NULL
                   AND vr.rector_status = 'Approved'`
            );
            visitorsInside = Number(insideVisRows[0]?.total || 0);

            const [activeVisRows] = await db.query(
                `SELECT COUNT(*) AS total
                 FROM visitor_members vm
                 INNER JOIN visitor_requests vr ON vm.visitor_request_id = vr.id
                 WHERE vr.rector_status = 'Approved'
                   AND vm.actual_entry_time IS NULL
                   AND (vr.qr_valid_until IS NULL OR vr.qr_valid_until >= UTC_TIMESTAMP())`
            );
            activeVisitorPasses = Number(activeVisRows[0]?.total || 0);
        } catch (visErr) {
            if (visErr.code !== "ER_NO_SUCH_TABLE" && visErr.code !== "ER_BAD_FIELD_ERROR") {
                throw visErr;
            }
        }

        let pendingHostelCheckouts = 0;
        try {
            const [hcRows] = await db.query(
                `SELECT COUNT(*) AS total
                 FROM hostel_cancellation_checkout chk
                 INNER JOIN hostel_cancellation_requests hc ON hc.id = chk.cancellation_id
                 WHERE chk.qr_status = 'Active'
                   AND hc.security_checkout_status = 'Awaiting Checkout'
                   AND hc.admin_approval_status = 'Approved'`
            );
            pendingHostelCheckouts = Number(hcRows[0]?.total || 0);
        } catch (hcErr) {
            if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
                throw hcErr;
            }
        }

        res.json({
            success: true,

            security: securityRows[0],

            stats: {
                totalGatePasses: totalRows[0].total,
                activeGatePasses: activeRows[0].total,
                studentsOutside: outsideRows[0].total,
                completedGatePasses: completedRows[0].total,
                visitorsInside,
                activeVisitorPasses,
                pendingHostelCheckouts
            }
        });

    } catch (error) {
        console.error(
            "Security Dashboard Error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch security dashboard.",
            error: error.message
        });
    }
};


// ===============================
// GET SECURITY GATE PASS SUMMARY
// ===============================
const getSecurityGatePassSummary = async (req, res) => {
    try {
        const caps = await getGatePassSchemaCapabilities(db);
        const [rows] = await db.query(
            `SELECT
                gp.id,
                gp.student_id,
                gp.destination,
                gp.purpose,
                ${GATE_PASS_DATE_SQL("gp.out_date", "out_date")},
                ${GATE_PASS_DATE_SQL("gp.return_date", "return_date")},
                ${GATE_PASS_TIME_SQL("gp.out_time", "out_time")},
                ${GATE_PASS_TIME_SQL("gp.return_time", "return_time")},
                ${GATE_PASS_EXIT_DATETIME_SQL("exit_datetime")},
                ${GATE_PASS_ENTRY_DATETIME_SQL("entry_datetime")},
                ${GATE_PASS_UTC_DATETIME_SQL("gp.created_at", "created_at")},
                gp.rector,
                gp.parent_decision,
                gp.otp_verified,
                gp.verification_code,
                gp.security_exit,
                gp.security_entry,
                ${caps.hasLateColumns ? "gp.is_late_return, gp.late_duration_minutes, gp.late_duration_text," : ""}
                s.name AS student_name,
                s.mobile AS student_mobile,
                s.email AS student_email,
                s.photo AS student_photo,
                s.hostel,
                s.college,
                s.course,
                rm.room_no,
                rm.block
             FROM gate_pass gp
             INNER JOIN students s
                ON gp.student_id = s.id
             LEFT JOIN room_allocation ra
                ON ra.id = (
                    SELECT MAX(ra2.id)
                    FROM room_allocation ra2
                    WHERE ra2.student_id = s.id
                      AND ra2.status = 'Allocated'
                )
             LEFT JOIN rooms rm
                ON ra.room_id = rm.id
             ORDER BY gp.created_at DESC
             LIMIT 50`
        );

        res.json({
            success: true,
            gatePasses: rows.map((row) => enrichGatePassRecord(row))
        });

    } catch (error) {
        console.error(
            "Security Gate Pass Summary Error:",
            error
        );

        res.status(500).json({
            success: false,
            message: "Failed to fetch gate pass records.",
            error: error.message
        });
    }
};


module.exports = {
    getSecurityProfile,
    getSecurityDashboard,
    getSecurityGatePassSummary
};