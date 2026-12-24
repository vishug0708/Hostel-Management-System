import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import SecurityVisitorShell from "./SecurityVisitorShell";
import VisitorAvatar from "../../components/VisitorAvatar";
import { getVisitorBadgeClass } from "../../components/visitorPortalUtils";

const API_URL = API_ORIGIN;

const VisitorScanner = () => {
  const navigate = useNavigate();
  const scannerRef = useRef(null);
  const lockRef = useRef(false);
  const fileInputRef = useRef(null);

  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [acting, setActing] = useState(false);

  const [manualToken, setManualToken] = useState("");
  const [lastScannedToken, setLastScannedToken] = useState("");
  const [scanResult, setScanResult] = useState(null);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const getSecurityToken = () => localStorage.getItem("securityToken");

  const playTone = async (ok = true) => {
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      if (ctx.state === "suspended") await ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(ok ? 960 : 320, ctx.currentTime);
      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
      window.setTimeout(() => ctx.close().catch(() => {}), 300);
    } catch {
      // Audio playback is optional
    }
  };

  const stopCamera = async () => {
    const inst = scannerRef.current;
    try {
      if (inst?.isScanning) {
        await inst.stop();
      }
      if (inst) {
        await inst.clear();
      }
    } catch {
      // Ignore camera cleanup warnings
    } finally {
      scannerRef.current = null;
      setScanning(false);
    }
  };

  useEffect(() => {
    return () => {
      const inst = scannerRef.current;
      if (inst?.isScanning) {
        inst.stop().catch(() => {});
      }
    };
  }, []);

  const verifyQrValue = async (rawValue) => {
    const clean = String(rawValue || "").trim();
    if (!clean) {
      setBanner({ type: "err", text: "No QR pass token provided." });
      return;
    }

    const token = getSecurityToken();
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    try {
      setVerifying(true);
      setBanner({ type: "", text: "" });
      setLastScannedToken(clean);

      const res = await fetch(`${API_URL}/api/security/visitors/verify`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ qr_value: clean })
      });

      if (res.status === 401) {
        localStorage.removeItem("securityToken");
        localStorage.removeItem("security");
        navigate("/security/login", { replace: true });
        return;
      }

      const data = await res.json();
      setScanResult(data);

      if (res.ok && data.allowed) {
        await playTone(true);
        setBanner({
          type: data.isLateExit ? "warn" : "ok",
          text: data.message || "Visitor QR pass verified."
        });
      } else {
        await playTone(false);
        setBanner({
          type: "err",
          text: data.message || "Visitor QR verification denied."
        });
      }
    } catch (err) {
      await playTone(false);
      setBanner({
        type: "err",
        text: err.message || "Unable to verify visitor QR pass."
      });
    } finally {
      setVerifying(false);
      lockRef.current = false;
    }
  };

  const startCamera = async () => {
    if (starting || scannerRef.current) return;
    try {
      setStarting(true);
      setBanner({ type: "", text: "" });
      lockRef.current = false;

      if (!window.isSecureContext) {
        throw new Error("Camera access requires HTTPS or localhost.");
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Browser does not support live camera access.");
      }

      const container = document.getElementById("visitor-qr-reader");
      if (!container) {
        throw new Error("Scanner element not found.");
      }
      container.innerHTML = "";

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      stream.getTracks().forEach((t) => t.stop());

      const cameras = await Html5Qrcode.getCameras();
      if (!cameras?.length) {
        throw new Error("No camera device detected. Use QR image upload or token paste below.");
      }

      const rear = cameras.find((c) => /back|rear|environment/i.test(c.label || ""));
      const picked = rear || cameras[0];

      const scanner = new Html5Qrcode("visitor-qr-reader");
      scannerRef.current = scanner;

      await scanner.start(
        { deviceId: { exact: picked.id } },
        { fps: 15, qrbox: { width: 260, height: 260 }, aspectRatio: 1 },
        async (decoded) => {
          if (lockRef.current || !decoded) return;
          lockRef.current = true;
          await stopCamera();
          await verifyQrValue(decoded);
        },
        () => {}
      );

      setScanning(true);
    } catch (err) {
      await stopCamera();
      setBanner({
        type: "err",
        text: err.message || "Could not start camera scanner."
      });
    } finally {
      setStarting(false);
    }
  };

  const handleQrImageFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const tempId = "visitor-qr-file-decoder";
    const fileScanner = new Html5Qrcode(tempId);
    try {
      setVerifying(true);
      const decoded = await fileScanner.scanFile(file, false);
      await verifyQrValue(decoded);
    } catch {
      setBanner({
        type: "err",
        text: "Could not read a valid QR code from that image file."
      });
    } finally {
      setVerifying(false);
      try {
        fileScanner.clear();
      } catch {
        // Ignore clear warnings
      }
    }
  };

  const handleConfirmGateAction = async (action) => {
    if (acting || !lastScannedToken) return;
    const token = getSecurityToken();
    if (!token) {
      navigate("/security/login", { replace: true });
      return;
    }

    const endpoint =
      action === "ENTRY"
        ? "/api/security/visitors/entry"
        : "/api/security/visitors/exit";

    try {
      setActing(true);
      setBanner({ type: "", text: "" });

      const res = await fetch(`${API_URL}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`
        },
        body: JSON.stringify({ qr_value: lastScannedToken })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.message || `Failed to confirm ${action.toLowerCase()}.`);
      }

      await playTone(true);
      setScanResult({
        success: true,
        allowed: false,
        eligibleAction: null,
        scanState: action === "ENTRY" ? "ENTRY_RECORDED" : "EXIT_RECORDED",
        visitor: data.visitor,
        message: data.message
      });
      setBanner({ type: "ok", text: data.message });
    } catch (err) {
      await playTone(false);
      setBanner({ type: "err", text: err.message || "Gate action failed." });
    } finally {
      setActing(false);
    }
  };

  const visitor = scanResult?.visitor || null;

  return (
    <SecurityVisitorShell>
      <header className="sv-header">
        <div>
          <span className="sv-eyebrow">VISITOR GATE SECURITY</span>
          <h1>Visitor QR Scanner</h1>
          <p>Scan approved visitor passes at the hostel gate to record entry and exit.</p>
        </div>
        <div className="sv-online-pill">
          <span className="sv-online-dot" />
          Gate Scanner Ready
        </div>
      </header>

      {banner.text && (
        <div className={`sv-state-banner ${banner.type || "ok"}`} role="status">
          {banner.text}
        </div>
      )}

      <div id="visitor-qr-file-decoder" style={{ display: "none" }} />

      <section className="sv-scanner-grid">
        {/* LEFT: SCANNER & FALLBACK */}
        <div className="sv-card">
          <div className="sv-card-title">
            <div>
              <span className="sv-eyebrow">STEP 1 · SCAN QR PASS</span>
              <h2>Camera or Pass File</h2>
            </div>
            {scanning && (
              <button type="button" className="sv-btn-secondary" onClick={stopCamera}>
                Stop Camera
              </button>
            )}
          </div>

          <div id="visitor-qr-reader" className="sv-qr-reader" />

          {!scanning && (
            <div className="sv-scanner-placeholder">
              <div style={{ fontSize: "28px" }}>🪪</div>
              <h3>Ready to Scan Visitor Pass</h3>
              <p>Point your camera at the visitor's individual QR code or choose a fallback method below.</p>
              <button
                type="button"
                className="sv-btn-primary"
                disabled={starting || verifying}
                onClick={startCamera}
              >
                {starting ? "Starting Camera..." : "📷 Start Camera Scanner"}
              </button>
            </div>
          )}

          <div className="sv-fallback-box">
            <div>
              <span className="sv-eyebrow">FALLBACK VERIFICATION</span>
              <div style={{ display: "flex", gap: "8px", marginTop: "8px", flexWrap: "wrap" }}>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={handleQrImageFile}
                />
                <button
                  type="button"
                  className="sv-btn-secondary"
                  disabled={verifying}
                  onClick={() => fileInputRef.current?.click()}
                >
                  📁 Scan QR Image File
                </button>
              </div>
            </div>

            <form
              className="sv-fallback-form"
              onSubmit={(e) => {
                e.preventDefault();
                verifyQrValue(manualToken);
              }}
            >
              <input
                type="text"
                value={manualToken}
                onChange={(e) => setManualToken(e.target.value)}
                placeholder="Paste full QR token string (VP1.VP-...)"
                aria-label="Full Visitor QR token"
              />
              <button type="submit" className="sv-btn-primary" disabled={verifying}>
                {verifying ? "Checking..." : "Verify"}
              </button>
            </form>
          </div>
        </div>

        {/* RIGHT: CLEAR VISITOR DETAILS & ACTION */}
        <div className="sv-card">
          <div className="sv-card-title">
            <div>
              <span className="sv-eyebrow">STEP 2 · VERIFICATION DETAILS</span>
              <h2>Visitor &amp; Gate Decision</h2>
            </div>
            {visitor && (
              <span className={getVisitorBadgeClass(visitor.visit_status)}>
                {visitor.visit_status}
              </span>
            )}
          </div>

          {!visitor ? (
            <div className="vp-empty" style={{ padding: "32px 12px" }}>
              <h3>No Visitor Pass Scanned Yet</h3>
              <p>Scan an approved visitor's QR pass to inspect identity, photo, and record entry or exit.</p>
            </div>
          ) : (
            <>
              <div className="sv-visitor-spotlight">
                <VisitorAvatar
                  src={visitor.photo_url}
                  name={visitor.full_name}
                  className="sv-visitor-photo-lg"
                />
                <div style={{ minWidth: 0 }}>
                  <h3 style={{ margin: "0 0 3px", fontSize: "19px" }}>{visitor.full_name}</h3>
                  <div style={{ fontSize: "13px", color: "#475569" }}>
                    Visitor {visitor.visitor_number} of {visitor.total_visitors} ·{" "}
                    {visitor.relationship}
                  </div>
                  <div style={{ marginTop: "4px", fontSize: "13px", fontWeight: 700, color: "#0f766e" }}>
                    {visitor.pass_code} · {visitor.phone}
                  </div>
                </div>
              </div>

              <div className="vp-kv-list" style={{ marginBottom: "16px" }}>
                <div className="vp-kv">
                  <span>Visiting Student</span>
                  <strong>{visitor.student_name}</strong>
                </div>
                <div className="vp-kv">
                  <span>Hostel &amp; Room</span>
                  <strong>
                    {visitor.hostel_name} · Room {visitor.room_no || "N/A"}
                    {visitor.block ? ` (${visitor.block})` : ""}
                  </strong>
                </div>
                <div className="vp-kv">
                  <span>Scheduled Entry (IST)</span>
                  <strong>
                    {visitor.visit_date_display}, {visitor.scheduled_entry_display}
                  </strong>
                </div>
                <div className="vp-kv">
                  <span>Scheduled Exit (IST)</span>
                  <strong>
                    {visitor.visit_date_display}, {visitor.scheduled_exit_display}
                  </strong>
                </div>
                <div className="vp-kv">
                  <span>Actual Entry (IST)</span>
                  <strong>{visitor.actual_entry_time_ist || "Not Entered"}</strong>
                </div>
                <div className="vp-kv">
                  <span>Actual Exit (IST)</span>
                  <strong>
                    {visitor.actual_exit_time_ist || "Not Exited"}
                    {visitor.late_exit_text ? ` (Late ${visitor.late_exit_text})` : ""}
                  </strong>
                </div>
              </div>

              {scanResult?.allowed && scanResult.eligibleAction === "ENTRY" && (
                <button
                  type="button"
                  className="sv-btn-primary"
                  style={{ width: "100%", padding: "13px 18px", fontSize: "15px" }}
                  disabled={acting}
                  onClick={() => handleConfirmGateAction("ENTRY")}
                >
                  {acting ? "Recording Entry..." : "✓ Confirm Visitor Entry"}
                </button>
              )}

              {scanResult?.allowed && scanResult.eligibleAction === "EXIT" && (
                <button
                  type="button"
                  className={scanResult.isLateExit ? "sv-btn-danger" : "sv-btn-primary"}
                  style={{ width: "100%", padding: "13px 18px", fontSize: "15px" }}
                  disabled={acting}
                  onClick={() => handleConfirmGateAction("EXIT")}
                >
                  {acting
                    ? "Recording Exit..."
                    : scanResult.isLateExit
                      ? `⚠ Confirm Late Exit (${scanResult.lateExitText} overdue)`
                      : "↩ Confirm Visitor Exit"}
                </button>
              )}
            </>
          )}
        </div>
      </section>
    </SecurityVisitorShell>
  );
};

export default VisitorScanner;
