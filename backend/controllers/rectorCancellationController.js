const db = require("../config/database");
const {
    recordCancellationActivity,
    insertStudentCancellationNotification
} = require("../services/cancellationService");
const {
    HC_UTC_SQL,
    HC_DATE_SQL,
    doesHostelMatch,
    sanitizeText,
    maskEmail,
    toMoney,
    buildCancellationTimeline
} = require("../utils/cancellationHelpers");

const loadCancellationForRector = async (id) => {
    const [rows] = await db.query(
        `SELECT hc.*,
                ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                ${HC_UTC_SQL("hc.parent_verified_at", "parent_verified_at")},
                ${HC_UTC_SQL("hc.rector_action_at", "rector_action_at")},
                ${HC_UTC_SQL("hc.rejected_at", "rejected_at")},
                ${HC_UTC_SQL("hc.admin_approved_at", "admin_approved_at")},
                ${HC_UTC_SQL("hc.finalized_at", "finalized_at")},
                ${HC_UTC_SQL("hc.created_at", "created_at")},
                s.name AS student_name,
                s.email AS student_email,
                s.mobile AS student_mobile,
                s.photo AS student_photo,
                s.college AS student_institute,
                s.course AS student_course,
                s.hostel AS student_hostel,
                rec.name AS rector_name
         FROM hostel_cancellation_requests hc
         INNER JOIN students s ON s.id = hc.student_id
         LEFT JOIN rectors rec ON rec.id = hc.rector_id
         WHERE hc.id = ?
         LIMIT 1`,
        [id]
    );
    return rows[0] || null;
};

// GET /api/rector/hostel-cancellation
const getRectorCancellations = async (req, res) => {
    try {
        const [rows] = await db.query(
            `SELECT hc.id,
                    hc.cancellation_code,
                    hc.student_id,
                    hc.hostel_name,
                    hc.room_no,
                    hc.block,
                    hc.bed_no,
                    hc.overall_status,
                    hc.rector_approval_status,
                    hc.room_inspection_status,
                    hc.key_submission_status,
                    hc.final_cancellation_status,
                    ${HC_DATE_SQL("hc.expected_leaving_date", "expected_leaving_date")},
                    ${HC_UTC_SQL("hc.created_at", "created_at")},
                    s.name AS student_name,
                    s.photo AS student_photo
             FROM hostel_cancellation_requests hc
             INNER JOIN students s ON s.id = hc.student_id
             ORDER BY
                CASE WHEN hc.rector_approval_status = 'Pending' THEN 0 ELSE 1 END,
                hc.id DESC`
        );

        const filtered = rows.filter((row) =>
            doesHostelMatch(req.rector?.hostel, row.hostel_name)
        );

        return res.json({
            success: true,
            requests: filtered.map((r, idx) => ({
                ...r,
                serial_no: idx + 1,
                student_identifier: `STU-${String(r.student_id).padStart(4, "0")}`
            }))
        });
    } catch (err) {
        console.error("Rector Get Cancellations Error:", err);
        return res.status(500).json({ success: false, message: "Failed to load cancellation requests." });
    }
};

// GET /api/rector/hostel-cancellation/:id
const getRectorCancellationById = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        if (!Number.isInteger(id) || id <= 0) {
            return res.status(400).json({ success: false, message: "Valid cancellation ID is required." });
        }

        const reqRow = await loadCancellationForRector(id);
        if (!reqRow) {
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
            return res.status(403).json({
                success: false,
                message: "Access denied. This student belongs to another hostel assignment."
            });
        }

        const [[inspRows], [finRows], [chkRows], [refundRows], [logRows]] = await Promise.all([
            db.query(
                `SELECT *,
                        ${HC_UTC_SQL("actual_inspection_at", "actual_inspection_at")},
                        ${HC_UTC_SQL("inspection_completed_at", "inspection_completed_at")}
                 FROM hostel_cancellation_inspections
                 WHERE cancellation_id = ?
                 LIMIT 1`,
                [id]
            ),
            db.query(`SELECT * FROM hostel_cancellation_financials WHERE cancellation_id = ? LIMIT 1`, [id]),
            db.query(
                `SELECT qr_status, ${HC_UTC_SQL("actual_checkout_at", "actual_checkout_at")}
                 FROM hostel_cancellation_checkout WHERE cancellation_id = ? LIMIT 1`,
                [id]
            ),
            db.query(`SELECT * FROM hostel_cancellation_refunds WHERE cancellation_id = ?`, [id]),
            db.query(
                `SELECT id, actor_role, actor_name, title, description, status_badge,
                        ${HC_UTC_SQL("created_at", "created_at")}
                 FROM hostel_cancellation_activity_logs
                 WHERE cancellation_id = ?
                 ORDER BY id ASC`,
                [id]
            )
        ]);

        const insp = inspRows[0] || null;
        return res.json({
            success: true,
            request: {
                ...reqRow,
                student_identifier: `STU-${String(reqRow.student_id).padStart(4, "0")}`,
                masked_parent_email: maskEmail(reqRow.parent_email),
                inspection: insp
                    ? {
                          electrical_inspected: Boolean(insp.electrical_inspected),
                          bed_mattress_inspected: Boolean(insp.bed_mattress_inspected),
                          hostel_property_inspected: Boolean(insp.hostel_property_inspected),
                          furniture_inspected: Boolean(insp.furniture_inspected),
                          room_key_submitted: Boolean(insp.room_key_submitted),
                          inspection_remarks: insp.inspection_remarks || "",
                          actual_inspection_at: insp.actual_inspection_at,
                          inspection_completed_at: insp.inspection_completed_at
                      }
                    : null,
                timeline: buildCancellationTimeline(reqRow, insp, finRows[0] || null, chkRows[0] || null, refundRows),
                activity_logs: logRows
            }
        });
    } catch (err) {
        console.error("Rector Cancellation Detail Error:", err);
        return res.status(500).json({ success: false, message: "Failed to load cancellation details." });
    }
};

// POST /api/rector/hostel-cancellation/:id/inspection
// Unified endpoint: saves all 5 checklist items + room key submission
const saveRectorRoomInspection = async (req, res) => {
    try {
        const id = Number(req.params.id || 0);
        const reqRow = await loadCancellationForRector(id);
        if (!reqRow) {
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }
        if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
            return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
        }
        if (reqRow.rector_approval_status !== "Pending") {
            return res.status(400).json({
                success: false,
                message: "Inspection cannot be edited after Rector final decision."
            });
        }

        // 5 checklist items only
        const electricalInspected = Boolean(req.body?.electrical_inspected);
        const bedMattressInspected = Boolean(req.body?.bed_mattress_inspected);
        const hostelPropertyInspected = Boolean(req.body?.hostel_property_inspected);
        const furnitureInspected = Boolean(req.body?.furniture_inspected);
        const roomKeySubmitted = Boolean(req.body?.room_key_submitted);

        const allChecked =
            electricalInspected &&
            bedMattressInspected &&
            hostelPropertyInspected &&
            furnitureInspected &&
            roomKeySubmitted;

        const inspectionRemarks = sanitizeText(req.body?.inspection_remarks, 1000);

        const actualInspectionAt = req.body?.actual_inspection_at
            ? new Date(req.body.actual_inspection_at)
            : new Date();
        if (Number.isNaN(actualInspectionAt.getTime())) {
            return res.status(400).json({
                success: false,
                message: "Invalid actual inspection date and time."
            });
        }

        await db.query(
            `INSERT INTO hostel_cancellation_inspections (
                cancellation_id,
                rector_id,
                electrical_inspected,
                bed_mattress_inspected,
                hostel_property_inspected,
                furniture_inspected,
                room_key_submitted,
                inspection_remarks,
                actual_inspection_at,
                inspection_completed_at
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE
                rector_id = VALUES(rector_id),
                electrical_inspected = VALUES(electrical_inspected),
                bed_mattress_inspected = VALUES(bed_mattress_inspected),
                hostel_property_inspected = VALUES(hostel_property_inspected),
                furniture_inspected = VALUES(furniture_inspected),
                room_key_submitted = VALUES(room_key_submitted),
                inspection_remarks = VALUES(inspection_remarks),
                actual_inspection_at = VALUES(actual_inspection_at),
                inspection_completed_at = VALUES(inspection_completed_at)`,
            [
                id,
                req.rector.id,
                electricalInspected ? 1 : 0,
                bedMattressInspected ? 1 : 0,
                hostelPropertyInspected ? 1 : 0,
                furnitureInspected ? 1 : 0,
                roomKeySubmitted ? 1 : 0,
                inspectionRemarks || null,
                actualInspectionAt,
                allChecked ? new Date() : null
            ]
        );

        // Update both room_inspection_status and key_submission_status from the single source of truth
        await db.query(
            `UPDATE hostel_cancellation_requests
             SET room_inspection_status = ?,
                 key_submission_status = ?
             WHERE id = ?`,
            [allChecked ? "Completed" : "Pending", roomKeySubmitted ? "Submitted" : "Pending", id]
        );

        if (allChecked) {
            await recordCancellationActivity(db, {
                cancellationId: id,
                actorRole: "rector",
                actorId: req.rector.id,
                actorName: req.rector.name,
                eventKey: "room_inspection_completed",
                title: "Room Inspection Completed",
                description: `All 5 room inspection items verified. Room key submitted: ${roomKeySubmitted ? "Yes" : "No"}.`,
                statusBadge: "Completed"
            });
        } else if (roomKeySubmitted) {
            await recordCancellationActivity(db, {
                cancellationId: id,
                actorRole: "rector",
                actorId: req.rector.id,
                actorName: req.rector.name,
                eventKey: "room_key_submitted",
                title: "Room Key Submitted",
                description: `Room key verified as returned by student.`,
                statusBadge: "Submitted"
            });
        }

        return res.json({
            success: true,
            room_inspection_status: allChecked ? "Completed" : "Pending",
            key_submission_status: roomKeySubmitted ? "Submitted" : "Pending",
            message: allChecked
                ? "Room inspection and key submission saved and marked Completed."
                : "Inspection draft saved. Complete all 5 checklist items to mark Room Inspection Completed."
        });
    } catch (err) {
        console.error("Save Rector Inspection Error:", err);
        return res.status(500).json({ success: false, message: "Failed to save room inspection." });
    }
};

// POST /api/rector/hostel-cancellation/:id/approve
const approveRectorCancellation = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const id = Number(req.params.id || 0);
        const rectorRemarks = sanitizeText(req.body?.rector_remarks, 500);

        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT hc.*, insp.room_key_submitted
             FROM hostel_cancellation_requests hc
             LEFT JOIN hostel_cancellation_inspections insp ON insp.cancellation_id = hc.id
             WHERE hc.id = ?
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const reqRow = rows[0];
        if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
            await connection.rollback();
            return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
        }

        if (reqRow.rector_approval_status !== "Pending" || reqRow.final_cancellation_status !== "In Progress") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "This cancellation request has already been processed by the Rector."
            });
        }

        // Approval requires all 5 inspection items completed
        if (reqRow.room_inspection_status !== "Completed") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Complete all 5 Room Inspection checklist items before approving and forwarding to Admin."
            });
        }

        // Room key must be submitted (part of the 5 items)
        if (!reqRow.room_key_submitted) {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Room key must be submitted (part of the 5-point inspection) before approving."
            });
        }

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET rector_approval_status = 'Approved',
                 overall_status = 'Pending Admin Approval',
                 rector_id = ?,
                 rector_action_at = UTC_TIMESTAMP(),
                 rector_remarks = ?
             WHERE id = ?`,
            [req.rector.id, rectorRemarks || null, id]
        );

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "rector",
            actorId: req.rector.id,
            actorName: req.rector.name,
            eventKey: "rector_approved",
            title: "Rector Approved & Forwarded to Admin",
            description: `Room inspection (5 items) and key submission cleared by ${req.rector.name}. Awaiting Admin financial clearance.`,
            statusBadge: "Pending Admin Approval"
        });

        await insertStudentCancellationNotification(
            connection,
            reqRow.student_id,
            `Rector Approved Cancellation (${reqRow.cancellation_code})`,
            `Your room inspection & key submission for ${reqRow.cancellation_code} are verified by ${req.rector.name} and forwarded to Admin for financial verification.`
        );

        await connection.commit();
        return res.json({
            success: true,
            message: `Cancellation request ${reqRow.cancellation_code} approved and forwarded to Admin.`
        });
    } catch (err) {
        await connection.rollback();
        console.error("Approve Rector Cancellation Error:", err);
        return res.status(500).json({ success: false, message: "Failed to approve cancellation request." });
    } finally {
        connection.release();
    }
};

// POST /api/rector/hostel-cancellation/:id/reject
const rejectRectorCancellation = async (req, res) => {
    const connection = await db.getConnection();
    try {
        const id = Number(req.params.id || 0);
        const rejectionReason = sanitizeText(req.body?.rejection_reason, 500);
        if (!rejectionReason || rejectionReason.length < 5) {
            return res.status(400).json({
                success: false,
                message: "Rejection reason is mandatory (at least 5 characters)."
            });
        }

        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT * FROM hostel_cancellation_requests WHERE id = ? LIMIT 1 FOR UPDATE`,
            [id]
        );
        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Cancellation request not found." });
        }

        const reqRow = rows[0];
        if (!doesHostelMatch(req.rector?.hostel, reqRow.hostel_name)) {
            await connection.rollback();
            return res.status(403).json({ success: false, message: "Unauthorized hostel assignment." });
        }
        if (reqRow.rector_approval_status !== "Pending" || reqRow.final_cancellation_status !== "In Progress") {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: "Only pending Rector cancellation requests can be rejected."
            });
        }

        await connection.query(
            `UPDATE hostel_cancellation_requests
             SET rector_approval_status = 'Rejected',
                 overall_status = 'Rector Rejected',
                 final_cancellation_status = 'Rejected',
                 rector_id = ?,
                 rector_action_at = UTC_TIMESTAMP(),
                 rejection_reason = ?,
                 rejected_by_role = 'rector',
                 rejected_by_id = ?,
                 rejected_at = UTC_TIMESTAMP()
             WHERE id = ?`,
            [req.rector.id, rejectionReason, req.rector.id, id]
        );

        await connection.query(
            `UPDATE students
             SET admission_status = 'Active',
                 portal_restricted = 0
             WHERE id = ?`,
            [reqRow.student_id]
        );

        await recordCancellationActivity(connection, {
            cancellationId: id,
            actorRole: "rector",
            actorId: req.rector.id,
            actorName: req.rector.name,
            eventKey: "rector_rejected",
            title: "Rector Rejected Request",
            description: `Rejected by ${req.rector.name}: ${rejectionReason}`,
            statusBadge: "Rector Rejected"
        });

        await insertStudentCancellationNotification(
            connection,
            reqRow.student_id,
            `Hostel Cancellation Rejected (${reqRow.cancellation_code})`,
            `Your cancellation request ${reqRow.cancellation_code} was rejected by the Rector. Reason: ${rejectionReason}. You may submit a fresh application.`
        );

        await connection.commit();
        return res.json({
            success: true,
            message: `Cancellation request ${reqRow.cancellation_code} rejected.`
        });
    } catch (err) {
        await connection.rollback();
        console.error("Reject Rector Cancellation Error:", err);
        return res.status(500).json({ success: false, message: "Failed to reject cancellation request." });
    } finally {
        connection.release();
    }
};

module.exports = {
    getRectorCancellations,
    getRectorCancellationById,
    saveRectorRoomInspection,
    approveRectorCancellation,
    rejectRectorCancellation
};