import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import SecurityVisitorShell from "../visitor/SecurityVisitorShell";
import {
  formatPortalDate,
  formatPortalDateTime,
  getStudentInitials,
  resolveStudentPhotoUrl
} from "../../components/student/studentPortalUtils";
import "../../components/cancellation/HostelCancellationPortal.css";
import "../../staff/cricketbox/StaffCricketPortal.css";

const API_URL = API_ORIGIN;
const SCANNER_ELEMENT_ID = "sec-hc-qr-reader";

const mapCameraError = (err) => {
  if (typeof window !== "undefined" && window.isSecureContext === false) {
    return "Camera access requires HTTPS. Please open the Security portal over HTTPS.";
  }
  const text = `${err?.name || ""} ${err?.message || err || ""}`.toLowerCase();
  if (text.includes("notallowed") || text.includes("permission")) {
    return "Camera permission denied. Please allow camera access in browser settings.";
  }
  if (text.includes("notfound") || text.includes("requested device not found")) {
    return "Camera not available on this device.";
  }
  if (text.includes("notreadable") || text.includes("trackstarterror") || text.includes("in use")) {
    return "Camera is already in use by another application or tab.";
  }
  return "Camera initialization failed. Please use manual token verification below.";
};

export default function SecurityHostelCheckout() {
  const navigate = useNavigate();
  const scannerRef = useRef(null);
  const readerHostRef = useRef(null);
  const mountedRef = useRef(true);
  const startAttemptRef = useRef(0);
  const processingRef = useRef(false);

  const [cameraReady, setCameraReady] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [verifiedToken, setVerifiedToken] = useState("");
  const [checkoutDetail, setCheckoutDetail] = useState(null);
  const [identityVerified, setIdentityVerified] = useState(false);
  const [securityRemarks, setSecurityRemarks] = useState("");
  const [history, setHistory] = useState([]);

  const [verifying, setVerifying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const forceStopDomVideo = (el) => {
    if (!el) return;
    el.querySelectorAll("video").forEach((v) => {
      try {
        v.srcObject?.getTracks?.().forEach((t) => {
          t.enabled = false;
          t.stop();
        });
        v.pause();
        v.srcObject = null;
      } catch {
        // ignore
      }
    });
  };

  const cleanupCamera = useCallback(async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (inst) {
      try {
        await inst.stop();
      } catch {
        // ignore stop error
      }
      try {
        await inst.clear();
      } catch {
        // ignore clear error
      }
    }
    forceStopDomVideo(readerHostRef.current);
  }, []);

  const stopCamera = useCallback(async () => {
    startAttemptRef.current += 1;
    await cleanupCamera();
    if (mountedRef.current) {
      setCameraReady(false);
      setStartingCamera(false);
    }
  }, [cleanupCamera]);

  const fetchHistory = useCallback(async () => {
    const token = localStorage.getItem("securityToken");
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/api/security/hostel-checkout/history`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (res.status === 401) {
        localStorage.removeItem("securityToken");
        localStorage.removeItem("security");
        navigate("/security/login", { replace: true });
        return;
      }
      const data = await res.json();
      if (res.ok && data?.success) setHistory(data.records || []);
    } catch {
      // ignore transient network lag
    }
  }, [navigate]);

  useEffect(() => {
    mountedRef.current = true;
    const timer = setTimeout(() => {
      fetchHistory();
    }, 0);
    const onExit = () => stopCamera();
    window.addEventListener("pagehide", onExit);
    return () => {
      clearTimeout(timer);
      mountedRef.current = false;
      window.removeEventListener("pagehide", onExit);
      stopCamera();
    };
  }, [fetchHistory, stopCamera]);

  const verifyCheckoutToken = async (rawToken) => {
    const clean = String(rawToken || "").trim();
    if (!clean) {
      setError("Please scan or enter a valid Final Checkout QR token.");
      return;
    }
    const token = localStorage.getItem("securityToken");
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    try {
      setVerifying(true);
      setError("");
      setNotice("");
      setCheckoutDetail(null);
      setIdentityVerified(false);
      setSecurityRemarks("");

      const res = await fetch(`${API_URL}/api/security/hostel-checkout/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ qr_value: clean })
      });

      if (res.status === 401) {
        navigate("/security/login", { replace: true });
        return;
      }

      const data = await res.json().catch(() => ({}));
      if (data?.checkout) {
        setCheckoutDetail(data.checkout);
      }

      if (!res.ok || !data?.allowed) {
        throw new Error(data?.message || "Final Checkout QR pass is not valid.");
      }

      setVerifiedToken(data.checkout?.verified_token || clean);
      setNotice(data.message || "QR pass verified.");
    } catch (err) {
      setError(err.message || "Unable to verify checkout QR pass.");
    } finally {
      setVerifying(false);
    }
  };

  const startCamera = async () => {
    if (startingCamera || cameraReady) return;
    const attemptId = ++startAttemptRef.current;
    const isStale = () => !mountedRef.current || attemptId !== startAttemptRef.current;

    setError("");
    setNotice("");
    processingRef.current = false;

    try {
      setStartingCamera(true);
      if (typeof window !== "undefined" && window.isSecureContext === false) {
        throw Object.assign(new Error("HTTPS required"), { name: "SecurityError" });
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access not supported.");
      }

      const attemptStart = async (cameraArg, extra = {}) => {
        await cleanupCamera();
        if (isStale()) return false;
        const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, { verbose: false });
        scannerRef.current = scanner;
        await scanner.start(
          cameraArg,
          { fps: 10, qrbox: { width: 220, height: 220 }, ...extra },
          async (decoded) => {
            if (processingRef.current || isStale()) return;
            processingRef.current = true;
            await stopCamera();
            await verifyCheckoutToken(decoded);
            processingRef.current = false;
          },
          () => {}
        );
        if (isStale()) {
          await cleanupCamera();
          return false;
        }
        const vid = readerHostRef.current?.querySelector("video");
        if (vid) {
          vid.playsInline = true;
          vid.setAttribute("playsinline", "true");
          vid.setAttribute("webkit-playsinline", "true");
          vid.muted = true;
          vid.setAttribute("muted", "true");
          vid.autoplay = true;
          vid.setAttribute("autoplay", "true");
          vid.style.width = "100%";
          vid.style.height = "100%";
          vid.style.objectFit = "cover";
          vid.style.transform = "none";
          await vid.play().catch(() => {});

          const deadline = Date.now() + 3000;
          while (Date.now() < deadline && !isStale()) {
            const hasLive = Boolean(vid.srcObject?.getVideoTracks?.().some((t) => t.readyState === "live"));
            if (hasLive && !vid.paused && vid.readyState >= 2 && vid.videoWidth > 0) {
              break;
            }
            await new Promise((r) => setTimeout(r, 60));
          }
          if (!isStale() && (!vid.srcObject || vid.videoWidth <= 0)) {
            await cleanupCamera();
            throw new Error("Camera stream produced no active video frames.");
          }
        }
        return true;
      };

      let ok = false;
      try {
        ok = await attemptStart(
          { facingMode: "environment" },
          { videoConstraints: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } }
        );
      } catch (e1) {
        if (String(e1?.name || "").toLowerCase().includes("notallowed")) throw e1;
        const cams = await Html5Qrcode.getCameras();
        if (!cams?.length) throw Object.assign(new Error("No camera"), { name: "NotFoundError" });
        const rear = cams.find((c) => /back|rear|environment/i.test(c.label || ""));
        ok = await attemptStart((rear || cams[0]).id);
      }

      if (ok && !isStale()) {
        setCameraReady(true);
      }
    } catch (err) {
      await cleanupCamera();
      if (!isStale()) setError(mapCameraError(err));
    } finally {
      if (mountedRef.current) setStartingCamera(false);
    }
  };

  const handleConfirmCheckout = async () => {
    if (!verifiedToken || !identityVerified) {
      setError("Confirm student photo and identity before finalizing checkout.");
      return;
    }
    const token = localStorage.getItem("securityToken");
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    try {
      setConfirming(true);
      setError("");
      const res = await fetch(`${API_URL}/api/security/hostel-checkout/confirm`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({
          qr_value: verifiedToken,
          identity_verified: identityVerified,
          security_remarks: securityRemarks
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Checkout confirmation failed.");
      }

      setNotice(data.message || "Final hostel checkout confirmed.");
      setCheckoutDetail(null);
      setVerifiedToken("");
      setManualToken("");
      setIdentityVerified(false);
      await fetchHistory();
    } catch (err) {
      setError(err.message || "Unable to confirm final checkout.");
    } finally {
      setConfirming(false);
    }
  };

  const photoUrl = resolveStudentPhotoUrl(checkoutDetail?.student_photo);

  return (
    <SecurityVisitorShell>
      <header className="hc-topbar">
        <div>
          <span className="hc-eyebrow">FINAL EXIT VERIFICATION</span>
          <h1>Final Hostel Checkout</h1>
          <p>Scan approved Final Checkout QR passes, verify student identity, and confirm departure.</p>
        </div>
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

      <div className="scb-scanner-grid">
        <section className="hc-card">
          <div className="hc-card-header">
            <div>
              <h3>Scan Final Checkout QR</h3>
              <span>Prefer rear camera on mobile or verify pass token manually</span>
            </div>
            {cameraReady && <span className="hc-badge hc-badge-green">Camera Active</span>}
          </div>

          <div className={`scb-camera-stage${cameraReady ? " active" : ""}`}>
            <div id={SCANNER_ELEMENT_ID} ref={readerHostRef} />

            {cameraReady && (
              <div className="scb-qr-overlay" aria-hidden="true">
                <div className="scb-qr-frame">
                  <span className="scb-qr-corner tl" />
                  <span className="scb-qr-corner tr" />
                  <span className="scb-qr-corner bl" />
                  <span className="scb-qr-corner br" />
                  <span className="scb-qr-scanline" />
                </div>
                <p className="scb-qr-instruction">Position the QR code inside the frame.</p>
              </div>
            )}

            {!cameraReady && (
              <div className="scb-camera-placeholder">
                <strong>{startingCamera ? "Starting camera..." : "Camera Ready"}</strong>
                <p style={{ margin: 0, fontSize: 13 }}>
                  Click Start Camera or paste the checkout QR token below.
                </p>
              </div>
            )}
          </div>

          <div className="hc-otp-row" style={{ marginTop: 14 }}>
            {!cameraReady ? (
              <button
                type="button"
                className="hc-btn-primary"
                disabled={startingCamera || verifying}
                onClick={startCamera}
              >
                {startingCamera ? "Starting Camera..." : "Start Camera"}
              </button>
            ) : (
              <button type="button" className="hc-btn-secondary" onClick={stopCamera}>
                Stop Camera
              </button>
            )}
          </div>

          <form
            style={{ marginTop: 16, borderTop: "1px solid #e2e8f0", paddingTop: 14 }}
            onSubmit={(e) => {
              e.preventDefault();
              verifyCheckoutToken(manualToken);
            }}
          >
            <label htmlFor="sec-hc-manual" style={{ display: "block", fontSize: 12.5, fontWeight: 700, marginBottom: 8 }}>
              Manual Token Fallback
            </label>
            <div className="hc-otp-row">
              <input
                id="sec-hc-manual"
                type="text"
                className="hc-input"
                style={{ flex: 1 }}
                placeholder="Paste HC1... checkout QR token"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
              />
              <button type="submit" className="hc-btn-primary" disabled={verifying || !manualToken.trim()}>
                {verifying ? "Verifying..." : "Verify Token"}
              </button>
            </div>
          </form>
        </section>

        <section className="hc-card">
          <div className="hc-card-header">
            <div>
              <h3>Checkout Verification Preview</h3>
              <span>Verify student identity and all clearances before checkout</span>
            </div>
          </div>

          {!checkoutDetail ? (
            <p className="hc-help">Scan or verify a Final Checkout QR pass to view student clearance details.</p>
          ) : (
            <>
              <div className="hc-profile-strip">
                <div className="hc-avatar">
                  {photoUrl ? (
                    <img src={photoUrl} alt={checkoutDetail.student_name} />
                  ) : (
                    getStudentInitials(checkoutDetail.student_name)
                  )}
                </div>
                <div className="hc-profile-strip-info">
                  <h2>{checkoutDetail.student_name} ({checkoutDetail.student_identifier})</h2>
                  <p>
                    {checkoutDetail.cancellation_code} · Pass {checkoutDetail.pass_code}
                  </p>
                </div>
              </div>

              <div className="hc-kv-grid-2" style={{ marginBottom: 16 }}>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Mobile Number</span>
                  <strong>{checkoutDetail.student_mobile || "—"}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Hostel &amp; Room</span>
                  <strong>
                    {checkoutDetail.hostel_name}
                    {checkoutDetail.room_no ? ` · Room ${checkoutDetail.room_no}` : ""}
                    {checkoutDetail.bed_no ? ` (Bed ${checkoutDetail.bed_no})` : ""}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Expected Leaving Date</span>
                  <strong>{formatPortalDate(checkoutDetail.expected_leaving_date)}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Rector Approval</span>
                  <strong>{checkoutDetail.rector_approval_status}</strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Room Inspection &amp; Key</span>
                  <strong>
                    {checkoutDetail.room_inspection_status} · Key {checkoutDetail.key_submission_status}
                  </strong>
                </div>
                <div className="hc-kv-item">
                  <span className="hc-kv-label">Admin &amp; Financial Clearance</span>
                  <strong>
                    {checkoutDetail.admin_approval_status} · {checkoutDetail.financial_clearance_status}
                  </strong>
                </div>
              </div>

              {checkoutDetail.qr_status === "Active" && checkoutDetail.security_checkout_status !== "Completed" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <label className="hc-checkbox-label">
                    <input
                      type="checkbox"
                      checked={identityVerified}
                      onChange={(e) => setIdentityVerified(e.target.checked)}
                    />
                    <span>I have physically verified the student&apos;s photo &amp; identity at the hostel gate.</span>
                  </label>

                  <input
                    type="text"
                    className="hc-input"
                    placeholder="Optional security gate remarks"
                    value={securityRemarks}
                    onChange={(e) => setSecurityRemarks(e.target.value)}
                  />

                  <button
                    type="button"
                    className="hc-btn-primary"
                    disabled={confirming || !identityVerified}
                    onClick={handleConfirmCheckout}
                  >
                    {confirming ? "Confirming..." : "Confirm Final Checkout"}
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* FINAL CHECKOUT HISTORY */}
      <section className="hc-card">
        <div className="hc-card-header">
          <div>
            <h3>Final Hostel Checkout History</h3>
            <span>{history.length} authorized checkout passes</span>
          </div>
        </div>

        {history.length === 0 ? (
          <p className="hc-help">No final hostel checkout records found yet.</p>
        ) : (
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th>Pass Code</th>
                  <th>Cancellation ID</th>
                  <th>Student</th>
                  <th>Hostel &amp; Room</th>
                  <th>QR Status</th>
                  <th>Checkout Status</th>
                  <th>Actual Checkout</th>
                  <th>Verified By</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontFamily: "monospace" }}><strong>{item.pass_code}</strong></td>
                    <td>{item.cancellation_code}</td>
                    <td>{item.student_name} ({item.student_identifier})</td>
                    <td>
                      {item.hostel_name}
                      {item.room_no ? ` · Room ${item.room_no}` : ""}
                    </td>
                    <td>
                      <span className={`hc-badge ${item.qr_status === "Used" ? "hc-badge-green" : item.qr_status === "Revoked" ? "hc-badge-red" : "hc-badge-teal"}`}>
                        {item.qr_status}
                      </span>
                    </td>
                    <td>{item.security_checkout_status}</td>
                    <td>{item.actual_checkout_at ? formatPortalDateTime(item.actual_checkout_at) : "Pending"}</td>
                    <td>{item.verified_by_security_name || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </SecurityVisitorShell>
  );
}
