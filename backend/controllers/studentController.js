const operations = require("../operations/studentController");
const fs = require("fs");
const path = require("path");
const db = require("../config/database");
const records = require("../config/records");
const {
  assertSafeBodyStrings,
  normalizeOptionalString,
  validateDateOfBirth,
  validateGender,
  validateRelationship,
  validateOptionalMobile,
} = require("../utils/studentProfileValidation");
const { getRecipientFeed, getRecipientUnreadCount } = require("../services/announcementService");
const { evaluateBookingLifecycle } = require("../utils/cricketHelpers");

const RESTRICTED_PROFILE_FIELDS = [
  "id",
  "_id",
  "student_id",
  "college",
  "course",
  "admission_year",
  "current_semester",
  "semester",
  "hostel",
  "hostel_name",
  "hostel_fee",
  "room_no",
  "room_number",
  "block",
  "bed_no",
  "room_type",
  "allocation_date",
  "parent_email",
  "status",
  "admission_status",
  "portal_restricted",
  "session_version",
  "cancelled_at",
  "role",
  "password",
  "confirm_password",
  "created_at",
  "updated_at",
];

const removeFileQuietly = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // Ignore cleanup errors for missing files
  }
};

const validateUploadedImageMagicBytes = async (filePath) => {
  let handle;
  try {
    handle = await fs.promises.open(filePath, "r");
    const buf = Buffer.alloc(12);
    const { bytesRead } = await handle.read(buf, 0, 12, 0);
    if (bytesRead < 4) return false;

    const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    const isPng =
      bytesRead >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a;
    const isWebp =
      bytesRead >= 12 &&
      buf.slice(0, 4).toString("ascii") === "RIFF" &&
      buf.slice(8, 12).toString("ascii") === "WEBP";

    return isJpeg || isPng || isWebp;
  } catch {
    return false;
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }
};

const fetchEnrichedStudentProfile = async (studentId) => {
  const [[studentRows], [roomRows], [invoiceRows]] = await Promise.all([
    db.run(operations.readStudents19, [studentId]),
    db.run(operations.readRoomAllocation12, [studentId]),
    db.run(operations.readFeeInvoices15, [studentId]),
  ]);

  if (studentRows.length === 0) return null;

  const base = studentRows[0];
  const activeRoom = roomRows[0] || null;
  const latestInvoice = invoiceRows[0] || null;

  const totalBeds = Number(activeRoom?.total_beds || 0);
  const derivedRoomType = totalBeds === 1 ? "Single Seater" : totalBeds > 1 ? `${totalBeds}-Sharing` : null;

  const explicitSem =
    base.current_semester !== null && base.current_semester !== undefined && String(base.current_semester).trim() !== ""
      ? Number(String(base.current_semester).replace(/^semester\s+/i, "").trim())
      : null;

  const currentSemester =
    Number.isInteger(explicitSem) && explicitSem >= 1 && explicitSem <= 12
      ? `Semester ${explicitSem}`
      : latestInvoice?.semester_number
        ? `Semester ${latestInvoice.semester_number}`
        : latestInvoice?.semester || null;

  return {
    ...base,
    date_of_birth: base.date_of_birth ?? null,
    gender: base.gender ?? null,
    permanent_address: base.address ?? null,
    address: base.address ?? null,
    admission_year: base.admission_year ?? null,
    guardian_name: base.parent_name ?? null,
    parent_name: base.parent_name ?? null,
    guardian_mobile: base.parent_mobile ?? null,
    parent_mobile: base.parent_mobile ?? null,
    parent_email: base.parent_email ?? null,
    guardian_relationship: base.guardian_relationship ?? null,
    status: base.status || "Active",
    role: "student",
    room_no: activeRoom?.room_no || null,
    block: activeRoom?.block || null,
    bed_no: activeRoom?.bed_no || null,
    allocation_date: activeRoom?.allocation_date || null,
    hostel: activeRoom?.room_hostel || base.hostel || null,
    room_type: derivedRoomType,
    current_semester: currentSemester,
    current_semester_number:
      Number.isInteger(explicitSem) && explicitSem >= 1 && explicitSem <= 12
        ? explicitSem
        : latestInvoice?.semester_number
          ? Number(latestInvoice.semester_number)
          : null,
  };
};

const formatShortDate = (val) => {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val);
  return d.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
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
    const authStudentId = getAuthenticatedStudentId(req);
    if (!authStudentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (req.params.id && Number(req.params.id) !== authStudentId) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You can only view your own profile.",
      });
    }

    const profile = await fetchEnrichedStudentProfile(authStudentId);
    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    return res.json({
      success: true,
      student: profile,
    });
  } catch (error) {
    console.error("Get Student Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch student profile.",
    });
  }
};

// ===============================
// UPDATE STUDENT PROFILE
// ===============================
const updateStudentProfile = async (req, res) => {
  const uploadedPath = req.file?.path || null;

  try {
    const authStudentId = getAuthenticatedStudentId(req);
    if (!authStudentId) {
      await removeFileQuietly(uploadedPath);
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (req.params.id && Number(req.params.id) !== authStudentId) {
      await removeFileQuietly(uploadedPath);
      return res.status(403).json({
        success: false,
        message: "Access denied. You can only modify your own profile.",
      });
    }

    const attemptedRestricted = RESTRICTED_PROFILE_FIELDS.filter(
      (key) => req.body && Object.prototype.hasOwnProperty.call(req.body, key),
    );
    if (attemptedRestricted.length > 0) {
      await removeFileQuietly(uploadedPath);
      return res.status(403).json({
        success: false,
        message: `Modification of restricted profile fields is not allowed: ${attemptedRestricted.join(", ")}.`,
      });
    }

    const [[existingRows]] = await Promise.all([db.run(operations.readStudents20, [authStudentId])]);

    if (existingRows.length === 0) {
      await removeFileQuietly(uploadedPath);
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const current = existingRows[0];
    const safeErr = assertSafeBodyStrings(req.body, [
      "name",
      "email",
      "mobile",
      "date_of_birth",
      "gender",
      "permanent_address",
      "address",
      "guardian_name",
      "parent_name",
      "guardian_mobile",
      "parent_mobile",
      "guardian_relationship",
    ]);
    if (safeErr) {
      await removeFileQuietly(uploadedPath);
      return res.status(400).json({ success: false, message: safeErr });
    }

    const isPhotoOnlyUpdate =
      Boolean(req.file) &&
      req.body?.name === undefined &&
      req.body?.email === undefined &&
      req.body?.mobile === undefined &&
      req.body?.date_of_birth === undefined &&
      req.body?.gender === undefined &&
      req.body?.permanent_address === undefined &&
      req.body?.address === undefined &&
      req.body?.guardian_name === undefined &&
      req.body?.parent_name === undefined &&
      req.body?.guardian_mobile === undefined &&
      req.body?.parent_mobile === undefined &&
      req.body?.guardian_relationship === undefined;

    let nextName = current.name;
    let nextEmail = current.email;
    let nextMobile = current.mobile;
    let nextDob = current.date_of_birth ?? null;
    let nextGender = current.gender ?? null;
    let nextAddress = current.address ?? null;
    let nextParentName = current.parent_name ?? null;
    let nextParentMobile = current.parent_mobile ?? null;
    let nextRelationship = current.guardian_relationship ?? null;

    if (!isPhotoOnlyUpdate) {
      nextName = String(req.body?.name ?? current.name ?? "")
        .replace(/\s+/g, " ")
        .trim();
      nextEmail = String(req.body?.email ?? current.email ?? "")
        .trim()
        .toLowerCase();
      nextMobile = String(req.body?.mobile ?? current.mobile ?? "").trim();

      if (!nextName) {
        await removeFileQuietly(uploadedPath);
        return res.status(400).json({ success: false, message: "Full name is required." });
      }
      if (nextName.length < 2 || nextName.length > 100) {
        await removeFileQuietly(uploadedPath);
        return res.status(400).json({
          success: false,
          message: "Full name must be between 2 and 100 characters.",
        });
      }
      if (!nextEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(nextEmail) || nextEmail.length > 150) {
        await removeFileQuietly(uploadedPath);
        return res.status(400).json({ success: false, message: "Please provide a valid email address." });
      }
      if (!/^\d{10}$/.test(nextMobile)) {
        await removeFileQuietly(uploadedPath);
        return res.status(400).json({
          success: false,
          message: "Mobile number must be exactly 10 numeric digits.",
        });
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, "date_of_birth")) {
        const dobRes = validateDateOfBirth(req.body.date_of_birth);
        if (dobRes.error) {
          await removeFileQuietly(uploadedPath);
          return res.status(400).json({ success: false, message: dobRes.error });
        }
        nextDob = dobRes.value;
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, "gender")) {
        const gRes = validateGender(req.body.gender);
        if (gRes.error) {
          await removeFileQuietly(uploadedPath);
          return res.status(400).json({ success: false, message: gRes.error });
        }
        nextGender = gRes.value;
      }

      if (
        Object.prototype.hasOwnProperty.call(req.body || {}, "permanent_address") ||
        Object.prototype.hasOwnProperty.call(req.body || {}, "address")
      ) {
        nextAddress = normalizeOptionalString(
          req.body.permanent_address !== undefined ? req.body.permanent_address : req.body.address,
        );
      }

      if (
        Object.prototype.hasOwnProperty.call(req.body || {}, "guardian_name") ||
        Object.prototype.hasOwnProperty.call(req.body || {}, "parent_name")
      ) {
        nextParentName = normalizeOptionalString(
          req.body.guardian_name !== undefined ? req.body.guardian_name : req.body.parent_name,
        );
      }

      if (
        Object.prototype.hasOwnProperty.call(req.body || {}, "guardian_mobile") ||
        Object.prototype.hasOwnProperty.call(req.body || {}, "parent_mobile")
      ) {
        const gmRes = validateOptionalMobile(
          req.body.guardian_mobile !== undefined ? req.body.guardian_mobile : req.body.parent_mobile,
          "Guardian mobile number",
        );
        if (gmRes.error) {
          await removeFileQuietly(uploadedPath);
          return res.status(400).json({ success: false, message: gmRes.error });
        }
        nextParentMobile = gmRes.value;
      }

      if (Object.prototype.hasOwnProperty.call(req.body || {}, "guardian_relationship")) {
        const relRes = validateRelationship(req.body.guardian_relationship);
        if (relRes.error) {
          await removeFileQuietly(uploadedPath);
          return res.status(400).json({ success: false, message: relRes.error });
        }
        nextRelationship = relRes.value;
      }

      const emailChanged =
        nextEmail !==
        String(current.email || "")
          .trim()
          .toLowerCase();
      const mobileChanged = nextMobile !== String(current.mobile || "").trim();

      if (emailChanged) {
        const [emailRows] = await db.run(operations.readStudents21, [nextEmail, authStudentId]);
        if (emailRows.length > 0) {
          await removeFileQuietly(uploadedPath);
          return res.status(409).json({
            success: false,
            message: "This email address is already registered to another account.",
          });
        }
      }

      if (mobileChanged) {
        const [mobileRows] = await db.run(operations.readStudents22, [nextMobile, authStudentId]);
        if (mobileRows.length > 0) {
          await removeFileQuietly(uploadedPath);
          return res.status(409).json({
            success: false,
            message: "This mobile number is already registered to another account.",
          });
        }
      }
    }

    let nextPhoto = current.photo;
    if (req.file) {
      const validMagic = await validateUploadedImageMagicBytes(req.file.path);
      if (!validMagic) {
        await removeFileQuietly(uploadedPath);
        return res.status(400).json({
          success: false,
          message: "Invalid image file content. Please upload a genuine JPG, JPEG, PNG or WEBP image.",
        });
      }
      nextPhoto = `uploads/students/${req.file.filename}`;
    }

    await records.write("students", {
      id: authStudentId,
      update: {
        name: nextName,
        email: nextEmail,
        mobile: nextMobile,
        photo: nextPhoto,
        date_of_birth: nextDob,
        gender: nextGender,
        address: nextAddress,
        parent_name: nextParentName,
        parent_mobile: nextParentMobile,
        guardian_relationship: nextRelationship,
      },
    });

    // Safely clean up replaced student photo file inside uploads/students
    if (req.file && current.photo && current.photo !== nextPhoto) {
      const normalizedOld = String(current.photo).replace(/^\/+/, "");
      const oldBasename = path.basename(normalizedOld);
      if (oldBasename && oldBasename !== req.file.filename) {
        const uploadsDir = path.resolve(__dirname, "../uploads/students");
        const oldPath = path.resolve(uploadsDir, oldBasename);
        if (oldPath.startsWith(uploadsDir + path.sep)) {
          await removeFileQuietly(oldPath);
        }
      }
    }

    const updatedProfile = await fetchEnrichedStudentProfile(authStudentId);

    return res.json({
      success: true,
      message: isPhotoOnlyUpdate ? "Profile photo updated successfully." : "Profile updated successfully.",
      student: updatedProfile,
    });
  } catch (error) {
    await removeFileQuietly(uploadedPath);
    console.error("Update Student Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update student profile.",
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
        message: "Student authentication required.",
      });
    }

    const paramId = req.params.id ? Number(req.params.id) : authStudentId;
    if (req.params.id && paramId !== authStudentId) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You can only view your own dashboard.",
      });
    }

    const studentId = authStudentId;

    const [studentRows] = await db.run(operations.readStudents23, [studentId]);

    if (studentRows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Student not found.",
      });
    }

    const student = {
      ...studentRows[0],
      status: "Active Student",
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
      [notificationRows],
    ] = await Promise.all([
      db.run(operations.readRoomAllocation13, [studentId]),
      db.run(operations.readLeaveRequests2, [studentId]),
      db.run(operations.readGatePass20, [studentId]),
      db.run(operations.readFeeInvoices16, [studentId]),
      db.run(operations.readFeePayments9, [studentId]),
      db.run(operations.readFeeReceipts2, [studentId]),
      db.run(operations.readComplaints35, [studentId]),
      db.run(operations.readCricketBookings13, [studentId]),
      db.run(operations.readNotifications1, [studentId]),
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
                : null,
        }
      : null;

    // Leave summary
    const leaveSummary = {
      total: leaveRows.length,
      approved: leaveRows.filter((l) => l.status === "Approved").length,
      pending: leaveRows.filter((l) => l.status === "Pending").length,
      rejected: leaveRows.filter((l) => l.status === "Rejected").length,
    };

    // Gate pass summary
    const gatePassSummary = {
      total: gatePassRows.length,
      approved: gatePassRows.filter((g) => g.rector === "Approved").length,
      pending: gatePassRows.filter((g) => g.rector === "Pending").length,
      used: gatePassRows.filter((g) => g.security_exit === "Yes" || g.security_entry === "Yes").length,
    };

    // Fees summary (excluding Cancelled invoices for payable balance calculations)
    const activeInvoices = feeInvoiceRows.filter((inv) => inv.status !== "Cancelled");
    const totalFeeAmount = activeInvoices.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0);
    const totalPaidAmount = activeInvoices.reduce((sum, inv) => sum + Number(inv.paid_amount || 0), 0);
    const totalBalanceAmount = activeInvoices.reduce((sum, inv) => sum + Number(inv.balance_amount || 0), 0);

    let feeStatus = "No Invoices";
    let feePeriodLabel = "No active invoice";
    if (activeInvoices.length > 0) {
      const focusInvoice =
        activeInvoices.find((inv) => Number(inv.balance_amount || 0) > 0) || activeInvoices[0];

      const semLabel = focusInvoice.semester_number
        ? `Semester ${focusInvoice.semester_number}`
        : focusInvoice.semester || "Fee Period";
      feePeriodLabel = focusInvoice.academic_year ? `${semLabel} · ${focusInvoice.academic_year}` : semLabel;

      if (totalBalanceAmount <= 0) {
        feeStatus = "Paid";
      } else if (activeInvoices.some((inv) => inv.status === "Overdue")) {
        feeStatus = "Overdue";
      } else if (totalPaidAmount > 0 || activeInvoices.some((inv) => inv.status === "Partially Paid")) {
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
      periodLabel: feePeriodLabel,
    };

    // Complaints summary
    const complaintSummary = {
      total: complaintRows.length,
      active: complaintRows.filter((c) => c.status !== "Closed").length,
      closed: complaintRows.filter((c) => c.status === "Closed").length,
    };

    // Announcements (gracefully handle if announcements table not migrated yet)
    let latestAnnouncements = [];
    let unreadAnnouncementsCount = 0;
    let allStudentAnnouncements = [];
    try {
      allStudentAnnouncements = await getRecipientFeed({
        recipientRole: "student",
        userId: studentId,
      });
      latestAnnouncements = allStudentAnnouncements.slice(0, 3);
      unreadAnnouncementsCount = await getRecipientUnreadCount({
        recipientRole: "student",
        userId: studentId,
      });
    } catch (annErr) {
      if (annErr.code !== "ER_NO_SUCH_TABLE" && annErr.code !== "ER_BAD_FIELD_ERROR") {
        throw annErr;
      }
    }

    const unreadNotificationsCount = notificationRows.filter((n) => n.status === "Unread").length;

    // Parent / Visitor requests (gracefully handle if visitor tables are not yet migrated)
    let visitorRequestsRows = [];
    let visitorMemberEvents = [];
    try {
      const [vrRows] = await db.run(operations.readVisitorRequests6, [studentId]);
      visitorRequestsRows = vrRows;

      if (vrRows.length > 0) {
        const reqIds = vrRows.map((r) => r.id);
        const placeholders = reqIds.map(() => "?").join(", ");
        const [vmRows] = await db.run(operations.readVisitorMembers8, reqIds);
        visitorMemberEvents = vmRows;
      }
    } catch (visErr) {
      if (visErr.code !== "ER_NO_SUCH_TABLE" && visErr.code !== "ER_BAD_FIELD_ERROR") {
        throw visErr;
      }
    }

    const visitorSummary = {
      total: visitorRequestsRows.length,
      pending: visitorRequestsRows.filter((v) => v.rector_status === "Pending").length,
      approved: visitorRequestsRows.filter((v) => v.rector_status === "Approved").length,
      active: visitorRequestsRows.filter((v) =>
        [
          "Awaiting Approval",
          "Awaiting Entry",
          "Partially Entered",
          "In Progress",
          "Partially Completed",
          "Overdue",
        ].includes(v.visit_status),
      ).length,
    };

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
        path: "/student/room",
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
        path: "/student/leaves",
      });
    });

    gatePassRows.forEach((gp) => {
      const reqTs = toIsoTimestamp(gp.created_at);
      if (reqTs) {
        activities.push({
          id: `gp-req-${gp.id}`,
          category: "gatepass",
          title: "Gate Pass Requested",
          description: `${gp.destination || "Outpass"}${gp.purpose ? ` · ${gp.purpose}` : ""}`,
          status: gp.rector || "Pending",
          timestamp: reqTs,
          path: `/student/gatepass/view/${gp.id}`,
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
            path: `/student/gatepass/view/${gp.id}`,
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
            path: `/student/gatepass/view/${gp.id}`,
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
            path: `/student/gatepass/view/${gp.id}`,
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
          path: `/student/complaints/view/${cmp.id}`,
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
            path: `/student/complaints/view/${cmp.id}`,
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
            path: `/student/complaints/view/${cmp.id}`,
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
            path: `/student/complaints/view/${cmp.id}`,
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
        path: "/student/fees",
      });
    });

    feePaymentRows.forEach((pay) => {
      const ts = toIsoTimestamp(pay.payment_date || pay.created_at);
      if (!ts) return;
      activities.push({
        id: `fee-pay-${pay.id}`,
        category: "fees",
        title: pay.status === "Success" ? "Fee Payment Completed" : `Fee Payment ${pay.status}`,
        description: `₹${Number(pay.amount || 0).toLocaleString("en-IN")} via ${
          pay.payment_method || "Online"
        }${pay.receipt_no ? ` · ${pay.receipt_no}` : ""}`,
        status: pay.status || "Pending",
        timestamp: ts,
        path: "/student/fees",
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
        path: "/student/fees",
      });
    });

    const nowForCricket = new Date();
    cricketRows.forEach((cb) => {
      const groundLabel = cb.ground_name || "Cricket Ground";
      const dateLabel = formatShortDate(cb.booking_date);
      const lifecycle = evaluateBookingLifecycle(cb, nowForCricket);

      const bookedTs = toIsoTimestamp(cb.created_at);
      if (bookedTs) {
        activities.push({
          id: `cricket-book-${cb.id}`,
          category: "cricket",
          title: "Cricket Box Booked",
          description: `${groundLabel} on ${dateLabel}`,
          status: cb.booking_status || "Pending Approval",
          timestamp: bookedTs,
          path: lifecycle.is_verified
            ? "/student/cricket-box/bookings"
            : `/student/cricket-box/bookings/${cb.id}`,
        });
      }

      if (cb.approved_at) {
        const appTs = toIsoTimestamp(cb.approved_at);
        if (appTs) {
          activities.push({
            id: `cricket-app-${cb.id}`,
            category: "cricket",
            title: "Cricket Booking Confirmed",
            description: `${groundLabel} on ${dateLabel}`,
            status: "Confirmed",
            timestamp: appTs,
            path: lifecycle.is_verified
              ? "/student/cricket-box/bookings"
              : `/student/cricket-box/bookings/${cb.id}`,
          });
        }
      }

      if (cb.payment_status === "Paid" && cb.paid_at) {
        const payTs = toIsoTimestamp(cb.paid_at);
        if (payTs) {
          activities.push({
            id: `cricket-pay-${cb.id}`,
            category: "cricket",
            title: "Cricket Payment Successful",
            description: `${groundLabel} · ₹${Number(cb.total_amount || 0).toLocaleString("en-IN")}`,
            status: "Paid",
            timestamp: payTs,
            path: lifecycle.is_verified
              ? "/student/cricket-box/bookings"
              : `/student/cricket-box/bookings/${cb.id}`,
          });
        }
      }

      if (lifecycle.qr_state === "USED" && cb.used_at) {
        const verTs = toIsoTimestamp(cb.used_at);
        if (verTs) {
          activities.push({
            id: `cricket-ver-${cb.id}`,
            category: "cricket",
            title: "Cricket Booking Verified by Staff",
            description: `${groundLabel} on ${dateLabel}`,
            status: "Verified",
            timestamp: verTs,
            path: "/student/cricket-box/bookings",
          });
        }
      } else if (lifecycle.qr_state === "EXPIRED" && lifecycle.expires_at) {
        const expTs = toIsoTimestamp(lifecycle.expires_at);
        if (expTs) {
          activities.push({
            id: `cricket-exp-${cb.id}`,
            category: "cricket",
            title: "Cricket Booking Expired Unused",
            description: `${groundLabel} on ${dateLabel} (QR unused)`,
            status: "Expired",
            timestamp: expTs,
            path: `/student/cricket-box/bookings/${cb.id}`,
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
            description: `${groundLabel} on ${dateLabel}`,
            status: "Rejected",
            timestamp: rejTs,
            path: `/student/cricket-box/bookings/${cb.id}`,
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
        path: `/student/announcements/view/${ann.id}`,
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
        path: "/student/notifications",
      });
    });

    visitorRequestsRows.forEach((vr) => {
      const createdTs = toIsoTimestamp(vr.created_at);
      if (createdTs) {
        activities.push({
          id: `vis-req-${vr.id}`,
          category: "visitor",
          title: "Visitor Request Submitted",
          description: `${vr.request_code} · ${vr.total_visitors} visitor(s) for ${formatShortDate(vr.visit_date)}`,
          status: vr.rector_status || "Pending",
          timestamp: createdTs,
          path: `/student/parent-visitor/view/${vr.id}`,
        });
      }
      if (vr.rector_status === "Approved" && vr.approved_at) {
        const appTs = toIsoTimestamp(vr.approved_at);
        if (appTs) {
          activities.push({
            id: `vis-app-${vr.id}`,
            category: "visitor",
            title: "Visitor Request Approved",
            description: `${vr.request_code} approved · QR passes ready`,
            status: "Approved",
            timestamp: appTs,
            path: `/student/parent-visitor/view/${vr.id}`,
          });
        }
      }
      if (vr.rector_status === "Rejected" && vr.rejected_at) {
        const rejTs = toIsoTimestamp(vr.rejected_at);
        if (rejTs) {
          activities.push({
            id: `vis-rej-${vr.id}`,
            category: "visitor",
            title: "Visitor Request Rejected",
            description: `${vr.request_code} was rejected by Rector`,
            status: "Rejected",
            timestamp: rejTs,
            path: `/student/parent-visitor/view/${vr.id}`,
          });
        }
      }
    });

    visitorMemberEvents.forEach((vm) => {
      if (vm.actual_entry_time) {
        const inTs = toIsoTimestamp(vm.actual_entry_time);
        if (inTs) {
          activities.push({
            id: `vis-in-${vm.id}`,
            category: "visitor",
            title: "Visitor Checked In",
            description: `${vm.full_name} (${vm.pass_code || "Pass"}) entered hostel`,
            status: "Inside Hostel",
            timestamp: inTs,
            path: `/student/parent-visitor/view/${vm.visitor_request_id}`,
          });
        }
      }
      if (vm.actual_exit_time) {
        const outTs = toIsoTimestamp(vm.actual_exit_time);
        if (outTs) {
          activities.push({
            id: `vis-out-${vm.id}`,
            category: "visitor",
            title: "Visitor Checked Out",
            description: `${vm.full_name} (${vm.pass_code || "Pass"}) exited hostel`,
            status: vm.visit_status || "Exited",
            timestamp: outTs,
            path: `/student/parent-visitor/view/${vm.visitor_request_id}`,
          });
        }
      }
    });

    // Hostel Cancellation verified activity events (graceful if cancellation tables not yet migrated)
    try {
      const [hcLogs] = await db.run(operations.readHostelCancellationActivityLogs5, [studentId]);
      hcLogs.forEach((hcLog) => {
        const ts = toIsoTimestamp(hcLog.timestamp);
        if (!ts) return;
        activities.push({
          id: `hc-log-${hcLog.id}`,
          category: "cancellation",
          title: hcLog.title || "Hostel Cancellation Update",
          description: `${hcLog.cancellation_code ? `${hcLog.cancellation_code} · ` : ""}${hcLog.description || ""}`,
          status: hcLog.status_badge || "Updated",
          timestamp: ts,
          path: "/student/hostel-cancellation",
        });
      });
    } catch (hcErr) {
      if (hcErr.code !== "ER_NO_SUCH_TABLE" && hcErr.code !== "ER_BAD_FIELD_ERROR") {
        throw hcErr;
      }
    }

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
        complaints: complaintSummary,
        visitor: visitorSummary,
      },
      announcements: latestAnnouncements,
      unreadNotificationsCount,
      unreadAnnouncementsCount,
      totalUnreadBellCount: unreadNotificationsCount + unreadAnnouncementsCount,
      activities,
    });
  } catch (error) {
    console.error("Get Student Dashboard Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch student dashboard.",
      error: error.message,
    });
  }
};

// ===============================
// GET STUDENT ROOM + ROOMMATES (AUTHENTICATED)
// ===============================
const getStudentRoom = async (req, res) => {
  try {
    const authStudentId = getAuthenticatedStudentId(req);
    if (!authStudentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    if (req.params.id && Number(req.params.id) !== authStudentId) {
      return res.status(403).json({
        success: false,
        message: "Access denied. You can only view your own room details.",
      });
    }

    const studentId = authStudentId;

    const [roomRows] = await db.run(operations.readRoomAllocation14, [studentId]);

    if (roomRows.length === 0) {
      return res.json({
        success: true,
        room: null,
        roommates: [],
        message: "No room allocated.",
      });
    }

    const room = roomRows[0];

    const [allocRows] = await db.run(operations.readRoomAllocation15, [room.room_id]);

    // Deduplicate by student_id to guard against duplicate allocation rows
    const uniqueActiveStudents = new Map();
    for (const row of allocRows) {
      if (!uniqueActiveStudents.has(row.id)) {
        uniqueActiveStudents.set(row.id, row);
      }
    }

    const occupiedBeds = uniqueActiveStudents.size;
    const roommateRows = [];
    for (const [sid, occupant] of uniqueActiveStudents.entries()) {
      if (Number(sid) === Number(studentId)) continue;
      roommateRows.push({
        id: occupant.id,
        name: occupant.name,
        email: occupant.email,
        mobile: occupant.mobile,
        photo: occupant.photo,
        bed_no: occupant.bed_no,
        allocation_date: occupant.allocation_date,
        status: occupant.status,
      });
    }

    const totalBeds = Number(room.total_beds || 0);
    const roomType = totalBeds === 1 ? "Single Seater" : totalBeds > 1 ? `${totalBeds}-Sharing Room` : null;

    return res.json({
      success: true,
      room: {
        allocation_id: room.allocation_id,
        student_id: room.student_id,
        room_id: room.room_id,
        bed_no: room.bed_no,
        allocation_date: room.allocation_date,
        status: room.status,
        room_status: room.room_status,
        room_no: room.room_no,
        block: room.block,
        total_beds: totalBeds,
        occupied_beds: occupiedBeds,
        room_type: roomType,
        hostel: room.hostel,
        roommates: roommateRows,
      },
    });
  } catch (error) {
    console.error("Get Student Room Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch room details.",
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
        message: "Access denied. You can only view your own leave requests.",
      });
    }

    const studentId = authStudentId || paramStudentId;
    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    const [rows] = await db.run(operations.readLeaveRequests3, [studentId]);

    return res.json({
      success: true,
      leaves: rows,
    });
  } catch (error) {
    console.error("Get Student Leaves Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch leave requests.",
      error: error.message,
    });
  }
};

const createStudentLeave = async (req, res) => {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    const fromDate = String(req.body.from_date || "").trim();
    const toDate = String(req.body.to_date || "").trim();
    const reason = String(req.body.reason || "").trim();

    if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid From and To dates.",
      });
    }

    if (fromDate > toDate) {
      return res.status(400).json({
        success: false,
        message: "Return (To) date cannot be earlier than From date.",
      });
    }

    if (reason.length < 5) {
      return res.status(400).json({
        success: false,
        message: "Please provide a clear reason (at least 5 characters).",
      });
    }

    const [result] = await db.run(operations.createLeaveRequests1, [studentId, reason, fromDate, toDate]);

    const [[created]] = await db.run(operations.readLeaveRequests4, [result.insertId]);

    return res.status(201).json({
      success: true,
      message: "Leave request submitted successfully.",
      leave: created,
    });
  } catch (error) {
    console.error("Create Student Leave Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to submit leave request.",
      error: error.message,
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
        message: "Student authentication required.",
      });
    }

    const [rows] = await db.run(operations.readNotifications2, [studentId]);

    const unreadCount = rows.filter((r) => r.status === "Unread").length;

    return res.json({
      success: true,
      notifications: rows,
      unreadCount,
    });
  } catch (error) {
    console.error("Get Student Notifications Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load notifications.",
      error: error.message,
    });
  }
};

const getStudentNotificationsUnreadCount = async (req, res) => {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    const [[row]] = await db.run(operations.readNotifications3, [studentId]);

    return res.json({
      success: true,
      unreadCount: Number(row?.unreadCount || 0),
    });
  } catch (error) {
    console.error("Get Student Notifications Unread Count Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to load unread notification count.",
    });
  }
};

const markStudentNotificationRead = async (req, res) => {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    const notifId = Number(req.params.id);
    if (!Number.isInteger(notifId) || notifId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid notification ID.",
      });
    }

    await db.run(operations.updateNotifications1, [notifId, studentId]);

    return res.json({
      success: true,
      message: "Notification marked as read.",
    });
  } catch (error) {
    console.error("Mark Notification Read Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notification.",
    });
  }
};

const markAllStudentNotificationsRead = async (req, res) => {
  try {
    const studentId = getAuthenticatedStudentId(req);
    if (!studentId) {
      return res.status(401).json({
        success: false,
        message: "Student authentication required.",
      });
    }

    await db.run(operations.updateNotifications2, [studentId]);

    return res.json({
      success: true,
      message: "All notifications marked as read.",
    });
  } catch (error) {
    console.error("Mark All Notifications Read Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update notifications.",
    });
  }
};

// ===============================
// GET STUDENT ATTENDANCE
// ===============================
const getStudentAttendance = async (req, res) => {
  try {
    const studentId = req.params.id;

    const [rows] = await db.run(operations.readAttendance1, [studentId]);

    res.json({
      success: true,
      attendance: rows,
    });
  } catch (error) {
    console.error("Get Student Attendance Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch attendance.",
      error: error.message,
    });
  }
};

// ===============================
// GET STUDENT COMPLAINTS
// ===============================
const getStudentComplaints = async (req, res) => {
  try {
    const studentId = req.params.id;

    const [rows] = await db.run(operations.readComplaints36, [studentId]);

    res.json({
      success: true,
      complaints: rows,
    });
  } catch (error) {
    console.error("Get Student Complaints Error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to fetch complaints.",
      error: error.message,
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
  getStudentComplaints,
};
