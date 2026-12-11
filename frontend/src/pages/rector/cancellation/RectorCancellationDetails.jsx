import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import RectorCancellationShell from "./RectorCancellationShell";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStudentInitials,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "../../components/cancellation/HostelCancellationPortal.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const badgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("completed") || s.includes("approved") || s.includes("verified") || s.includes("successful") || s.includes("submitted")) return "hc-badge-green";
  if (s.includes("rejected") || s.includes("failed") || s.includes("pending dues") || s.includes("revoked")) return "hc-badge-red";
  if (s.includes("awaiting") || s.includes("processing")) return "hc-badge-teal";
  if (s.includes("pending")) return "hc-badge-amber";
  return "hc-badge-slate";
};

// 5-item inspection checklist - simplified from 7 items
const CHECKLIST_ITEMS = [
  { key: "electrical_inspected", label: "Electrical Items Inspected" },
  { key: "bed_mattress_inspected", label: "Bed & Mattress Inspected" },
  { key: "hostel_property_inspected", label: "Hostel Property Inspected" },
  { key: "furniture_inspected", label: "Furniture Inspected" },
  { key: "room_key_submitted", label: "Room Key Submitted" }
];

export default function RectorCancellationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Inspection state - 5 checklist items only
  const [checklist, setChecklist] = useState({});
  const [inspectionRemarks, setInspectionRemarks] = useState("");

  // Rejection modal state
  const [rejectModalOpen, setRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState("");

  const fetchDetail = useCallback(async () => {
    const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
    if (!token) {
      navigate("/rector/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_URL}/api/rector/hostel-cancellation/${id}`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        navigate("/rector/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Failed to load cancellation details.");
      }

      setDetail(data.request);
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

  // Load saved inspection data into checklist state
  useEffect(() => {
    if (detail?.inspection) {
      const saved = {
        electrical_inspected: Boolean(detail.inspection.electrical_inspected),
        bed_mattress_inspected: Boolean(detail.inspection.bed_mattress_inspected),
        hostel_property_inspected: Boolean(detail.inspection.hostel_property_inspected),
        furniture_inspected: Boolean(detail.inspection.furniture_inspected),
        room_key_submitted: Boolean(detail.inspection.room_key_submitted)
      };
      // Defer state updates to avoid synchronous setState in effect
      setTimeout(() => {
        setChecklist(saved);
        setInspectionRemarks(detail.inspection.inspection_remarks || "");
      }, 0);
    }
  }, [detail?.inspection]);

  const callRectorAction = async (endpoint, body = {}) => {
    const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
    if (!token) {
      navigate("/rector/login", { replace: true });
      return null;
    }

    setError("");
    setNotice("");
    try {
      const res = await fetch(`${API_URL}/api/rector/hostel-cancellation/${id}/${endpoint}`, {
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
    }
  };

  const handleSaveInspection = async () => {
    const incomplete = CHECKLIST_ITEMS.filter((item) => !checklist[item.key]);
    if (incomplete.length > 0) {
      setError(`Please complete all 5 inspection items before saving. Missing: ${incomplete.map(i => i.label).join(", ")}`);
      return;
    }

    setSaving(true);
    try {
      await callRectorAction("room-inspection", {
        checklist,
        inspection_remarks: inspectionRemarks
      });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!detail) return;

    // Approval requires: all 5 inspection items completed
    const allComplete = CHECKLIST_ITEMS.every((item) => checklist[item.key]);
    if (!allComplete) {
      setError("Cannot approve: All 5 inspection checklist items must be completed and saved first.");
      return;
    }

    setApproving(true);
    try {
      await callRectorAction("approve", {});
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      setError("Rejection reason is mandatory (minimum 5 characters).");
      return;
    }
    setRejecting(true);
    try {
      const ok = await callRectorAction("reject", { rejection_reason: rejectionReason });
      if (ok) {
        setRejectModalOpen(false);
        setRejectionReason("");
      }
    } finally {
      setRejecting(false);
    }
  };

  const canSaveInspection = detail?.room_inspection_status !== "Completed" && detail?.final_cancellation_status === "In Progress";
  const canApprove = detail?.room_inspection_status === "Completed" && detail?.rector_approval_status === "Pending" && detail?.final_cancellation_status === "In Progress";

  const allItemsComplete = CHECKLIST_ITEMS.every((item) => checklist[item.key]);
  const completedCount = CHECKLIST_ITEMS.filter((item) => checklist[item.key]).length;

  const photoUrl = resolveStudentPhotoUrl(detail?.student_photo);

  return (
    <RectorCancellationShell>
      <header className="hc-topbar">
        <div>
          <span className="hc-eyebrow">RECTOR VERIFICATION</span>
          <h1>{detail ? `Cancellation · ${detail.cancellation_code}` : "Cancellation Details"}</h1>
          <p>Review application, record 5-point room inspection & key submission, and forward to Admin for financial clearance.</p>
        </div>
        <button type="button" className="hc-btn-secondary" onClick={() => navigate("/rector/hostel-cancellation")}>
          Back to Requests
        </button>
      </header>

      {error && <div className="hc-alert hc-alert-error" role="alert"><span>{error}</span></div>}
      {notice && <div className="hc-alert hc-alert-success" role="status"><span>{notice}</span></div>}

      {loading || !detail ? (
        <section className="hc-card"><p className="hc-help">{loading ? "Loading complete application details..." : "Record not found."}</p></section>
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
                <span className="hc-kv-label">Rector Approval Status</span>
                <strong>{detail.rector_approval_status}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Room Inspection &amp; Key</span>
                <strong>{detail.room_inspection_status} · Key {detail.key_submission_status}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Admin Approval</span>
                <strong>{detail.admin_approval_status}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Financial Clearance</span>
                <strong>{detail.financial_clearance_status}</strong>
              </div>
              <div className="hc-kv-item hc-col-full">
                <span className="hc-kv-label">Cancellation Reason</span>
                <strong>{detail.cancellation_reason}</strong>
              </div>
            </div>
          </section>

          {/* 5-POINT ROOM INSPECTION CHECKLIST */}
          <section className="hc-card">
            <div className="hc-card-header">
              <div>
                <h3>Room Inspection Checklist (5 Items)</h3>
                <span>All items must be completed before approval. Progress: {completedCount}/5</span>
              </div>
              {detail.room_inspection_status === "Completed" && <span className="hc-badge hc-badge-green">Inspection Completed</span>}
            </div>

            {detail.room_inspection_status !== "Completed" && detail.final_cancellation_status === "In Progress" && (
              <div style={{ marginBottom: 16, padding: 12, background: "#f0fdfa", borderRadius: 8, border: "1px solid #a7f3d0" }}>
                <strong style={{ color: "#065f46" }}>Inspection In Progress</strong>
                <span style={{ marginLeft: 12, color: "#047857" }}>{completedCount} of 5 items completed</span>
              </div>
            )}

            <div className="hc-checklist">
              {CHECKLIST_ITEMS.map((item) => (
                <label key={item.key} className="hc-checklist-item">
                  <input
                    type="checkbox"
                    checked={checklist[item.key]}
                    onChange={() => {
                      if (detail.room_inspection_status !== "Completed" && detail.final_cancellation_status === "In Progress") {
                        setChecklist((prev) => ({ ...prev, [item.key]: !prev[item.key] }));
                      }
                    }}
                    disabled={detail.room_inspection_status === "Completed" || detail.final_cancellation_status !== "In Progress"}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            {detail.inspection?.actual_inspection_at && (
              <div className="hc-help" style={{ marginTop: 12, fontSize: 13 }}>
                Last inspected: {formatPortalDateTime(detail.inspection.actual_inspection_at)}
                {detail.inspection.inspected_by_name ? ` by ${detail.inspection.inspected_by_name}` : ""}
              </div>
            )}

            <div className="hc-field" style={{ marginTop: 16 }}>
              <label htmlFor="inspection-remarks">Inspection Remarks (Optional)</label>
              <textarea
                id="inspection-remarks"
                className="hc-textarea"
                placeholder="Record any observations about room condition..."
                value={inspectionRemarks}
                onChange={(e) => {
                  if (detail.room_inspection_status !== "Completed" && detail.final_cancellation_status === "In Progress") {
                    setInspectionRemarks(e.target.value);
                  }
                }}
                disabled={detail.room_inspection_status === "Completed" || detail.final_cancellation_status !== "In Progress"}
                rows={3}
              />
            </div>

            {detail.inspection?.inspection_remarks && (
              <div className="hc-help" style={{ marginTop: 8 }}>
                <strong>Saved Remarks:</strong> {detail.inspection.inspection_remarks}
              </div>
            )}

            {canSaveInspection && (
              <div style={{ marginTop: 16, display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="hc-btn-primary"
                  disabled={saving || allItemsComplete === false}
                  onClick={handleSaveInspection}
                >
                  {saving ? "Saving..." : allItemsComplete ? "Save Inspection Record" : "Complete all 5 items to save"}
                </button>
              </div>
            )}

            {detail.room_inspection_status === "Completed" && (
              <div className="hc-help" style={{ marginTop: 12 }}>
                <strong>Inspection completed.</strong> All 5 checklist items recorded.
                {detail.inspection?.inspected_by_name && ` Inspected by ${detail.inspection.inspected_by_name} on ${formatPortalDateTime(detail.inspection.actual_inspection_at)}.`}
              </div>
            )}
          </section>

          {/* RECTOR APPROVAL / REJECTION ACTIONS */}
          <section className="hc-card">
            <div className="hc-card-header">
              <div>
                <h3>Forward to Admin</h3>
                <span>Approval requires all 5 inspection items completed and saved.</span>
              </div>
            </div>

            {canApprove && (
              <div className="hc-actions-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="hc-btn-primary"
                  disabled={approving}
                  onClick={handleApprove}
                >
                  {approving ? "Approving..." : "Approve & Forward to Admin"}
                </button>
                <button
                  type="button"
                  className="hc-btn-danger"
                  disabled={rejecting}
                  onClick={() => setRejectModalOpen(true)}
                >
                  Reject Application
                </button>
              </div>
            )}

            {detail.rector_approval_status === "Approved" && (
              <div className="hc-alert hc-alert-success" style={{ marginTop: 12 }}>
                <span><strong>Approved & Forwarded to Admin.</strong> Awaiting financial verification and final checkout pass generation.</span>
              </div>
            )}

            {detail.rector_approval_status === "Rejected" && (
              <div className="hc-alert hc-alert-error" style={{ marginTop: 12 }}>
                <span><strong>Rejected.</strong> {detail.rejection_reason || "No reason provided."}</span>
              </div>
            )}

            {!canApprove && detail.rector_approval_status === "Pending" && (
              <div className="hc-help" style={{ marginTop: 8 }}>
                <strong>Approval not available:</strong>
                {detail.room_inspection_status !== "Completed" ? " Complete the 5-point room inspection and save it first." : " Awaiting inspection completion."}
              </div>
            )}
          </section>

          {/* AUDIT TIMELINE */}
          <section className="hc-card">
            <div className="hc-card-header">
              <div>
                <h3>Activity Timeline</h3>
                <span>Chronological history across Student, Parent, Rector, Admin, Security, and Razorpay</span>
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

      {/* REJECTION MODAL */}
      {rejectModalOpen && (
        <div className="hc-modal-backdrop" role="dialog" aria-modal="true">
          <form className="hc-modal-card" onSubmit={handleReject}>
            <h3 style={{ margin: 0 }}>Reject Hostel Cancellation</h3>
            <p className="hc-help">Mandatory reason required. This will stop the cancellation process.</p>
            <textarea
              className="hc-textarea"
              required
              placeholder="Mandatory rejection reason (minimum 5 characters)..."
              value={rejectionReason}
              onChange={(e) => setRejectionReason(e.target.value)}
            />
            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
              <button type="button" className="hc-btn-secondary" onClick={() => setRejectModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="hc-btn-danger" disabled={rejecting}>
                {rejecting ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}
    </RectorCancellationShell>
  );
}