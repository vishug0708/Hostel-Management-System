import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { QRCodeCanvas } from "qrcode.react";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStoredStudent,
  getStudentInitials,
  getStudentToken,
  resolveStudentPhotoUrl,
  syncStudentPortalFlags,
  triggerStudentDeactivatedLogout
} from "../../components/student/studentPortalUtils";
import "../../components/cancellation/HostelCancellationPortal.css";

const API_URL = API_ORIGIN;

const getStatusBadgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("completed") || s.includes("approved") || s.includes("verified") || s.includes("successful") || s.includes("submitted")) {
    return "hc-badge-green";
  }
  if (s.includes("rejected") || s.includes("failed") || s.includes("not returned") || s.includes("pending dues") || s.includes("revoked")) {
    return "hc-badge-red";
  }
  if (s.includes("awaiting") || s.includes("processing")) {
    return "hc-badge-teal";
  }
  if (s.includes("pending")) {
    return "hc-badge-amber";
  }
  return "hc-badge-slate";
};

const formatINR = (val) =>
  `₹${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const getTodayIstInputMin = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

const HostelCancellation = () => {
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [storedStudent] = useState(() => getStoredStudent());

  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [photoError, setPhotoError] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Form states (editable fields)
  const [permanentAddress, setPermanentAddress] = useState("");
  const [expectedLeavingDate, setExpectedLeavingDate] = useState("");
  const [cancellationReason, setCancellationReason] = useState("");
  const [studentConfirmed, setStudentConfirmed] = useState(false);

  // Parent OTP states
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState("");
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const loadOverview = useCallback(async ({ silent = false } = {}) => {
    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      if (!silent) {
        setLoading(true);
        setError("");
      }
      const res = await fetch(`${API_URL}/api/student/hostel-cancellation`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 || data?.code === "ACCOUNT_DEACTIVATED") {
        triggerStudentDeactivatedLogout(navigate, data?.message);
        return;
      }

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Unable to load hostel cancellation details.");
      }

      setOverview(data);
      setPhotoError(false);
      setError("");
      if (data.student) {
        syncStudentPortalFlags({
          portal_restricted: Boolean(data.student.portal_restricted),
          admission_status: data.student.admission_status
        });
        if (!silent && data.student.permanent_address) {
          setPermanentAddress((prev) => prev || data.student.permanent_address);
        }
      }
    } catch (err) {
      if (!silent) setError(err.message || "Failed to load hostel cancellation details.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadOverview();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadOverview]);

  // Background polling while active cancellation is in progress
  useEffect(() => {
    if (!overview?.active_application) return undefined;
    const status = overview.active_application.final_cancellation_status;
    if (status === "Completed") return undefined;

    const timer = window.setInterval(() => {
      loadOverview({ silent: true });
    }, 12000);
    return () => window.clearInterval(timer);
  }, [overview?.active_application, loadOverview]);

  useEffect(() => {
    if (cooldownSeconds <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  // Invalidate prior OTP verification cleanly whenever core form fields change
  const invalidateOtpIfChanged = () => {
    if (otpVerified || otpSent) {
      setOtpVerified(false);
      setVerificationToken("");
      setOtpInput("");
    }
  };

  const handleSendOtp = async () => {
    setError("");
    setNotice("");

    const trimmedAddress = permanentAddress.trim();
    if (!trimmedAddress || trimmedAddress.length < 6) {
      setError("Please enter a valid permanent address (at least 6 characters) before requesting Parent OTP.");
      return;
    }
    if (trimmedAddress.length > 500) {
      setError("Permanent address must not exceed 500 characters.");
      return;
    }
    if (!expectedLeavingDate) {
      setError("Please select your expected leaving date.");
      return;
    }
    if (expectedLeavingDate < getTodayIstInputMin()) {
      setError("Expected leaving date cannot be in the past.");
      return;
    }
    if (!cancellationReason.trim() || cancellationReason.trim().length < 10) {
      setError("Please enter a clear cancellation reason (minimum 10 characters).");
      return;
    }

    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setOtpSending(true);
      const res = await fetch(`${API_URL}/api/student/hostel-cancellation/send-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          permanent_address: permanentAddress,
          expected_leaving_date: expectedLeavingDate,
          cancellation_reason: cancellationReason
        })
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 || data?.code === "ACCOUNT_DEACTIVATED") {
        triggerStudentDeactivatedLogout(navigate, data?.message);
        return;
      }

      if (data?.cooldown_seconds) {
        setCooldownSeconds(Number(data.cooldown_seconds));
      }

      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Unable to send OTP. Please try again later.");
      }

      setOtpSent(true);
      setOtpVerified(false);
      setVerificationToken("");
      setNotice(data.message || "OTP sent successfully to your registered parent's email.");
    } catch (err) {
      setError(err.message || "Unable to send OTP. Please try again later.");
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError("");
    setNotice("");
    const cleanOtp = otpInput.replace(/\D/g, "").slice(0, 6);
    if (cleanOtp.length !== 6) {
      setError("Please enter the 6-digit OTP sent to your parent's email.");
      return;
    }

    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setOtpVerifying(true);
      const res = await fetch(`${API_URL}/api/student/hostel-cancellation/verify-otp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          otp: cleanOtp,
          permanent_address: permanentAddress,
          expected_leaving_date: expectedLeavingDate,
          cancellation_reason: cancellationReason
        })
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 || data?.code === "ACCOUNT_DEACTIVATED") {
        triggerStudentDeactivatedLogout(navigate, data?.message);
        return;
      }

      if (!res.ok || !data?.success) {
        if (data?.requires_new_otp) {
          setOtpSent(false);
        }
        throw new Error(data?.message || "Invalid OTP. Please try again.");
      }

      setOtpVerified(true);
      setVerificationToken(data.verification_token || "");
      setNotice(data.message || "Parent email OTP verified.");
    } catch (err) {
      setError(err.message || "OTP verification failed.");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleSubmitApplication = async (e) => {
    e.preventDefault();
    setError("");
    setNotice("");

    if (!otpVerified || !verificationToken) {
      setError("Complete Parent Email OTP verification before submitting.");
      return;
    }
    if (!studentConfirmed) {
      setError("Please confirm the cancellation declaration checkbox.");
      return;
    }

    const token = getStudentToken();
    if (!token) {
      navigate("/student/login", { replace: true });
      return;
    }

    try {
      setSubmitting(true);
      const res = await fetch(`${API_URL}/api/student/hostel-cancellation`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          permanent_address: permanentAddress,
          expected_leaving_date: expectedLeavingDate,
          cancellation_reason: cancellationReason,
          student_confirmed: studentConfirmed,
          verification_token: verificationToken
        })
      });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401 || data?.code === "ACCOUNT_DEACTIVATED") {
        triggerStudentDeactivatedLogout(navigate, data?.message);
        return;
      }

      if (!res.ok || !data?.success) {
        if (data?.requires_new_otp) {
          setOtpVerified(false);
          setOtpSent(false);
          setVerificationToken("");
        }
        throw new Error(data?.message || "Unable to submit hostel cancellation request.");
      }

      setNotice(data.message || "Hostel cancellation request submitted successfully.");
      setOtpInput("");
      setOtpVerified(false);
      setOtpSent(false);
      setVerificationToken("");
      setStudentConfirmed(false);
      await loadOverview();
    } catch (err) {
      setError(err.message || "Failed to submit cancellation request.");
    } finally {
      setSubmitting(false);
    }
  };

  const studentInfo = overview?.student || {};
  const isStudentDataReady = Boolean(overview && overview.student);
  const activeApp = overview?.active_application || null;
  const rejectedHistory = overview?.rejected_history || [];
  const rawPhotoUrl = isStudentDataReady ? resolveStudentPhotoUrl(studentInfo.photo) : "";
  const photoUrl = !photoError ? rawPhotoUrl : "";
  const initials = getStudentInitials(studentInfo.full_name || storedStudent?.name);

  return (
    <div className="hc-shell-page">
      <StudentSidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <main className="hc-shell-main">
        <StudentMobileHeader
          mobileOpen={mobileMenuOpen}
          onMenuClick={() => setMobileMenuOpen((prev) => !prev)}
          student={storedStudent}
        />

        <header className="hc-topbar">
          <div>
            <span className="hc-eyebrow">OTHER SERVICES</span>
            <h1>Hostel Cancellation</h1>
            <p>
              {activeApp
                ? "Track your hostel admission cancellation, room clearance, checkout pass, and refund settlement."
                : "Submit your formal hostel admission cancellation application with Parent Email OTP verification."}
            </p>
          </div>
        </header>

        {studentInfo.portal_restricted && (
          <div className="hc-alert hc-alert-warn" role="status">
            <span>
              <strong>Restricted Portal Mode:</strong> Your cancellation has received Admin final
              approval. Other hostel modules are locked while your final checkout and refund settlement
              complete.
            </span>
          </div>
        )}

        {error && (
          <div className="hc-alert hc-alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="hc-alert hc-alert-success" role="status">
            <span>{notice}</span>
          </div>
        )}

        {loading ? (
          <section className="hc-card">
            <p className="hc-help">Loading hostel cancellation details...</p>
          </section>
        ) : !isStudentDataReady ? (
          <section className="hc-card">
            <div className="hc-card-header">
              <div>
                <h2>Unable to Load Hostel Cancellation</h2>
                <span>Student and hostel cancellation records could not be retrieved</span>
              </div>
            </div>
            <p className="hc-help" style={{ marginBottom: 16 }}>
              {error || "Unable to connect to the server or load student cancellation details."}
            </p>
            <button
              type="button"
              className="hc-btn-primary"
              onClick={() => loadOverview()}
            >
              Retry
            </button>
          </section>
        ) : activeApp ? (
          <>
            {/* ACTIVE / COMPLETED CANCELLATION TRACKING */}
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h2>Cancellation Request · {activeApp.cancellation_code}</h2>
                  <span>Submitted on {formatPortalDateTime(activeApp.created_at)}</span>
                </div>
                <span className={`hc-badge ${getStatusBadgeClass(activeApp.overall_status)}`}>
                  {activeApp.overall_status}
                </span>
              </div>

              {/* FINAL CHECKOUT QR PASS — ONLY SHOWN AFTER ADMIN APPROVAL */}
              {activeApp.checkout_pass && (
                <div className="hc-qr-pass-card" style={{ marginBottom: 20 }}>
                  <div className="hc-qr-canvas-box">
                    {activeApp.checkout_pass.qr_value ? (
                      <QRCodeCanvas
                        value={activeApp.checkout_pass.qr_value}
                        size={168}
                        level="M"
                        includeMargin
                      />
                    ) : (
                      <div style={{ padding: "28px 16px", textAlign: "center", color: "#0f766e", fontWeight: 700 }}>
                        Checkout QR Used
                      </div>
                    )}
                    <span className="hc-qr-code-label">{activeApp.checkout_pass.pass_code}</span>
                  </div>

                  <div>
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 12 }}>
                      <strong style={{ fontSize: 17, color: "#0f172a" }}>Final Checkout Pass</strong>
                      <span className={`hc-badge ${getStatusBadgeClass(activeApp.security_checkout_status)}`}>
                        {activeApp.security_checkout_status}
                      </span>
                    </div>

                    <div className="hc-kv-grid-2">
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Student Name</span>
                        <strong>{studentInfo.full_name}</strong>
                      </div>
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Student ID</span>
                        <strong>{studentInfo.student_id}</strong>
                      </div>
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Hostel &amp; Room</span>
                        <strong>
                          {activeApp.hostel_name}
                          {activeApp.room_no ? ` · Room ${activeApp.room_no}` : ""}
                        </strong>
                      </div>
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Cancellation ID</span>
                        <strong>{activeApp.cancellation_code}</strong>
                      </div>
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Expected Leaving Date</span>
                        <strong>{formatPortalDate(activeApp.expected_leaving_date)}</strong>
                      </div>
                      <div className="hc-kv-item">
                        <span className="hc-kv-label">Checkout Status</span>
                        <strong>
                          {activeApp.checkout_pass.actual_checkout_at
                            ? `Checked out at ${formatPortalDateTime(activeApp.checkout_pass.actual_checkout_at)}`
                            : "Present this QR pass to Hostel Security"}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="hc-kv-grid" style={{ marginBottom: 18 }}>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Student Name</span>
                  <strong>{studentInfo.full_name} ({studentInfo.student_id})</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Hostel &amp; Room</span>
                  <strong>
                    {activeApp.hostel_name}
                    {activeApp.room_no ? ` · Room ${activeApp.room_no}` : ""}
                    {activeApp.block ? ` (Block ${activeApp.block})` : ""}
                    {activeApp.bed_no ? ` · Bed ${activeApp.bed_no}` : ""}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Expected Leaving Date</span>
                  <strong>{formatPortalDate(activeApp.expected_leaving_date)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Parent Verification</span>
                  <span>
                    <span className={`hc-badge ${getStatusBadgeClass(activeApp.parent_verification_status)}`}>
                      {activeApp.parent_verification_status}
                    </span>
                  </span>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Rector Verification</span>
                  <span>
                    <span className={`hc-badge ${getStatusBadgeClass(activeApp.rector_approval_status)}`}>
                      {activeApp.rector_approval_status}
                    </span>
                  </span>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Room Inspection &amp; Key</span>
                  <strong>
                    {activeApp.room_inspection_status} · Key{" "}
                    {activeApp.inspection?.room_key_submitted
                      ? "Submitted"
                      : activeApp.key_submission_status || "Pending"}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Admin Approval</span>
                  <span>
                    <span className={`hc-badge ${getStatusBadgeClass(activeApp.admin_approval_status)}`}>
                      {activeApp.admin_approval_status}
                    </span>
                  </span>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Security Checkout</span>
                  <span>
                    <span className={`hc-badge ${getStatusBadgeClass(activeApp.security_checkout_status)}`}>
                      {activeApp.security_checkout_status}
                    </span>
                  </span>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Refund Status</span>
                  <span>
                    <span className={`hc-badge ${getStatusBadgeClass(activeApp.refund?.status)}`}>
                      {activeApp.refund?.status || activeApp.refund_status}
                    </span>
                  </span>
                </div>
                <div className="hc-kv-item hc-col-full">
                  <span className="hc-kv-label">Cancellation Reason</span>
                  <strong>{activeApp.cancellation_reason}</strong>
                </div>
              </div>

              {activeApp.refund?.failure_reason && (
                <div className="hc-alert hc-alert-error" style={{ marginBottom: 16 }}>
                  <span>
                    <strong>Refund Notice:</strong> {activeApp.refund.failure_reason}
                  </span>
                </div>
              )}
            </section>

            {/* FINANCIAL SETTLEMENT & REFUND SUMMARY */}
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Financial Settlement &amp; Refund Summary</h3>
                  <span>{activeApp.refund?.refund_method}</span>
                </div>
                <span className={`hc-badge ${getStatusBadgeClass(activeApp.financial_clearance_status)}`}>
                  {activeApp.financial_clearance_status}
                </span>
              </div>

              <div className="hc-kv-grid">
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Total Hostel Fees</span>
                  <strong>{formatINR(activeApp.financial?.total_hostel_fees)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Total Fees Paid</span>
                  <strong>{formatINR(activeApp.financial?.total_fees_paid)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Security Deposit</span>
                  <strong>{formatINR(activeApp.financial?.security_deposit)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Pending Hostel &amp; Electricity Dues</span>
                  <strong>
                    {formatINR(
                      Number(activeApp.financial?.pending_hostel_fees || 0) +
                        Number(activeApp.financial?.pending_electricity_charges || 0)
                    )}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Damage &amp; Other Deductions</span>
                  <strong>
                    {formatINR(
                      Number(activeApp.financial?.damage_charges || 0) +
                        Number(activeApp.financial?.other_deductions || 0)
                    )}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Approved Refund Amount</span>
                  <strong style={{ color: "#0f766e", fontSize: 16 }}>
                    {activeApp.refund?.approved_refund_amount !== null
                      ? formatINR(activeApp.refund.approved_refund_amount)
                      : formatINR(activeApp.financial?.final_refundable_amount)}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Refund Reference ID</span>
                  <strong>{activeApp.refund?.reference_id || "Pending Refund Initiation"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Refund Mode</span>
                  <strong>{activeApp.refund?.refund_method || "Razorpay"}</strong>
                </div>
              </div>
            </section>

            {/* VERTICAL PROGRESS TIMELINE */}
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Cancellation Progress Timeline</h3>
                  <span>Real-time verification checkpoints from database records</span>
                </div>
              </div>

              <div className="hc-timeline">
                {(activeApp.timeline || []).map((stage) => (
                  <div key={stage.key} className={`hc-tl-item ${stage.status}`}>
                    <div className="hc-tl-marker-col">
                      <span className="hc-tl-dot" />
                      <span className="hc-tl-line" />
                    </div>
                    <div className="hc-tl-body">
                      <div className="hc-tl-title-row">
                        <strong>{stage.label}</strong>
                        <span>{stage.timestamp ? formatPortalDateTime(stage.timestamp) : "Pending"}</span>
                      </div>
                      <p className="hc-tl-detail">{stage.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </>
        ) : (
          /* DIRECT CANCELLATION APPLICATION FORM */
          <form onSubmit={handleSubmitApplication} style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="hc-card">
              <div className="hc-profile-strip">
                <div className="hc-avatar">
                  {photoUrl ? (
                    <img
                      src={photoUrl}
                      alt={studentInfo.full_name || "Student"}
                      onError={() => setPhotoError(true)}
                    />
                  ) : (
                    initials
                  )}
                </div>
                <div className="hc-profile-strip-info">
                  <h2>{studentInfo.full_name || "Student"}</h2>
                  <p>
                    {studentInfo.student_id} · {studentInfo.hostel_name}
                    {studentInfo.room_no ? ` · Room ${studentInfo.room_no}` : ""}
                  </p>
                </div>
              </div>

              <div className="hc-card-header">
                <div>
                  <h3>Student &amp; Hostel Information</h3>
                  <span>Auto-fetched read-only records from hostel database</span>
                </div>
              </div>

              <div className="hc-kv-grid">
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Student Full Name</span>
                  <strong>{studentInfo.full_name || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Student ID</span>
                  <strong>{studentInfo.student_id || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Hostel Name</span>
                  <strong>{studentInfo.hostel_name || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Room Number</span>
                  <strong>{studentInfo.room_no || "Not Allocated"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Block</span>
                  <strong>{studentInfo.block || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Bed Number</span>
                  <strong>{studentInfo.bed_no ? `Bed ${studentInfo.bed_no}` : "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Institute</span>
                  <strong>{studentInfo.institute || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Degree / Course</span>
                  <strong>{studentInfo.course || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Mobile Number</span>
                  <strong>{studentInfo.mobile || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Email Address</span>
                  <strong>{studentInfo.email || "—"}</strong>
                </div>
              </div>
            </section>

            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Cancellation Information</h3>
                  <span>Provide your expected leaving date, permanent address, and cancellation reason</span>
                </div>
              </div>

              <div className="hc-form-stack">
                <div className="hc-field">
                  <label htmlFor="hc-expected-leaving">Expected Leaving Date *</label>
                  <input
                    id="hc-expected-leaving"
                    type="date"
                    className="hc-input hc-date-input"
                    min={getTodayIstInputMin()}
                    required
                    value={expectedLeavingDate}
                    onChange={(e) => {
                      setExpectedLeavingDate(e.target.value);
                      invalidateOtpIfChanged();
                    }}
                  />
                </div>

                <div className="hc-field">
                  <label htmlFor="hc-perm-address">Permanent Address *</label>
                  <textarea
                    id="hc-perm-address"
                    className="hc-textarea hc-textarea-address"
                    placeholder="Enter your complete permanent residential address"
                    maxLength={500}
                    required
                    value={permanentAddress}
                    onChange={(e) => {
                      setPermanentAddress(e.target.value);
                      invalidateOtpIfChanged();
                    }}
                  />
                  <p className="hc-help">
                    Include house or flat number, street, area, city, district, state and PIN code.
                  </p>
                </div>

                <div className="hc-field">
                  <label htmlFor="hc-reason">Reason for Hostel Admission Cancellation *</label>
                  <textarea
                    id="hc-reason"
                    className="hc-textarea"
                    placeholder="State clearly why you are cancelling your hostel admission (at least 10 characters)"
                    maxLength={1000}
                    required
                    value={cancellationReason}
                    onChange={(e) => {
                      setCancellationReason(e.target.value);
                      invalidateOtpIfChanged();
                    }}
                  />
                </div>
              </div>
            </section>

            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Parent Email OTP Verification</h3>
                  <span>Mandatory guardian authorization before request submission</span>
                </div>
                {otpVerified && <span className="hc-badge hc-badge-green">Parent Verified</span>}
              </div>

              <div className="hc-otp-box">
                <div className="hc-kv-grid-2">
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Registered Parent Email</span>
                    <strong>{studentInfo.masked_parent_email || "Not Configured"}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Verification Validity</span>
                    <strong>5 minutes · Max 5 attempts</strong>
                  </div>
                </div>

                <div className="hc-otp-row">
                  <button
                    type="button"
                    className="hc-btn-secondary"
                    disabled={!isStudentDataReady || otpSending || cooldownSeconds > 0 || !studentInfo.masked_parent_email}
                    onClick={handleSendOtp}
                  >
                    {otpSending
                      ? "Sending OTP..."
                      : cooldownSeconds > 0
                      ? `Resend OTP in ${cooldownSeconds}s`
                      : otpSent
                      ? "Resend Parent OTP"
                      : "Send OTP"}
                  </button>

                  {otpSent && !otpVerified && (
                    <>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        className="hc-input hc-otp-input"
                        placeholder="6-digit OTP"
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      />
                      <button
                        type="button"
                        className="hc-btn-primary"
                        disabled={otpVerifying || otpInput.length !== 6}
                        onClick={handleVerifyOtp}
                      >
                        {otpVerifying ? "Verifying..." : "Verify OTP"}
                      </button>
                    </>
                  )}
                </div>

                <label className="hc-checkbox-label">
                  <input
                    type="checkbox"
                    checked={studentConfirmed}
                    onChange={(e) => setStudentConfirmed(e.target.checked)}
                  />
                  <span>
                    I confirm that my parent/guardian has authorized this hostel admission cancellation,
                    I will cooperate with room inspection and key handover, and I understand that my
                    hostel bed will be deallocated and my student portal deactivated upon completion.
                  </span>
                </label>

                <div className="hc-actions-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <button
                    type="submit"
                    className="hc-btn-primary"
                    disabled={!isStudentDataReady || !otpVerified || !studentConfirmed || submitting}
                  >
                    {submitting ? "Submitting Request..." : "Submit Cancellation Request"}
                  </button>
                </div>
              </div>
            </section>
          </form>
        )}

        {/* PREVIOUS REJECTED REQUESTS HISTORY */}
        {rejectedHistory.length > 0 && (
          <section className="hc-card">
            <div className="hc-card-header">
              <div>
                <h3>Previous Rejected Applications</h3>
                <span>Preserved cancellation history (you may submit a fresh application above)</span>
              </div>
            </div>

            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr>
                    <th>Cancellation ID</th>
                    <th>Submitted On</th>
                    <th>Leaving Date</th>
                    <th>Status</th>
                    <th>Rejection Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {rejectedHistory.map((item) => (
                    <tr key={item.id}>
                      <td><strong>{item.cancellation_code}</strong></td>
                      <td>{formatPortalDateTime(item.created_at)}</td>
                      <td>{formatPortalDate(item.expected_leaving_date)}</td>
                      <td>
                        <span className="hc-badge hc-badge-red">{item.overall_status}</span>
                      </td>
                      <td style={{ whiteSpace: "normal", minWidth: 240 }}>
                        {item.rejection_reason || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <footer className="hc-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Student Portal</span>
        </footer>
      </main>
    </div>
  );
};

export default HostelCancellation;
