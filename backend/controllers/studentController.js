const db = require("../config/database");
const { getRecipientFeed, getRecipientUnreadCount } = require("../services/announcementService");

const formatShortDate = (val) => {
    if (!val) return "";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
};

const toIsoTimestamp = (val) => {
    if (!val) return null;
    if (val instanceof Date) {
        return Number.isNaN(val.getTime()) ? null : val.toISOString();
    }
    const str = String(val).trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        return `${str}T00:00:00.000Z`;
    }
    const d = new Date(str);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
};

const getAuthenticatedStudentId = (req) => {
    if (!req.user) return null;
    if (String(req.user.role || "").toLowerCase() !== "student") return null;
    const rawId = Number(req.user.student_id || req.user.id);
    return Number.isInteger(rawId) && rawId > 0 ? rawId : null;
};

// ===============================
// GET STUDENT PROFILE
// ===============================
const getStudentProfile = async (req, res) => {
    try {
        const studentId = req.params.id;

        const [rows] = await db.query(
            `SELECT
                id,
                name,
                email,
                mobile,
                hostel_fee,
                photo,
                parent_email,
                college,
                course,
                hostel
             FROM students
             WHERE id = ?`,
            [studentId]
        );

        if (rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        res.json({
            success: true,
            student: rows[0]
        });

    } catch (error) {
        console.error("Get Student Profile Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch student profile.",
            error: error.message
        });
    }
};


// ===============================
// UPDATE STUDENT PROFILE
// ===============================
const updateStudentProfile = async (req, res) => {
    try {
        const studentId = req.params.id;

        const {
            name,
            email,
            mobile
        } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Name is required."
            });
        }

        if (!email || !email.trim()) {
            return res.status(400).json({
                success: false,
                message: "Email is required."
            });
        }

        if (!mobile || !mobile.trim()) {
            return res.status(400).json({
                success: false,
                message: "Mobile number is required."
            });
        }

        const [studentRows] = await db.query(
            `SELECT id, photo
             FROM students
             WHERE id = ?`,
            [studentId]
        );

        if (studentRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        const [emailRows] = await db.query(
            `SELECT id
             FROM students
             WHERE email = ?
             AND id != ?`,
            [email.trim(), studentId]
        );

        if (emailRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "This email is already registered."
            });
        }

        const [mobileRows] = await db.query(
            `SELECT id
             FROM students
             WHERE mobile = ?
             AND id != ?`,
            [mobile.trim(), studentId]
        );

        if (mobileRows.length > 0) {
            return res.status(409).json({
                success: false,
                message: "This mobile number is already registered."
            });
        }

        let photo = studentRows[0].photo;

        if (req.file) {
            photo = `uploads/students/${req.file.filename}`;
        }

        await db.query(
            `UPDATE students
             SET
                name = ?,
                email = ?,
                mobile = ?,
                photo = ?
             WHERE id = ?`,
            [
                name.trim(),
                email.trim(),
                mobile.trim(),
                photo,
                studentId
            ]
        );

        const [updatedRows] = await db.query(
            `SELECT
                id,
                name,
                email,
                mobile,
                hostel_fee,
                photo,
                parent_email,
                college,
                course,
                hostel
             FROM students
             WHERE id = ?`,
            [studentId]
        );

        res.json({
            success: true,
            message: "Profile updated successfully.",
            student: updatedRows[0]
        });

    } catch (error) {
        console.error("Update Student Profile Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to update student profile.",
            error: error.message
        });
    }
};


// ===============================
// GET STUDENT DASHBOARD (AGGREGATED & AUTHENTICATED)
// ===============================
const getStudentDashboard = async (req, res) => {
    try {
        const authStudentId = getAuthenticatedStudentId(req);
        if (!authStudentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const paramId = req.params.id ? Number(req.params.id) : authStudentId;
        if (req.params.id && paramId !== authStudentId) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own dashboard."
            });
        }

        const studentId = authStudentId;

        const [studentRows] = await db.query(
            `SELECT
                id,
                name,
                email,
                mobile,
                hostel_fee,
                photo,
                parent_email,
                college,
                course,
                hostel
             FROM students
             WHERE id = ?
             LIMIT 1`,
            [studentId]
        );

        if (studentRows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Student not found."
            });
        }

        const student = {
            ...studentRows[0],
            status: "Active Student"
        };

        const [
            [allocationRows],
            [leaveRows],
            [gatePassRows],
            [feeInvoiceRows],
            [feePaymentRows],
            [feeReceiptRows],
            [complaintRows],
            [cricketRows],
            [notificationRows]
        ] = await Promise.all([
            db.query(
                `SELECT
                    ra.id,
                    ra.room_id,
                    ra.bed_no,
                    ra.allocation_date,
                    ra.status,
                    ra.created_at,
                    r.room_no,
                    r.block,
                    r.total_beds,
                    r.hostel
                 FROM room_allocation ra
                 INNER JOIN rooms r ON ra.room_id = r.id
                 WHERE ra.student_id = ?
                 ORDER BY ra.id DESC`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    from_date,
                    to_date,
                    reason,
                    status,
                    created_at
                 FROM leave_requests
                 WHERE student_id = ?
                 ORDER BY id DESC`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    purpose,
                    destination,
                    out_date,
                    return_date,
                    rector,
                    otp_verified,
                    otp_verified_at,
                    security_exit,
                    security_exit_time,
                    security_entry,
                    security_entry_time,
                    created_at
                 FROM gate_pass
                 WHERE student_id = ?
                 ORDER BY id DESC`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    invoice_no,
                    invoice_number,
                    academic_year,
                    semester,
                    semester_number,
                    issue_date,
                    due_date,
                    total_amount,
                    paid_amount,
                    balance_amount,
                    status,
                    created_at
                 FROM fee_invoices
                 WHERE student_id = ?
                 ORDER BY semester_number DESC, id DESC`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    invoice_id,
                    amount,
                    payment_method,
                    payment_date,
                    receipt_no,
                    status,
                    created_at
                 FROM fee_payments
                 WHERE student_id = ?
                 ORDER BY id DESC
                 LIMIT 15`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    receipt_no,
                    receipt_number,
                    amount,
                    payment_date,
                    issued_at
                 FROM fee_receipts
                 WHERE student_id = ?
                 ORDER BY id DESC
                 LIMIT 15`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    complaint_code,
                    category,
                    subject,
                    assigned_staff_name,
                    assigned_at,
                    status,
                    resolution_marked_at,
                    otp_verified,
                    otp_verified_at,
                    closed_at,
                    rating,
                    rated_at,
                    created_at
                 FROM complaints
                 WHERE student_id = ?
                 ORDER BY id DESC`,
                [studentId]
            ),
            db.query(
                `SELECT
                    cb.id,
                    cb.booking_date,
                    cb.start_time,
                    cb.end_time,
                    cb.total_amount,
                    cb.booking_status,
                    cb.payment_status,
                    cb.approved_at,
                    cb.rejected_at,
                    cb.created_at,
                    cg.name AS ground_name
                 FROM cricket_bookings cb
                 LEFT JOIN cricket_grounds cg ON cg.id = cb.ground_id
                 WHERE cb.student_id = ?
                 ORDER BY cb.id DESC
                 LIMIT 15`,
                [studentId]
            ),
            db.query(
                `SELECT
                    id,
                    title,
                    message,
                    type,
                    status,
                    notification_date
                 FROM notifications
                 WHERE student_id = ?
                 ORDER BY notification_date DESC, id DESC
                 LIMIT 15`,
                [studentId]
            )
        ]);

        // Active room allocation
        const activeAlloc = allocationRows.find((row) => row.status === "Allocated") || null;
        const room = activeAlloc
            ? {
                  ...activeAlloc,
                  room_type:
                      Number(activeAlloc.total_beds) === 1
                          ? "Single Seater"
                          : Number(activeAlloc.total_beds) > 1
                            ? `${activeAlloc.total_beds}-Sharing Room`
                            : null
              }
            : null;

        // Leave summary
        const leaveSummary = {
            total: leaveRows.length,
            approved: leaveRows.filter((l) => l.status === "Approved").length,
            pending: leaveRows.filter((l) => l.status === "Pending").length,
            rejected: leaveRows.filter((l) => l.status === "Rejected").length
        };

        // Gate pass summary
        const gatePassSummary = {
            total: gatePassRows.length,
            approved: gatePassRows.filter((g) => g.rector === "Approved").length,
            pending: gatePassRows.filter((g) => g.rector === "Pending").length,
            used: gatePassRows.filter(
                (g) => g.security_exit === "Yes" || g.security_entry === "Yes"
            ).length
        };

        // Fees summary (excluding Cancelled invoices for payable balance calculations)
        const activeInvoices = feeInvoiceRows.filter((inv) => inv.status !== "Cancelled");
        const totalFeeAmount = activeInvoices.reduce(
            (sum, inv) => sum + Number(inv.total_amount || 0),
            0
        );
        const totalPaidAmount = activeInvoices.reduce(
            (sum, inv) => sum + Number(inv.paid_amount || 0),
            0
        );
        const totalBalanceAmount = activeInvoices.reduce(
            (sum, inv) => sum + Number(inv.balance_amount || 0),
            0
        );

        let feeStatus = "No Invoices";
        let feePeriodLabel = "No active invoice";
        if (activeInvoices.length > 0) {
            const focusInvoice =
                activeInvoices.find((inv) => Number(inv.balance_amount || 0) > 0) ||
                activeInvoices[0];

            const semLabel = focusInvoice.semester_number
                ? `Semester ${focusInvoice.semester_number}`
                : focusInvoice.semester || "Fee Period";
            feePeriodLabel = focusInvoice.academic_year
                ? `${semLabel} · ${focusInvoice.academic_year}`
                : semLabel;

            if (totalBalanceAmount <= 0) {
                feeStatus = "Paid";
            } else if (activeInvoices.some((inv) => inv.status === "Overdue")) {
                feeStatus = "Overdue";
            } else if (
                totalPaidAmount > 0 ||
                activeInvoices.some((inv) => inv.status === "Partially Paid")
            ) {
                feeStatus = "Partially Paid";
            } else {
                feeStatus = "Pending";
            }
        }

        const feesSummary = {
            totalInvoices: activeInvoices.length,
            totalAmount: Number(totalFeeAmount.toFixed(2)),
            paidAmount: Number(totalPaidAmount.toFixed(2)),
            balanceAmount: Number(totalBalanceAmount.toFixed(2)),
            status: feeStatus,
            periodLabel: feePeriodLabel
        };

        // Complaints summary
        const complaintSummary = {
            total: complaintRows.length,
            active: complaintRows.filter((c) => c.status !== "Closed").length,
            closed: complaintRows.filter((c) => c.status === "Closed").length
        };

        // Announcements (gracefully handle if announcements table not migrated yet)
        let latestAnnouncements = [];
        let unreadAnnouncementsCount = 0;
        let allStudentAnnouncements = [];
        try {
            allStudentAnnouncements = await getRecipientFeed({
                recipientRole: "student",
                userId: studentId
            });
            latestAnnouncements = allStudentAnnouncements.slice(0, 3);
            unreadAnnouncementsCount = await getRecipientUnreadCount({
                recipientRole: "student",
                userId: studentId
            });
        } catch (annErr) {
            if (
                annErr.code !== "ER_NO_SUCH_TABLE" &&
                annErr.code !== "ER_BAD_FIELD_ERROR"
            ) {
                throw annErr;
            }
        }

        const unreadNotificationsCount = notificationRows.filter(
            (n) => n.status === "Unread"
        ).length;

        // Unified Activity Feed from actual verified database events only
        const activities = [];

        allocationRows.forEach((alloc) => {
            const ts = toIsoTimestamp(alloc.created_at || alloc.allocation_date);
            if (!ts) return;
            const isAllocated = alloc.status === "Allocated";
            activities.push({
                id: `room-alloc-${alloc.id}`,
                category: "room",
                title: isAllocated ? "Room Allocated" : "Room Allocation Updated",
                description: `Room ${alloc.room_no} (${alloc.block}), Bed ${alloc.bed_no} in ${alloc.hostel}`,
                status: alloc.status || "Allocated",
                timestamp: ts,
                path: "/student/room"
            });
        });

        leaveRows.forEach((leave) => {
            const ts = toIsoTimestamp(leave.created_at || leave.from_date);
            if (!ts) return;
            activities.push({
                id: `leave-${leave.id}`,
                category: "leave",
                title: "Leave Request Submitted",
                description: `${formatShortDate(leave.from_date)} to ${formatShortDate(leave.to_date)}${
                    leave.reason ? ` · ${leave.reason}` : ""
                }`,
                status: leave.status || "Pending",
                timestamp: ts,
                path: "/student/leaves"
            });
        });

        gatePassRows.forEach((gp) => {
            const reqTs = toIsoTimestamp(gp.created_at);
            if (reqTs) {
                activities.push({
                    id: `gp-req-${gp.id}`,
                    category: "gatepass",
                    title: "Gate Pass Requested",
                    description: `${gp.destination || "Outpass"}${
                        gp.purpose ? ` · ${gp.purpose}` : ""
                    }`,
                    status: gp.rector || "Pending",
                    timestamp: reqTs,
                    path: `/student/gatepass/view/${gp.id}`
                });
            }

            if (gp.otp_verified === "Yes" && gp.otp_verified_at) {
                const otpTs = toIsoTimestamp(gp.otp_verified_at);
                if (otpTs) {
                    activities.push({
                        id: `gp-otp-${gp.id}`,
                        category: "gatepass",
                        title: "Parent OTP Verified",
                        description: `Parent verification completed for ${gp.destination || "gate pass"}`,
                        status: "Verified",
                        timestamp: otpTs,
                        path: `/student/gatepass/view/${gp.id}`
                    });
                }
            }

            if (gp.security_exit === "Yes" && gp.security_exit_time) {
                const exitTs = toIsoTimestamp(gp.security_exit_time);
                if (exitTs) {
                    activities.push({
                        id: `gp-exit-${gp.id}`,
                        category: "gatepass",
                        title: "Gate Pass Exit Verified",
                        description: `Hostel exit recorded for ${gp.destination || "gate pass"}`,
                        status: "Exited",
                        timestamp: exitTs,
                        path: `/student/gatepass/view/${gp.id}`
                    });
                }
            }

            if (gp.security_entry === "Yes" && gp.security_entry_time) {
                const entryTs = toIsoTimestamp(gp.security_entry_time);
                if (entryTs) {
                    activities.push({
                        id: `gp-entry-${gp.id}`,
                        category: "gatepass",
                        title: "Hostel Return Recorded",
                        description: `Security entry verified for ${gp.destination || "gate pass"}`,
                        status: "Returned",
                        timestamp: entryTs,
                        path: `/student/gatepass/view/${gp.id}`
                    });
                }
            }
        });

        complaintRows.forEach((cmp) => {
            const code = cmp.complaint_code || `CMP-${cmp.id}`;
            const createdTs = toIsoTimestamp(cmp.created_at);
            if (createdTs) {
                activities.push({
                    id: `cmp-created-${cmp.id}`,
                    category: "complaint",
                    title: "Complaint Submitted",
                    description: `${code} · ${cmp.subject || cmp.category || "Hostel issue"}`,
                    status: cmp.status || "Submitted",
                    timestamp: createdTs,
                    path: `/student/complaints/view/${cmp.id}`
                });
            }

            if (cmp.assigned_at) {
                const assignedTs = toIsoTimestamp(cmp.assigned_at);
                if (assignedTs) {
                    activities.push({
                        id: `cmp-assigned-${cmp.id}`,
                        category: "complaint",
                        title: "Maintenance Staff Assigned",
                        description: `${code} assigned to ${cmp.assigned_staff_name || "maintenance staff"}`,
                        status: "Assigned",
                        timestamp: assignedTs,
                        path: `/student/complaints/view/${cmp.id}`
                    });
                }
            }

            if (cmp.resolution_marked_at) {
                const resTs = toIsoTimestamp(cmp.resolution_marked_at);
                if (resTs) {
                    activities.push({
                        id: `cmp-resolved-${cmp.id}`,
                        category: "complaint",
                        title: "Complaint Resolution Marked",
                        description: `${code} is awaiting student OTP confirmation`,
                        status: "OTP Verification",
                        timestamp: resTs,
                        path: `/student/complaints/view/${cmp.id}`
                    });
                }
            }

            if (cmp.closed_at) {
                const closedTs = toIsoTimestamp(cmp.closed_at);
                if (closedTs) {
                    activities.push({
                        id: `cmp-closed-${cmp.id}`,
                        category: "complaint",
                        title: "Complaint Closed",
                        description: `${code} closed after OTP verification`,
                        status: "Closed",
                        timestamp: closedTs,
                        path: `/student/complaints/view/${cmp.id}`
                    });
                }
            }
        });

        feeInvoiceRows.forEach((inv) => {
            const ts = toIsoTimestamp(inv.created_at || inv.issue_date);
            if (!ts) return;
            const invLabel = inv.invoice_number || inv.invoice_no || `INV-${inv.id}`;
            activities.push({
                id: `fee-inv-${inv.id}`,
                category: "fees",
                title: "Fee Invoice Generated",
                description: `${invLabel} · ₹${Number(inv.total_amount || 0).toLocaleString("en-IN")}`,
                status: inv.status || "Pending",
                timestamp: ts,
                path: "/student/fees"
            });
        });

        feePaymentRows.forEach((pay) => {
            const ts = toIsoTimestamp(pay.payment_date || pay.created_at);
            if (!ts) return;
            activities.push({
                id: `fee-pay-${pay.id}`,
                category: "fees",
                title:
                    pay.status === "Success"
                        ? "Fee Payment Completed"
                        : `Fee Payment ${pay.status}`,
                description: `₹${Number(pay.amount || 0).toLocaleString("en-IN")} via ${
                    pay.payment_method || "Online"
                }${pay.receipt_no ? ` · ${pay.receipt_no}` : ""}`,
                status: pay.status || "Pending",
                timestamp: ts,
                path: "/student/fees"
            });
        });

        feeReceiptRows.forEach((rec) => {
            const ts = toIsoTimestamp(rec.issued_at || rec.payment_date);
            if (!ts) return;
            const recLabel = rec.receipt_number || rec.receipt_no || `REC-${rec.id}`;
            activities.push({
                id: `fee-rec-${rec.id}`,
                category: "fees",
                title: "Fee Receipt Generated",
                description: `${recLabel} · ₹${Number(rec.amount || 0).toLocaleString("en-IN")}`,
                status: "Issued",
                timestamp: ts,
                path: "/student/fees"
            });
        });

        cricketRows.forEach((cb) => {
            const bookedTs = toIsoTimestamp(cb.created_at);
            if (bookedTs) {
                activities.push({
                    id: `cricket-book-${cb.id}`,
                    category: "cricket",
                    title: "Cricket Box Booked",
                    description: `${cb.ground_name || "Cricket Ground"} on ${formatShortDate(
                        cb.booking_date
                    )}`,
                    status: cb.booking_status || "Pending Approval",
                    timestamp: bookedTs,
                    path: `/student/cricket-box/bookings/${cb.id}`
                });
            }

            if (cb.approved_at) {
                const appTs = toIsoTimestamp(cb.approved_at);
                if (appTs) {
                    activities.push({
                        id: `cricket-app-${cb.id}`,
                        category: "cricket",
                        title: "Cricket Booking Confirmed",
                        description: `${cb.ground_name || "Cricket Ground"} on ${formatShortDate(
                            cb.booking_date
                        )}`,
                        status: "Confirmed",
                        timestamp: appTs,
                        path: `/student/cricket-box/bookings/${cb.id}`
                    });
                }
            }

            if (cb.rejected_at) {
                const rejTs = toIsoTimestamp(cb.rejected_at);
                if (rejTs) {
                    activities.push({
                        id: `cricket-rej-${cb.id}`,
                        category: "cricket",
                        title: "Cricket Booking Rejected",
                        description: `${cb.ground_name || "Cricket Ground"} on ${formatShortDate(
                            cb.booking_date
                        )}`,
                        status: "Rejected",
                        timestamp: rejTs,
                        path: `/student/cricket-box/bookings/${cb.id}`
                    });
                }
            }
        });

        allStudentAnnouncements.slice(0, 10).forEach((ann) => {
            const ts = toIsoTimestamp(ann.published_at || ann.created_at);
            if (!ts) return;
            activities.push({
                id: `ann-${ann.id}`,
                category: "announcement",
                title: "Announcement Received",
                description: ann.title || "New hostel announcement",
                status: ann.is_read ? "Read" : "Unread",
                timestamp: ts,
                path: `/student/announcements/view/${ann.id}`
            });
        });

        notificationRows.forEach((notif) => {
            const ts = toIsoTimestamp(notif.notification_date);
            if (!ts) return;
            activities.push({
                id: `notif-${notif.id}`,
                category: "notification",
                title: notif.title || "Notification",
                description: notif.message || "",
                status: notif.status || "Unread",
                timestamp: ts,
                path: "/student/notifications"
            });
        });

        activities.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));

        return res.json({
            success: true,
            student,
            room,
            leaveRequests: leaveRows.slice(0, 5),
            summaries: {
                leave: leaveSummary,
                gatePass: gatePassSummary,
                fees: feesSummary,
                complaints: complaintSummary
            },
            announcements: latestAnnouncements,
            unreadNotificationsCount,
            unreadAnnouncementsCount,
            totalUnreadBellCount: unreadNotificationsCount + unreadAnnouncementsCount,
            activities
        });
    } catch (error) {
        console.error("Get Student Dashboard Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch student dashboard.",
            error: error.message
        });
    }
};


// ===============================
// GET STUDENT ROOM + ROOMMATES
// ===============================
const getStudentRoom = async (req, res) => {
    try {
        const studentId = req.params.id;

        const [roomRows] = await db.query(
            `SELECT
                ra.id AS allocation_id,
                ra.student_id,
                ra.room_id,
                ra.bed_no,
                ra.allocation_date,
                ra.status,
                r.room_no,
                r.block,
                r.total_beds,
                r.hostel
             FROM room_allocation ra
             INNER JOIN rooms r ON ra.room_id = r.id
             WHERE ra.student_id = ?
             AND ra.status = 'Allocated'
             ORDER BY ra.id DESC
             LIMIT 1`,
            [studentId]
        );

        if (roomRows.length === 0) {
            return res.json({
                success: true,
                room: null,
                roommates: [],
                message: "No room allocated."
            });
        }

        const room = roomRows[0];

        const [roommateRows] = await db.query(
            `SELECT
                s.id,
                s.name,
                s.email,
                s.mobile,
                s.photo,
                ra.bed_no,
                ra.allocation_date,
                ra.status
             FROM room_allocation ra
             INNER JOIN students s
                ON ra.student_id = s.id
             WHERE ra.room_id = ?
             AND ra.status = 'Allocated'
             AND ra.student_id != ?
             ORDER BY ra.bed_no ASC`,
            [room.room_id, studentId]
        );

        res.json({
            success: true,
            room: {
                allocation_id: room.allocation_id,
                student_id: room.student_id,
                room_id: room.room_id,
                bed_no: room.bed_no,
                allocation_date: room.allocation_date,
                status: room.status,
                room_no: room.room_no,
                block: room.block,
                total_beds: room.total_beds,
                hostel: room.hostel,
                roommates: roommateRows
            }
        });

    } catch (error) {
        console.error("Get Student Room Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch room details.",
            error: error.message
        });
    }
};


// ===============================
// GET & APPLY STUDENT LEAVE REQUESTS
// ===============================
const getStudentLeaves = async (req, res) => {
    try {
        const authStudentId = getAuthenticatedStudentId(req);
        const paramStudentId = req.params.id ? Number(req.params.id) : null;

        if (req.user && authStudentId && paramStudentId && paramStudentId !== authStudentId) {
            return res.status(403).json({
                success: false,
                message: "Access denied. You can only view your own leave requests."
            });
        }

        const studentId = authStudentId || paramStudentId;
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const [rows] = await db.query(
            `SELECT
                id,
                student_id,
                from_date,
                to_date,
                reason,
                status,
                created_at
             FROM leave_requests
             WHERE student_id = ?
             ORDER BY id DESC`,
            [studentId]
        );

        return res.json({
            success: true,
            leaves: rows
        });
    } catch (error) {
        console.error("Get Student Leaves Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch leave requests.",
            error: error.message
        });
    }
};

const createStudentLeave = async (req, res) => {
    try {
        const studentId = getAuthenticatedStudentId(req);
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const fromDate = String(req.body.from_date || "").trim();
        const toDate = String(req.body.to_date || "").trim();
        const reason = String(req.body.reason || "").trim();

        if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
            return res.status(400).json({
                success: false,
                message: "Please provide valid From and To dates."
            });
        }

        if (fromDate > toDate) {
            return res.status(400).json({
                success: false,
                message: "Return (To) date cannot be earlier than From date."
            });
        }

        if (reason.length < 5) {
            return res.status(400).json({
                success: false,
                message: "Please provide a clear reason (at least 5 characters)."
            });
        }

        const [result] = await db.query(
            `INSERT INTO leave_requests (student_id, reason, from_date, to_date, status)
             VALUES (?, ?, ?, ?, 'Pending')`,
            [studentId, reason, fromDate, toDate]
        );

        const [[created]] = await db.query(
            `SELECT id, student_id, from_date, to_date, reason, status, created_at
             FROM leave_requests
             WHERE id = ?`,
            [result.insertId]
        );

        return res.status(201).json({
            success: true,
            message: "Leave request submitted successfully.",
            leave: created
        });
    } catch (error) {
        console.error("Create Student Leave Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to submit leave request.",
            error: error.message
        });
    }
};


// ===============================
// STUDENT NOTIFICATIONS
// ===============================
const getStudentNotifications = async (req, res) => {
    try {
        const studentId = getAuthenticatedStudentId(req);
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const [rows] = await db.query(
            `SELECT
                id,
                student_id,
                title,
                message,
                type,
                status,
                notification_date
             FROM notifications
             WHERE student_id = ?
             ORDER BY notification_date DESC, id DESC`,
            [studentId]
        );

        const unreadCount = rows.filter((r) => r.status === "Unread").length;

        return res.json({
            success: true,
            notifications: rows,
            unreadCount
        });
    } catch (error) {
        console.error("Get Student Notifications Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load notifications.",
            error: error.message
        });
    }
};

const getStudentNotificationsUnreadCount = async (req, res) => {
    try {
        const studentId = getAuthenticatedStudentId(req);
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const [[row]] = await db.query(
            `SELECT COUNT(*) AS unreadCount
             FROM notifications
             WHERE student_id = ? AND status = 'Unread'`,
            [studentId]
        );

        return res.json({
            success: true,
            unreadCount: Number(row?.unreadCount || 0)
        });
    } catch (error) {
        console.error("Get Student Notifications Unread Count Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to load unread notification count."
        });
    }
};

const markStudentNotificationRead = async (req, res) => {
    try {
        const studentId = getAuthenticatedStudentId(req);
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        const notifId = Number(req.params.id);
        if (!Number.isInteger(notifId) || notifId <= 0) {
            return res.status(400).json({
                success: false,
                message: "Invalid notification ID."
            });
        }

        await db.query(
            `UPDATE notifications
             SET status = 'Read'
             WHERE id = ? AND student_id = ?`,
            [notifId, studentId]
        );

        return res.json({
            success: true,
            message: "Notification marked as read."
        });
    } catch (error) {
        console.error("Mark Notification Read Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update notification."
        });
    }
};

const markAllStudentNotificationsRead = async (req, res) => {
    try {
        const studentId = getAuthenticatedStudentId(req);
        if (!studentId) {
            return res.status(401).json({
                success: false,
                message: "Student authentication required."
            });
        }

        await db.query(
            `UPDATE notifications
             SET status = 'Read'
             WHERE student_id = ? AND status = 'Unread'`,
            [studentId]
        );

        return res.json({
            success: true,
            message: "All notifications marked as read."
        });
    } catch (error) {
        console.error("Mark All Notifications Read Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update notifications."
        });
    }
};


// ===============================
// GET STUDENT ATTENDANCE
// ===============================
const getStudentAttendance = async (req, res) => {
    try {
        const studentId = req.params.id;

        const [rows] = await db.query(
            `SELECT
                id,
                student_id,
                attendance_date,
                status,
                created_at
             FROM attendance
             WHERE student_id = ?
             ORDER BY attendance_date DESC`,
            [studentId]
        );

        res.json({
            success: true,
            attendance: rows
        });

    } catch (error) {
        console.error("Get Student Attendance Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch attendance.",
            error: error.message
        });
    }
};


// ===============================
// GET STUDENT COMPLAINTS
// ===============================
const getStudentComplaints = async (req, res) => {
    try {
        const studentId = req.params.id;

        const [rows] = await db.query(
            `SELECT
                id,
                student_id,
                subject,
                description,
                status,
                created_at
             FROM complaints
             WHERE student_id = ?
             ORDER BY id DESC`,
            [studentId]
        );

        res.json({
            success: true,
            complaints: rows
        });

    } catch (error) {
        console.error("Get Student Complaints Error:", error);

        res.status(500).json({
            success: false,
            message: "Failed to fetch complaints.",
            error: error.message
        });
    }
};


// ===============================
// EXPORTS
// ===============================
module.exports = {
    getStudentProfile,
    updateStudentProfile,
    getStudentDashboard,
    getStudentRoom,
    getStudentLeaves,
    createStudentLeave,
    getStudentNotifications,
    getStudentNotificationsUnreadCount,
    markStudentNotificationRead,
    markAllStudentNotificationsRead,
    getStudentAttendance,
    getStudentComplaints
};
