import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import RectorCancellationShell from "./RectorCancellationShell";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStudentInitials,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "../../components/cancellation/HostelCancellationPortal.css";

const API_URL = API_ORIGIN;

const CHECKLIST_ITEMS = [
  { key: "electrical_inspected", label: "Electrical equipment inspected" },
  { key: "bed_mattress_inspected", label: "Bed and mattress inspected" },
  { key: "hostel_property_inspected", label: "Hostel property inspected" },
  { key: "furniture_inspected", label: "Furniture inspected" },
  { key: "room_key_submitted", label: "Room key submission" }
];

const EMPTY_CHECKLIST = {
  electrical_inspected: false,
  bed_mattress_inspected: false,
  hostel_property_inspected: false,
  furniture_inspected: false,
  room_key_submitted: false
};

const badgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (
    s.includes("completed") ||
    s.includes("approved") ||
    s.includes("verified") ||
    s.includes("successful") ||
    s.includes("submitted")
  ) {
    return "hc-badge-green";
  }
  if (
    s.includes("rejected") ||
    s.includes("failed") ||
    s.includes("pending dues") ||
    s.includes("revoked")
  ) {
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

const extractChecklistFromInspection = (inspection) => ({
  electrical_inspected: Boolean(inspection?.electrical_inspected),
  bed_mattress_inspected: Boolean(inspection?.bed_mattress_inspected),
  hostel_property_inspected: Boolean(inspection?.hostel_property_inspected),
  furniture_inspected: Boolean(inspection?.furniture_inspected),
  room_key_submitted: Boolean(inspection?.room_key_submitted)
});

export default function RectorCancellationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const rectorRemarksRef = useRef(null);

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [photoError, setPhotoError] = useState(false);

  // Room inspection checklist & optional remarks
  const [checklist, setChecklist] = useState(EMPTY_CHECKLIST);
  const [inspectionRemarks, setInspectionRemarks] = useState("");

  // Rector decision remarks (optional for approval, mandatory for rejection)
  const [rectorRemarks, setRectorRemarks] = useState("");

  const syncInspectionDraftFromRequest = useCallback((reqData) => {
    setChecklist(extractChecklistFromInspection(reqData?.inspection));
    setInspectionRemarks(reqData?.inspection?.inspection_remarks || "");
    setPhotoError(false);
  }, []);

  const fetchDetail = useCallback(async ({ preserveDecisionDraft = false } = {}) => {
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

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Failed to load cancellation details.");
      }

      setDetail(data.request);
      syncInspectionDraftFromRequest(data.request);
      if (!preserveDecisionDraft) {
        setRectorRemarks(data.request?.rector_remarks || "");
      }
    } catch (err) {
      setError(err.message || "Unable to fetch cancellation details.");
    } finally {
      setLoading(false);
    }
  }, [id, navigate, syncInspectionDraftFromRequest]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchDetail();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchDetail]);

  const callRectorAction = async (endpoint, body = {}, { preserveDecisionDraft = false } = {}) => {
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
      if (res.status === 401) {
        navigate("/rector/login", { replace: true });
        return null;
      }
      if (!res.ok || !data?.success) {
        await fetchDetail({ preserveDecisionDraft });
        throw new Error(data?.message || "Action failed.");
      }
      setNotice(data.message || "Updated successfully.");
      await fetchDetail({ preserveDecisionDraft });
      return data;
    } catch (err) {
      setError(err.message || "Request failed.");
      return null;
    }
  };

  const isRectorPending =
    detail?.rector_approval_status === "Pending" &&
    detail?.final_cancellation_status === "In Progress";

  const savedChecklist = extractChecklistFromInspection(detail?.inspection);
  const savedInspectionRemarks = String(detail?.inspection?.inspection_remarks || "");

  const isSavedInspectionCompleted = Boolean(
    detail &&
      detail.room_inspection_status === "Completed" &&
      detail.inspection?.inspection_status === "Completed" &&
      CHECKLIST_ITEMS.every((item) => Boolean(savedChecklist[item.key]))
  );

  const allChecklistItemsChecked = CHECKLIST_ITEMS.every((item) => Boolean(checklist[item.key]));

  const hasUnsavedInspectionChanges =
    CHECKLIST_ITEMS.some(
      (item) => Boolean(checklist[item.key]) !== Boolean(savedChecklist[item.key])
    ) || String(inspectionRemarks || "") !== savedInspectionRemarks;

  const isParentVerified =
    Boolean(detail?.parent_verified) || detail?.parent_verification_status === "Verified";

  const canApprove = Boolean(
    isRectorPending &&
      isParentVerified &&
      isSavedInspectionCompleted &&
      allChecklistItemsChecked &&
      !hasUnsavedInspectionChanges
  );

  const inspectionBadgeStatus =
    detail?.inspection?.inspection_status || detail?.room_inspection_status || "Pending";

  const handleToggleChecklistItem = (key) => {
    if (!isRectorPending || saving || approving || rejecting) return;
    setError("");
    setNotice("");
    setChecklist((prev) => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleSaveInspection = async () => {
    if (!isRectorPending) return;
    setSaving(true);
    try {
      await callRectorAction(
        "inspection",
        {
          electrical_inspected: Boolean(checklist.electrical_inspected),
          bed_mattress_inspected: Boolean(checklist.bed_mattress_inspected),
          hostel_property_inspected: Boolean(checklist.hostel_property_inspected),
          furniture_inspected: Boolean(checklist.furniture_inspected),
          room_key_submitted: Boolean(checklist.room_key_submitted),
          inspection_remarks: inspectionRemarks
        },
        { preserveDecisionDraft: true }
      );
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!detail) return;
    if (!canApprove) {
      setError(
        hasUnsavedInspectionChanges
          ? "Please save your updated Room Inspection Checklist before approving."
          : "All 5 room inspection items must be checked and saved before approval."
      );
      return;
    }

    setApproving(true);
    try {
      await callRectorAction("approve", {
        rector_remarks: rectorRemarks.trim()
      });
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!isRectorPending) return;
    const trimmedReason = rectorRemarks.trim();
    if (trimmedReason.length < 5) {
      setNotice("");
      setError("Rector remarks are mandatory to reject an application (minimum 5 characters).");
      rectorRemarksRef.current?.focus();
      return;
    }

    setRejecting(true);
    try {
      await callRectorAction("reject", {
        rejection_reason: trimmedReason,
        rector_remarks: trimmedReason
      });
    } finally {
      setRejecting(false);
    }
  };

  const rawPhotoUrl = resolveStudentPhotoUrl(detail?.student_photo);
  const photoUrl = !photoError ? rawPhotoUrl : "";

  let approvalHint = "";
  if (isRectorPending && !canApprove) {
    if (!isParentVerified) {
      approvalHint = "Parent OTP verification must be completed before approval.";
    } else if (hasUnsavedInspectionChanges) {
      approvalHint = "Inspection checklist modified. Click Save Room Inspection to enable approval.";
    } else if (!isSavedInspectionCompleted) {
      approvalHint = "Check all 5 inspection items and click Save Room Inspection to enable approval.";
    }
  }

  return (
    <RectorCancellationShell>
      <header className="rc-header">
        <div className="rc-header-titles">
          <span className="hc-eyebrow">Rector Cancellation Review</span>
          <h1>{detail ? `Request ID: ${detail.cancellation_code}` : `Request #${id}`}</h1>
        </div>
        <button
          type="button"
          className="hc-btn-secondary rc-back-btn"
          onClick={() => navigate("/rector/hostel-cancellation")}
        >
          Back to Cancellation List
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

      {loading ? (
        <section className="hc-card">
          <p className="hc-help">Loading cancellation request details...</p>
        </section>
      ) : !detail ? (
        <section className="hc-card">
          <p className="hc-help">Unable to display cancellation request details.</p>
          <div className="rc-actions-bar">
            <button type="button" className="hc-btn-primary" onClick={() => fetchDetail()}>
              Retry
            </button>
          </div>
        </section>
      ) : (
        <>
          {/* CARD 1: STUDENT DETAILS */}
          <section className="hc-card" aria-labelledby="rc-student-details-heading">
            <div className="hc-card-header">
              <h2 id="rc-student-details-heading">Student Details</h2>
            </div>

            <div className="rc-student-profile">
              <div className="rc-student-avatar">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={detail.student_name || "Student"}
                    onError={() => setPhotoError(true)}
                  />
                ) : (
                  getStudentInitials(detail.student_name)
                )}
              </div>
              <div className="rc-student-identity">
                <h3>{detail.student_name || "—"}</h3>
              </div>
            </div>

            <div className="rc-student-grid">
              <div className="hc-kv-item">
                <span className="hc-kv-label">Student ID</span>
                <strong>{detail.student_identifier || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Hostel Name</span>
                <strong>{detail.hostel_name || detail.student_hostel || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Block</span>
                <strong>{detail.block || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Room Number</span>
                <strong>{detail.room_no || "Not Allocated"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Bed Number</span>
                <strong>
                  {detail.bed_no !== null && detail.bed_no !== undefined ? detail.bed_no : "—"}
                </strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Institute</span>
                <strong>{detail.student_institute || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Course</span>
                <strong>{detail.student_course || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Mobile Number</span>
                <strong>{detail.student_mobile || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Email Address</span>
                <strong>{detail.student_email || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Parent OTP Verification Status</span>
                <span>
                  <span className={`hc-badge ${badgeClass(detail.parent_verification_status)}`}>
                    {detail.parent_verification_status || "Pending"}
                  </span>
                </span>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Application Submitted Date</span>
                <strong>{formatPortalDateTime(detail.created_at)}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Expected Leaving Date</span>
                <strong>{formatPortalDate(detail.expected_leaving_date)}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Current Application Status</span>
                <span>
                  <span className={`hc-badge ${badgeClass(detail.overall_status)}`}>
                    {detail.overall_status}
                  </span>
                </span>
              </div>
              <div className="hc-kv-item rc-span-2-desktop">
                <span className="hc-kv-label">Permanent Address</span>
                <strong>{detail.permanent_address || "—"}</strong>
              </div>
              <div className="hc-kv-item hc-col-full">
                <span className="hc-kv-label">Cancellation Reason</span>
                <strong>{detail.cancellation_reason || "—"}</strong>
              </div>
            </div>
          </section>

          {/* CARD 2: ROOM INSPECTION CHECKLIST */}
          <section className="hc-card" aria-labelledby="rc-inspection-heading">
            <div className="hc-card-header">
              <h2 id="rc-inspection-heading">Room Inspection Checklist</h2>
              <span className={`hc-badge ${badgeClass(inspectionBadgeStatus)}`}>
                {inspectionBadgeStatus}
              </span>
            </div>

            <div className="rc-checklist-grid">
              {CHECKLIST_ITEMS.map((item) => {
                const checked = Boolean(checklist[item.key]);
                return (
                  <label
                    key={item.key}
                    className={`rc-checklist-item${checked ? " is-checked" : ""}${
                      !isRectorPending ? " is-disabled" : ""
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={!isRectorPending || saving || approving || rejecting}
                      onChange={() => handleToggleChecklistItem(item.key)}
                    />
                    <span>{item.label}</span>
                  </label>
                );
              })}
            </div>

            <div className="hc-field rc-section-block">
              <label htmlFor="rc-inspection-remarks">Inspection Remarks (Optional)</label>
              <textarea
                id="rc-inspection-remarks"
                className="hc-textarea"
                rows={3}
                disabled={!isRectorPending || saving || approving || rejecting}
                placeholder="Add optional inspection remarks..."
                value={inspectionRemarks}
                onChange={(e) => {
                  setError("");
                  setNotice("");
                  setInspectionRemarks(e.target.value);
                }}
              />
            </div>

            {isSavedInspectionCompleted && detail.inspection?.inspection_completed_at && (
              <p className="hc-help rc-meta-line">
                Completed on {formatPortalDateTime(detail.inspection.inspection_completed_at)}
                {detail.inspection.inspected_by_name
                  ? ` by ${detail.inspection.inspected_by_name}`
                  : ""}
                .
              </p>
            )}

            {isRectorPending && (
              <div className="rc-actions-bar">
                <button
                  type="button"
                  className="hc-btn-primary"
                  disabled={saving || approving || rejecting}
                  onClick={handleSaveInspection}
                >
                  {saving ? "Saving..." : "Save Room Inspection"}
                </button>
              </div>
            )}
          </section>

          {/* CARD 3: RECTOR DECISION */}
          <section className="hc-card" aria-labelledby="rc-decision-heading">
            <div className="hc-card-header">
              <h2 id="rc-decision-heading">Rector Decision</h2>
              {detail.rector_approval_status !== "Pending" && (
                <span className={`hc-badge ${badgeClass(detail.rector_approval_status)}`}>
                  {detail.rector_approval_status}
                </span>
              )}
            </div>

            {isRectorPending ? (
              <>
                <div className="hc-field">
                  <label htmlFor="rc-rector-remarks">Rector Remarks</label>
                  <textarea
                    id="rc-rector-remarks"
                    ref={rectorRemarksRef}
                    className="hc-textarea"
                    rows={3}
                    disabled={approving || rejecting || saving}
                    placeholder="Optional for approval; mandatory (minimum 5 characters) when rejecting..."
                    value={rectorRemarks}
                    onChange={(e) => {
                      setError("");
                      setRectorRemarks(e.target.value);
                    }}
                  />
                </div>

                <div className="rc-actions-bar">
                  <button
                    type="button"
                    className="hc-btn-primary"
                    disabled={!canApprove || approving || saving || rejecting}
                    onClick={handleApprove}
                  >
                    {approving ? "Approving..." : "Approve and Forward to Admin"}
                  </button>
                  <button
                    type="button"
                    className="hc-btn-danger"
                    disabled={rejecting || approving || saving}
                    onClick={handleReject}
                  >
                    {rejecting ? "Rejecting..." : "Reject Application"}
                  </button>
                </div>

                {approvalHint && <p className="hc-help rc-decision-hint">{approvalHint}</p>}
              </>
            ) : detail.rector_approval_status === "Approved" ? (
              <div className="hc-alert hc-alert-success">
                <span>
                  <strong>Approved and forwarded to Admin</strong>
                  {detail.rector_action_at
                    ? ` on ${formatPortalDateTime(detail.rector_action_at)}`
                    : ""}
                  {detail.rector_name ? ` by ${detail.rector_name}` : ""}.
                  {detail.rector_remarks ? ` Remarks: ${detail.rector_remarks}` : ""}
                </span>
              </div>
            ) : (
              <div className="hc-alert hc-alert-error">
                <span>
                  <strong>Application Rejected</strong>
                  {detail.rejected_at || detail.rector_action_at
                    ? ` on ${formatPortalDateTime(detail.rejected_at || detail.rector_action_at)}`
                    : ""}
                  {detail.rector_name ? ` by ${detail.rector_name}` : ""}. Reason:{" "}
                  {detail.rejection_reason || detail.rector_remarks || "No reason provided."}
                </span>
              </div>
            )}
          </section>
        </>
      )}
    </RectorCancellationShell>
  );
}
