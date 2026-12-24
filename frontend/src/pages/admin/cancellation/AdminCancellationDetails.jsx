import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStudentInitials,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "../../components/cancellation/HostelCancellationPortal.css";

const API_URL = API_ORIGIN;

const formatINR = (val) =>
  `₹${Number(val || 0).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })}`;

const badgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("completed") || s.includes("approved") || s.includes("verified") || s.includes("successful") || s.includes("submitted")) return "hc-badge-green";
  if (s.includes("rejected") || s.includes("failed") || s.includes("pending dues") || s.includes("revoked")) return "hc-badge-red";
  if (s.includes("awaiting") || s.includes("processing")) return "hc-badge-teal";
  if (s.includes("pending")) return "hc-badge-amber";
  return "hc-badge-slate";
};

export default function AdminCancellationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Financial Adjustment fields (blank initially for unverified applications)
  const [refundEligiblePayments, setRefundEligiblePayments] = useState("");
  const [securityDeposit, setSecurityDeposit] = useState("");
  const [pendingElectricity, setPendingElectricity] = useState("");
  const [damageCharges, setDamageCharges] = useState("");
  const [otherDeductions, setOtherDeductions] = useState("");

  // Approval / Rejection modal states
  const [adminRemarks, setAdminRemarks] = useState("");
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const fetchDetail = useCallback(async () => {
    const token = localStorage.getItem("adminToken");
    if (!token) {
      navigate("/admin/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_URL}/api/admin/hostel-cancellation/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        navigate("/admin/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Failed to load cancellation details.");
      }

      const reqRow = data.request;
      setDetail(reqRow);

      const f = reqRow.financial || {};
      const hasSavedVerification =
        Boolean(f.is_verified) || f.clearance_status === "Pending Dues" || reqRow.admin_approval_status === "Approved";
      if (hasSavedVerification) {
        setRefundEligiblePayments(String(f.refund_eligible_payments ?? 0));
        setSecurityDeposit(String(f.security_deposit ?? 0));
        setPendingElectricity(String(f.pending_electricity_charges ?? 0));
        setDamageCharges(String(f.damage_charges ?? 0));
        setOtherDeductions(String(f.other_deductions ?? 0));
      } else {
        setRefundEligiblePayments("");
        setSecurityDeposit("");
        setPendingElectricity("");
        setDamageCharges("");
        setOtherDeductions("");
      }
      setAdminRemarks(reqRow.admin_remarks || "");
    } catch (err) {
      setError(err.message || "Unable to fetch cancellation details.");
    } finally {
      setLoading(false);
    }
  }, [id, navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDetail();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDetail]);

  const callAdminAction = async (endpoint, body = {}) => {
    const token = localStorage.getItem("adminToken");
    if (!token) {
      navigate("/admin/login", { replace: true });
      return null;
    }

    setActing(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`${API_URL}/api/admin/hostel-cancellation/${id}/${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        await fetchDetail();
        throw new Error(data?.message || "Action failed.");
      }
      setNotice(data.message || "Updated successfully.");
      await fetchDetail();
      return data;
    } catch (err) {
      setError(err.message || "Request failed.");
      return null;
    } finally {
      setActing(false);
    }
  };

  const handleVerifyFinancial = (e) => {
    e.preventDefault();
    if (!areFinancialInputsValid) {
      setError("Please enter valid non-negative amounts for all 5 financial fields.");
      return;
    }
    callAdminAction("financial-clearance", {
      refund_eligible_payments: Number(refundEligiblePayments),
      security_deposit: Number(securityDeposit),
      pending_electricity_charges: Number(pendingElectricity),
      damage_charges: Number(damageCharges),
      other_deductions: Number(otherDeductions)
    });
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      setError("Rejection reason is mandatory (minimum 5 characters).");
      return;
    }
    const ok = await callAdminAction("reject", { rejection_reason: rejectionReason });
    if (ok) {
      setRejectModalOpen(false);
      setRejectionReason("");
    }
  };

  const fin = detail?.financial || {};
  const maxRzpCap = Number(fin.max_razorpay_refundable || 0);
  const pendingHostel = Number(fin.pending_hostel_fees || 0);

  const isValidMoneyInput = (v) => v !== "" && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0;
  const allFieldsEntered =
    isValidMoneyInput(refundEligiblePayments) &&
    isValidMoneyInput(securityDeposit) &&
    isValidMoneyInput(pendingElectricity) &&
    isValidMoneyInput(damageCharges) &&
    isValidMoneyInput(otherDeductions);

  const numEligible = allFieldsEntered ? Number(refundEligiblePayments) : 0;
  const numSecDep = allFieldsEntered ? Number(securityDeposit) : 0;
  const numElec = allFieldsEntered ? Number(pendingElectricity) : 0;
  const numDmg = allFieldsEntered ? Number(damageCharges) : 0;
  const numOther = allFieldsEntered ? Number(otherDeductions) : 0;

  const previewDeductions = pendingHostel + numElec + numDmg + numOther;
  const previewOutstandingDues = allFieldsEntered ? Math.max(0, previewDeductions - numEligible) : 0;
  const previewRefundable = allFieldsEntered
    ? Math.max(0, Math.min(maxRzpCap, numEligible - previewDeductions))
    : 0;

  const areFinancialInputsValid =
    allFieldsEntered && numSecDep <= numEligible && numEligible <= maxRzpCap;

  const canVerifyFinancial =
    detail?.rector_approval_status === "Approved" &&
    detail?.admin_approval_status !== "Approved" &&
    detail?.final_cancellation_status === "In Progress";

  const canApproveFinalCheckout =
    detail?.rector_approval_status === "Approved" &&
    detail?.financial_clearance_status === "Verified" &&
    detail?.admin_approval_status === "Pending" &&
    detail?.final_cancellation_status === "In Progress";

  const isZeroRefundCase = Number(detail?.approved_refund_amount || 0) <= 0;

  const canShowSettlementActions =
    detail?.admin_approval_status === "Approved" &&
    detail?.financial_clearance_status === "Verified" &&
    detail?.security_checkout_status === "Completed" &&
    detail?.final_cancellation_status === "In Progress";

  const photoUrl = resolveStudentPhotoUrl(detail?.student_photo);

  return (
    <div className="hc-shell-page">
      <AdminSidebar showMobileBar />

      <main className="hc-shell-main">
        <header className="hc-topbar">
          <div>
            <span className="hc-eyebrow">ADMIN CANCELLATION REVIEW</span>
            <h1>{detail ? `Cancellation · ${detail.cancellation_code}` : "Cancellation Details"}</h1>
            <p>Verify financials, approve final checkout pass, and complete refund settlement.</p>
          </div>
          <button
            type="button"
            className="hc-btn-secondary"
            onClick={() => navigate("/admin/hostel-cancellation")}
          >
            Back to Requests
          </button>
        </header>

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

        {loading || !detail ? (
          <section className="hc-card">
            <p className="hc-help">{loading ? "Loading complete application details..." : "Record not found."}</p>
          </section>
        ) : (
          <>
            {/* STUDENT & ALLOCATION OVERVIEW */}
            <section className="hc-card">
              <div className="hc-profile-strip">
                <div className="hc-avatar">
                  {photoUrl ? <img src={photoUrl} alt={detail.student_name} /> : getStudentInitials(detail.student_name)}
                </div>
                <div className="hc-profile-strip-info">
                  <h2>{detail.student_name} ({detail.student_identifier})</h2>
                  <p>
                    {detail.hostel_name}
                    {detail.room_no ? ` · Room ${detail.room_no}` : ""}
                    {detail.block ? ` (Block ${detail.block})` : ""}
                    {detail.bed_no ? ` · Bed ${detail.bed_no}` : ""}
                  </p>
                </div>
              </div>

              <div className="hc-kv-grid">
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Overall Status</span>
                  <span><span className={`hc-badge ${badgeClass(detail.overall_status)}`}>{detail.overall_status}</span></span>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Parent OTP Verification</span>
                  <strong>{detail.parent_verification_status} ({detail.masked_parent_email})</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Expected Leaving Date</span>
                  <strong>{formatPortalDate(detail.expected_leaving_date)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Rector Approval</span>
                  <strong>{detail.rector_approval_status}{detail.rector_name ? ` by ${detail.rector_name}` : ""}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Room Inspection &amp; Key</span>
                  <strong>
                    {detail.room_inspection_status} · Key{" "}
                    {detail.inspection?.room_key_submitted
                      ? "Submitted"
                      : detail.key_submission_status || "Pending"}
                  </strong>
                </div>
                <div className="hc-kv-item hc-col-full">
                  <span className="hc-kv-label">Reason &amp; Remarks</span>
                  <strong>
                    {detail.cancellation_reason}
                    {detail.inspection?.inspection_remarks
                      ? ` · Inspection Remarks: ${detail.inspection.inspection_remarks}`
                      : ""}
                    {detail.rector_remarks ? ` · Rector Remarks: ${detail.rector_remarks}` : ""}
                  </strong>
                </div>
              </div>
            </section>

            {/* STUDENT FEE & PAYMENT HISTORY */}
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Fee Payments &amp; Refund Eligibility</h3>
                  <span>Captured Razorpay payments eligible for refund settlement</span>
                </div>
              </div>

              {(fin.eligible_payments || []).length === 0 ? (
                <p className="hc-help">No captured Razorpay fee payments found for this student.</p>
              ) : (
                <div className="hc-table-wrap">
                  <table className="hc-table">
                    <thead>
                      <tr>
                        <th>Invoice</th>
                        <th>Receipt</th>
                        <th>Razorpay Payment ID</th>
                        <th>Paid Date</th>
                        <th>Paid Amount</th>
                        <th>Already Refunded</th>
                        <th>Remaining Refundable</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fin.eligible_payments.map((p) => (
                        <tr key={p.payment_id}>
                          <td>{p.invoice_no || `INV-${p.invoice_id}`}</td>
                          <td>{p.receipt_no || "—"}</td>
                          <td style={{ fontFamily: "monospace" }}>{p.razorpay_payment_id || "—"}</td>
                          <td>{formatPortalDateTime(p.payment_date)}</td>
                          <td>{formatINR(p.paid_amount)}</td>
                          <td>{formatINR(p.already_refunded)}</td>
                          <td><strong>{formatINR(p.remaining_refundable)}</strong></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* FINANCIAL VERIFICATION */}
            <form className="hc-card" onSubmit={handleVerifyFinancial}>
              <div className="hc-card-header">
                <div>
                  <h3>Financial Verification &amp; Refund Settlement</h3>
                  <span>Remaining Razorpay Refundable Cap: {formatINR(maxRzpCap)}</span>
                </div>
                <span className={`hc-badge ${badgeClass(fin.clearance_status)}`}>
                  {fin.clearance_status}
                </span>
              </div>

              <div className="hc-kv-grid" style={{ marginBottom: 16 }}>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Total Hostel Fees</span>
                  <strong>{formatINR(fin.total_hostel_fees)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Total Fees Paid</span>
                  <strong>{formatINR(fin.total_fees_paid)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Pending Hostel Fees</span>
                  <strong>{formatINR(fin.pending_hostel_fees)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Remaining Refundable Cap</span>
                  <strong>{formatINR(maxRzpCap)}</strong>
                </div>
              </div>

              <div className="hc-form-grid">
                <div className="hc-field">
                  <label htmlFor="af-elig">Refund-Eligible Payments (₹) *</label>
                  <input
                    id="af-elig"
                    type="number"
                    min="0"
                    max={maxRzpCap}
                    step="0.01"
                    placeholder="Enter amount (0 if none)"
                    required
                    className="hc-input"
                    disabled={!canVerifyFinancial}
                    value={refundEligiblePayments}
                    onChange={(e) => setRefundEligiblePayments(e.target.value)}
                  />
                </div>
                <div className="hc-field">
                  <label htmlFor="af-secdep">Security Deposit Included (₹) *</label>
                  <input
                    id="af-secdep"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter amount (0 if none)"
                    required
                    className="hc-input"
                    disabled={!canVerifyFinancial}
                    value={securityDeposit}
                    onChange={(e) => setSecurityDeposit(e.target.value)}
                  />
                </div>
                <div className="hc-field">
                  <label htmlFor="af-elec">Pending Electricity Charges (₹) *</label>
                  <input
                    id="af-elec"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter amount (0 if none)"
                    required
                    className="hc-input"
                    disabled={!canVerifyFinancial}
                    value={pendingElectricity}
                    onChange={(e) => setPendingElectricity(e.target.value)}
                  />
                </div>
                <div className="hc-field">
                  <label htmlFor="af-dmg">Damage Charges (₹) *</label>
                  <input
                    id="af-dmg"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter amount (0 if none)"
                    required
                    className="hc-input"
                    disabled={!canVerifyFinancial}
                    value={damageCharges}
                    onChange={(e) => setDamageCharges(e.target.value)}
                  />
                </div>
                <div className="hc-field">
                  <label htmlFor="af-other">Other Deductions (₹) *</label>
                  <input
                    id="af-other"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="Enter amount (0 if none)"
                    required
                    className="hc-input"
                    disabled={!canVerifyFinancial}
                    value={otherDeductions}
                    onChange={(e) => setOtherDeductions(e.target.value)}
                  />
                </div>
                <div className="hc-field">
                  <label>Preview Final Refundable Amount</label>
                  <input
                    type="text"
                    readOnly
                    className="hc-input"
                    value={
                      !allFieldsEntered
                        ? "Enter all 5 amounts to preview"
                        : previewOutstandingDues > 0
                        ? `Outstanding Dues: ${formatINR(previewOutstandingDues)} (Clearance Blocked)`
                        : `${formatINR(previewRefundable)} (Total Deductions: ${formatINR(previewDeductions)})`
                    }
                  />
                </div>
              </div>

              {allFieldsEntered && previewOutstandingDues > 0 && (
                <div className="hc-alert hc-alert-error" style={{ marginTop: 14 }}>
                  <span>
                    Total deductions ({formatINR(previewDeductions)}) exceed refund-eligible payments ({formatINR(numEligible)}).
                    Remaining outstanding dues of <strong>{formatINR(previewOutstandingDues)}</strong> must be resolved before financial clearance.
                  </span>
                </div>
              )}

              {allFieldsEntered && numSecDep > numEligible && (
                <div className="hc-alert hc-alert-error" style={{ marginTop: 14 }}>
                  <span>Security Deposit Included cannot exceed Refund-Eligible Payments.</span>
                </div>
              )}

              {allFieldsEntered && numEligible > maxRzpCap && (
                <div className="hc-alert hc-alert-error" style={{ marginTop: 14 }}>
                  <span>Refund-Eligible Payments cannot exceed Remaining Refundable Cap ({formatINR(maxRzpCap)}).</span>
                </div>
              )}

              {canVerifyFinancial && (
                <div style={{ marginTop: 14 }}>
                  <button
                    type="submit"
                    className="hc-btn-primary"
                    disabled={acting || !areFinancialInputsValid}
                  >
                    {acting ? "Verifying..." : "Verify Financial Clearance"}
                  </button>
                </div>
              )}
            </form>

            {/* ADMIN FINAL CHECKOUT APPROVAL & REJECTION */}
            {detail.final_cancellation_status === "In Progress" && detail.security_checkout_status !== "Completed" && (
              <section className="hc-card">
                <div className="hc-card-header">
                  <div>
                    <h3>Admin Approval &amp; Checkout Authorization</h3>
                    <span>Generates single-use Final Checkout QR Pass &amp; restricts student portal</span>
                  </div>
                </div>

                {detail.admin_approval_status === "Pending" && (
                  <div className="hc-field" style={{ marginBottom: 14 }}>
                    <label htmlFor="adm-rem">Approval Remarks (Optional)</label>
                    <input
                      id="adm-rem"
                      type="text"
                      className="hc-input"
                      placeholder="Optional note for final checkout record"
                      value={adminRemarks}
                      onChange={(e) => setAdminRemarks(e.target.value)}
                    />
                  </div>
                )}

                <div className="hc-actions-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  {detail.admin_approval_status === "Pending" && (
                    <button
                      type="button"
                      className="hc-btn-primary"
                      disabled={acting || !canApproveFinalCheckout}
                      onClick={() => callAdminAction("approve", { admin_remarks: adminRemarks })}
                    >
                      Approve Final Checkout
                    </button>
                  )}
                  <button
                    type="button"
                    className="hc-btn-danger"
                    disabled={acting}
                    onClick={() => setRejectModalOpen(true)}
                  >
                    Reject Application
                  </button>
                </div>
              </section>
            )}

            {/* FINAL CHECKOUT & REFUND SETTLEMENT SECTION */}
            {(detail.admin_approval_status === "Approved" || (detail.refunds || []).length > 0) && (
              <section className="hc-card">
                <div className="hc-card-header">
                  <div>
                    <h3>Final Checkout &amp; Refund Settlement</h3>
                    <span>
                      {detail.final_cancellation_status === "Completed"
                        ? "Hostel admission cancellation and settlement completed"
                        : isZeroRefundCase
                        ? "Zero-refund settlement — complete cancellation after Security checkout"
                        : "Process Razorpay refund settlement after Security checkout"}
                    </span>
                  </div>
                  <span className={`hc-badge ${badgeClass(detail.refund_status)}`}>
                    {detail.refund_status === "Not Required" ? "No Refund Required" : `Refund: ${detail.refund_status}`}
                  </span>
                </div>

                <div className="hc-kv-grid" style={{ marginBottom: 16 }}>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Checkout Pass Code</span>
                    <strong>{detail.checkout?.pass_code || "—"}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Security Checkout Status</span>
                    <strong>{detail.security_checkout_status}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Actual Checkout Date &amp; Time</span>
                    <strong>{detail.checkout?.actual_checkout_at ? formatPortalDateTime(detail.checkout.actual_checkout_at) : "Pending Security Scan"}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Financial Clearance</span>
                    <strong>{detail.financial_clearance_status}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Approved Refund Amount</span>
                    <strong style={{ color: "#0f766e" }}>{formatINR(detail.approved_refund_amount || 0)}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Refund Method</span>
                    <strong>{isZeroRefundCase ? "Not Required" : "Razorpay"}</strong>
                  </div>
                  <div className="hc-kv-item">
                    <span className="hc-kv-label">Refund Status</span>
                    <strong>{detail.refund_status === "Not Required" ? "No Refund Required" : detail.refund_status}</strong>
                  </div>
                </div>

                {detail.final_cancellation_status === "Completed" && (
                  <div className="hc-kv-grid" style={{ marginBottom: 16, paddingTop: 12, borderTop: "1px solid #e2e8f0" }}>
                    <div className="hc-kv-item">
                      <span className="hc-kv-label">Cancellation Status</span>
                      <strong>Completed</strong>
                    </div>
                    <div className="hc-kv-item">
                      <span className="hc-kv-label">Financial Settlement</span>
                      <strong>Completed</strong>
                    </div>
                    <div className="hc-kv-item">
                      <span className="hc-kv-label">Student Portal Access</span>
                      <strong>Deactivated</strong>
                    </div>
                    <div className="hc-kv-item">
                      <span className="hc-kv-label">Room Allocation</span>
                      <strong>Released</strong>
                    </div>
                    <div className="hc-kv-item">
                      <span className="hc-kv-label">Completion Date &amp; Time</span>
                      <strong>{detail.finalized_at ? formatPortalDateTime(detail.finalized_at) : "—"}</strong>
                    </div>
                  </div>
                )}

                {canShowSettlementActions && (
                  <div className="hc-actions-row" style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
                    {isZeroRefundCase ? (
                      <button
                        type="button"
                        className="hc-btn-primary"
                        disabled={acting}
                        onClick={() => callAdminAction("complete", {})}
                      >
                        {acting ? "Completing..." : "Complete Cancellation"}
                      </button>
                    ) : detail.refund_status === "Processing" || detail.refund_status === "Pending" ? (
                      <>
                        <button type="button" className="hc-btn-primary" disabled>
                          Processing Refund
                        </button>
                        <button
                          type="button"
                          className="hc-btn-secondary"
                          disabled={acting}
                          onClick={() => callAdminAction("refund/verify", {})}
                        >
                          Verify Refund Status
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        className="hc-btn-primary"
                        disabled={acting}
                        onClick={() => callAdminAction("refund", {})}
                      >
                        {detail.refund_status === "Failed" ? "Retry Refund" : "Process Refund"}
                      </button>
                    )}
                  </div>
                )}

                {detail.final_cancellation_status === "Completed" && detail.completion_email_status !== "Sent" && (
                  <div style={{ marginBottom: 16 }}>
                    <button
                      type="button"
                      className="hc-btn-secondary"
                      disabled={acting}
                      onClick={() => callAdminAction("email/retry", {})}
                    >
                      Retry Final Completion Email
                    </button>
                  </div>
                )}

                {(detail.refunds || []).length > 0 && (
                  <div className="hc-table-wrap">
                    <table className="hc-table">
                      <thead>
                        <tr>
                          <th>Payment ID</th>
                          <th>Razorpay Refund ID</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Initiated</th>
                          <th>Failure Reason</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.refunds.map((ref) => (
                          <tr key={ref.id}>
                            <td style={{ fontFamily: "monospace" }}>{ref.razorpay_payment_id}</td>
                            <td style={{ fontFamily: "monospace" }}>{ref.razorpay_refund_id || "—"}</td>
                            <td><strong>{formatINR(ref.refund_amount)}</strong></td>
                            <td>
                              <span className={`hc-badge ${badgeClass(ref.refund_status)}`}>
                                {ref.refund_status}
                              </span>
                            </td>
                            <td>{formatPortalDateTime(ref.initiated_at)}</td>
                            <td style={{ whiteSpace: "normal", minWidth: 200 }}>{ref.failure_reason || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {/* AUDIT TIMELINE */}
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Audit Trail &amp; Activity Logs</h3>
                  <span>Full chronological history across Student, Parent, Rector, Admin, Security, and Razorpay</span>
                </div>
              </div>
              <div className="hc-timeline">
                {(detail.timeline || []).map((stage) => (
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
        )}
      </main>

      {rejectModalOpen && (
        <div className="hc-modal-backdrop" role="dialog" aria-modal="true">
          <form className="hc-modal-card" onSubmit={handleReject}>
            <h3 style={{ margin: 0 }}>Reject Hostel Cancellation</h3>
            <p className="hc-help">Mandatory reason required. Any active checkout QR will be revoked.</p>
            <textarea
              className="hc-textarea"
              required
              placeholder="Mandatory rejection reason..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
            />
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button
                type="button"
                className="hc-btn-secondary"
                onClick={() => setRejectModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="hc-btn-danger" disabled={acting}>
                {acting ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
