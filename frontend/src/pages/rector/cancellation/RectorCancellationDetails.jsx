import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import RectorCancellationShell from "./RectorCancellationShell";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStudentInitials,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const toLocalDatetimeInput = (iso) => {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const CHECKLIST_ITEMS = [
  { key: "room_inspected", label: "Room inspected" },
  { key: "bed_mattress_inspected", label: "Bed and mattress inspected" },
  { key: "furniture_inspected", label: "Furniture inspected" },
  { key: "electrical_inspected", label: "Electrical equipment inspected" },
  { key: "hostel_property_inspected", label: "Hostel property inspected" },
  { key: "belongings_removed", label: "Personal belongings removed" },
  { key: "room_condition_verified", label: "Room condition verified" }
];

export default function RectorCancellationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);

  // Room Inspection form state
  const [checklist, setChecklist] = useState({
    room_inspected: false,
    bed_mattress_inspected: false,
    furniture_inspected: false,
    electrical_inspected: false,
    hostel_property_inspected: false,
    belongings_removed: false,
    room_condition_verified: false
  });
  const [inspectionRemarks, setInspectionRemarks] = useState("");
  const [damageDetails, setDamageDetails] = useState("");
  const [recommendedDamage, setRecommendedDamage] = useState("0");
  const [actualInspectionAt, setActualInspectionAt] = useState(() => toLocalDatetimeInput());

  // Key Submission state
  const [keyReturned, setKeyReturned] = useState("Yes");
  const [keySubmissionAt, setKeySubmissionAt] = useState(() => toLocalDatetimeInput());
  const [keyRemarks, setKeyRemarks] = useState("");

  // Rector Action state
  const [rectorRemarks, setRectorRemarks] = useState("");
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
        throw new Error(data?.message || "Failed to fetch cancellation details.");
      }

      const r = data.request;
      setDetail(r);

      if (r.inspection) {
        setChecklist({
          room_inspected: Boolean(r.inspection.room_inspected),
          bed_mattress_inspected: Boolean(r.inspection.bed_mattress_inspected),
          furniture_inspected: Boolean(r.inspection.furniture_inspected),
          electrical_inspected: Boolean(r.inspection.electrical_inspected),
          hostel_property_inspected: Boolean(r.inspection.hostel_property_inspected),
          belongings_removed: Boolean(r.inspection.belongings_removed),
          room_condition_verified: Boolean(r.inspection.room_condition_verified)
        });
        setInspectionRemarks(r.inspection.inspection_remarks || "");
        setDamageDetails(r.inspection.damage_details || "");
        setRecommendedDamage(String(r.inspection.recommended_damage_charges ?? 0));
        if (r.inspection.actual_inspection_at) {
          setActualInspectionAt(toLocalDatetimeInput(r.inspection.actual_inspection_at));
        }
        if (r.inspection.key_returned !== null && r.inspection.key_returned !== undefined) {
          setKeyReturned(r.inspection.key_returned ? "Yes" : "No");
        }
        if (r.inspection.key_submission_at) {
          setKeySubmissionAt(toLocalDatetimeInput(r.inspection.key_submission_at));
        }
        setKeyRemarks(r.inspection.key_remarks || "");
      }
      setRectorRemarks(r.rector_remarks || "");
    } catch (err) {
      setError(err.message || "Failed to load application details.");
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

  const postAction = async (endpoint, body) => {
    const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
    if (!token) {
      navigate("/rector/login", { replace: true });
      return null;
    }

    setSaving(true);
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
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Action failed.");
      }
      setNotice(data.message || "Saved successfully.");
      await fetchDetail();
      return data;
    } catch (err) {
      setError(err.message || "Action failed.");
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveInspection = (e) => {
    e.preventDefault();
    postAction("inspection", {
      ...checklist,
      inspection_remarks: inspectionRemarks,
      damage_details: damageDetails,
      recommended_damage_charges: Number(recommendedDamage || 0),
      actual_inspection_at: actualInspectionAt ? new Date(actualInspectionAt).toISOString() : undefined
    });
  };

  const handleSaveKeySubmission = (e) => {
    e.preventDefault();
    postAction("key-submission", {
      key_returned: keyReturned === "Yes",
      key_submission_at: keySubmissionAt ? new Date(keySubmissionAt).toISOString() : undefined,
      key_remarks: keyRemarks
    });
  };

  const handleApproveForward = () => {
    postAction("approve", { rector_remarks: rectorRemarks });
  };

  const handleRejectSubmit = async (e) => {
    e.preventDefault();
    if (!rejectionReason.trim() || rejectionReason.trim().length < 5) {
      setError("Please enter a rejection reason (minimum 5 characters).");
      return;
    }
    const ok = await postAction("reject", { rejection_reason: rejectionReason });
    if (ok) {
      setRejectModalOpen(false);
      setRejectionReason("");
    }
  };

  const isPendingRector = detail?.rector_approval_status === "Pending" && detail?.final_cancellation_status === "In Progress";
  const canApproveForward =
    isPendingRector &&
    detail?.room_inspection_status === "Completed" &&
    detail?.key_submission_status === "Submitted";

  const photoUrl = resolveStudentPhotoUrl(detail?.student_photo);

  return (
    <RectorCancellationShell>
      <header className="hc-topbar">
        <div>
          <span className="hc-eyebrow">RECTOR CANCELLATION REVIEW</span>
          <h1>{detail ? `Request · ${detail.cancellation_code}` : "Cancellation Details"}</h1>
          <p>Verify student records, complete room inspection and key return, then forward to Admin or reject.</p>
        </div>
        <button
          type="button"
          className="hc-btn-secondary"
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

      {loading || !detail ? (
        <section className="hc-card">
          <p className="hc-help">{loading ? "Loading cancellation record..." : "Record unavailable."}</p>
        </section>
      ) : (
        <>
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
                <span className="hc-kv-label">Institute &amp; Course</span>
                <strong>{detail.student_institute || "—"} · {detail.student_course || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Student Mobile &amp; Email</span>
                <strong>{detail.student_mobile || "—"} · {detail.student_email || "—"}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Parent Verification</span>
                <strong>{detail.parent_verification_status} ({detail.masked_parent_email})</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Application Submitted</span>
                <strong>{formatPortalDateTime(detail.created_at)}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Expected Leaving Date</span>
                <strong>{formatPortalDate(detail.expected_leaving_date)}</strong>
              </div>
              <div className="hc-kv-item">
                <span className="hc-kv-label">Overall Status</span>
                <strong>{detail.overall_status}</strong>
              </div>
              <div className="hc-kv-item hc-col-full">
                <span className="hc-kv-label">Permanent Address</span>
                <strong>{detail.permanent_address}</strong>
              </div>
              <div className="hc-kv-item hc-col-full">
                <span className="hc-kv-label">Cancellation Reason</span>
                <strong>{detail.cancellation_reason}</strong>
              </div>
            </div>
          </section>

          {/* ROOM INSPECTION */}
          <form className="hc-card" onSubmit={handleSaveInspection}>
            <div className="hc-card-header">
              <div>
                <h3>Room Inspection Checklist</h3>
                <span>All 7 checklist items must be verified before Rector approval</span>
              </div>
              <span className={`hc-badge ${detail.room_inspection_status === "Completed" ? "hc-badge-green" : "hc-badge-amber"}`}>
                {detail.room_inspection_status}
              </span>
            </div>

            <div className="hc-checklist-grid" style={{ marginBottom: 16 }}>
              {CHECKLIST_ITEMS.map((item) => (
                <label key={item.key} className="hc-checkbox-label">
                  <input
                    type="checkbox"
                    disabled={!isPendingRector}
                    checked={Boolean(checklist[item.key])}
                    onChange={(e) =>
                      setChecklist((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div className="hc-form-grid">
              <div className="hc-field">
                <label htmlFor="rc-insp-dt">Actual Inspection Date &amp; Time</label>
                <input
                  id="rc-insp-dt"
                  type="datetime-local"
                  className="hc-input"
                  disabled={!isPendingRector}
                  value={actualInspectionAt}
                  onChange={(e) => setActualInspectionAt(e.target.value)}
                />
              </div>

              <div className="hc-field">
                <label htmlFor="rc-dmg-amt">Recommended Damage Charges (₹)</label>
                <input
                  id="rc-dmg-amt"
                  type="number"
                  min="0"
                  step="0.01"
                  className="hc-input"
                  disabled={!isPendingRector}
                  value={recommendedDamage}
                  onChange={(e) => setRecommendedDamage(e.target.value)}
                />
              </div>

              <div className="hc-field hc-col-full">
                <label htmlFor="rc-dmg-det">Damage Details (If Any)</label>
                <input
                  id="rc-dmg-det"
                  type="text"
                  className="hc-input"
                  disabled={!isPendingRector}
                  placeholder="Describe any room/furniture/fixture damages"
                  value={damageDetails}
                  onChange={(e) => setDamageDetails(e.target.value)}
                />
              </div>

              <div className="hc-field hc-col-full">
                <label htmlFor="rc-insp-rem">Inspection Remarks</label>
                <textarea
                  id="rc-insp-rem"
                  className="hc-textarea"
                  disabled={!isPendingRector}
                  placeholder="Record physical room condition remarks"
                  value={inspectionRemarks}
                  onChange={(e) => setInspectionRemarks(e.target.value)}
                />
              </div>
            </div>

            {isPendingRector && (
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="hc-btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Save Room Inspection"}
                </button>
              </div>
            )}
          </form>

          {/* ROOM KEY SUBMISSION */}
          <form className="hc-card" onSubmit={handleSaveKeySubmission}>
            <div className="hc-card-header">
              <div>
                <h3>Room Key Submission</h3>
                <span>Confirm physical handover of room and wardrobe/almirah keys</span>
              </div>
              <span className={`hc-badge ${detail.key_submission_status === "Submitted" ? "hc-badge-green" : "hc-badge-amber"}`}>
                {detail.key_submission_status}
              </span>
            </div>

            <div className="hc-form-grid">
              <div className="hc-field">
                <label htmlFor="rc-key-ret">Room Key Returned</label>
                <select
                  id="rc-key-ret"
                  className="hc-select"
                  disabled={!isPendingRector}
                  value={keyReturned}
                  onChange={(e) => setKeyReturned(e.target.value)}
                >
                  <option value="Yes">Yes — Room Key Returned</option>
                  <option value="No">No — Key Not Returned</option>
                </select>
              </div>

              <div className="hc-field">
                <label htmlFor="rc-key-dt">Key Submission Date &amp; Time</label>
                <input
                  id="rc-key-dt"
                  type="datetime-local"
                  className="hc-input"
                  disabled={!isPendingRector}
                  value={keySubmissionAt}
                  onChange={(e) => setKeySubmissionAt(e.target.value)}
                />
              </div>

              <div className="hc-field hc-col-full">
                <label htmlFor="rc-key-rem">Key Submission Remarks</label>
                <input
                  id="rc-key-rem"
                  type="text"
                  className="hc-input"
                  disabled={!isPendingRector}
                  placeholder="Optional handover remarks"
                  value={keyRemarks}
                  onChange={(e) => setKeyRemarks(e.target.value)}
                />
              </div>
            </div>

            {isPendingRector && (
              <div style={{ marginTop: 14 }}>
                <button type="submit" className="hc-btn-primary" disabled={saving}>
                  {saving ? "Saving..." : "Confirm Room Key Submission"}
                </button>
              </div>
            )}
          </form>

          {/* RECTOR APPROVAL OR REJECTION */}
          {isPendingRector && (
            <section className="hc-card">
              <div className="hc-card-header">
                <div>
                  <h3>Rector Decision</h3>
                  <span>Room and bed will remain allocated until final checkout and refund completion</span>
                </div>
              </div>

              <div className="hc-field" style={{ marginBottom: 14 }}>
                <label htmlFor="rc-final-rem">Rector Remarks (Optional for Approval)</label>
                <input
                  id="rc-final-rem"
                  type="text"
                  className="hc-input"
                  placeholder="Optional forwarding note for Admin"
                  value={rectorRemarks}
                  onChange={(e) => setRectorRemarks(e.target.value)}
                />
              </div>

              <div className="hc-actions-row" style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="hc-btn-primary"
                  disabled={saving || !canApproveForward}
                  onClick={handleApproveForward}
                >
                  Approve and Forward to Admin
                </button>
                <button
                  type="button"
                  className="hc-btn-danger"
                  disabled={saving}
                  onClick={() => setRejectModalOpen(true)}
                >
                  Reject Application
                </button>
              </div>

              {!canApproveForward && (
                <p className="hc-help" style={{ marginTop: 10 }}>
                  Complete all 7 Room Inspection items and mark Room Key Returned = Yes to enable
                  Approve and Forward to Admin.
                </p>
              )}
            </section>
          )}
        </>
      )}

      {rejectModalOpen && (
        <div className="hc-modal-backdrop" role="dialog" aria-modal="true">
          <form className="hc-modal-card" onSubmit={handleRejectSubmit}>
            <h3 style={{ margin: 0 }}>Reject Cancellation Application</h3>
            <p className="hc-help">Provide a mandatory clear rejection reason for the student.</p>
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
              <button type="submit" className="hc-btn-danger" disabled={saving}>
                {saving ? "Rejecting..." : "Confirm Reject"}
              </button>
            </div>
          </form>
        </div>
      )}
    </RectorCancellationShell>
  );
}
