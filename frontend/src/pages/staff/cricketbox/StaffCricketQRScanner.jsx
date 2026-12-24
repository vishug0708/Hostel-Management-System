import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import {
    clearStaffSession,
    formatCurrencyINR,
    formatCricketDateIST,
    formatCricketDateTimeIST,
    formatCricketTime12h,
    getStaffToken
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = API_ORIGIN;
const SCANNER_ELEMENT_ID = "scb-qr-reader";

const getCameraErrorName = (err) => {
    if (!err) return "";
    if (typeof err === "object" && err.name) return String(err.name);
    const text = String(err?.message || err);
    const match = text.match(/\b(NotAllowedError|PermissionDeniedError|NotFoundError|DevicesNotFoundError|NotReadableError|TrackStartError|OverconstrainedError|AbortError|SecurityError)\b/i);
    return match ? match[1] : "";
};

const mapCameraError = (err) => {
    if (typeof window !== "undefined" && window.isSecureContext === false) {
        return "Camera access requires HTTPS. Please open the Cricket Box portal over a secure HTTPS connection.";
    }

    const name = getCameraErrorName(err).toLowerCase();
    const msg = String(err?.message || err || "").toLowerCase();

    if (
        name === "notallowederror" ||
        name === "permissiondeniederror" ||
        msg.includes("permission denied") ||
        msg.includes("permission dismissed") ||
        msg.includes("not allowed")
    ) {
        return "Camera permission denied. Please allow camera access in your browser settings and try again.";
    }

    if (
        name === "notfounderror" ||
        name === "devicesnotfounderror" ||
        msg.includes("no camera") ||
        msg.includes("requested device not found")
    ) {
        return "Camera not available. No working camera was detected on this device.";
    }

    if (
        name === "notreadableerror" ||
        name === "trackstarterror" ||
        msg.includes("in use") ||
        msg.includes("could not start video source") ||
        msg.includes("device in use")
    ) {
        return "Camera already in use by another app or tab. Close other camera apps and try again.";
    }

    if (name === "securityerror" || msg.includes("https") || msg.includes("secure context")) {
        return "Camera access requires HTTPS. Please open the Cricket Box portal over a secure HTTPS connection.";
    }

    if (msg.includes("not available in this browser") || msg.includes("mediadevices")) {
        return "Camera access is not available in this browser.";
    }

    return "Camera initialization failed. Please check camera permissions or use Manual QR Token Lookup below.";
};

const isRecoverableConstraintError = (err) => {
    const name = getCameraErrorName(err).toLowerCase();
    const msg = String(err?.message || err || "").toLowerCase();
    if (
        name === "notallowederror" ||
        name === "permissiondeniederror" ||
        name === "notreadableerror" ||
        name === "trackstarterror" ||
        name === "securityerror" ||
        msg.includes("permission") ||
        msg.includes("in use")
    ) {
        return false;
    }
    return true;
};

const forceStopVideoElementTracks = (containerEl) => {
    if (!containerEl) return;
    const videos = containerEl.querySelectorAll("video");
    videos.forEach((video) => {
        try {
            const stream = video.srcObject;
            if (stream && typeof stream.getTracks === "function") {
                stream.getTracks().forEach((track) => {
                    try {
                        track.enabled = false;
                        track.stop();
                    } catch {
                        // ignore individual track stop failure
                    }
                });
            }
            video.pause();
            video.srcObject = null;
        } catch {
            // ignore DOM cleanup failure
        }
    });
};

const configureScannerVideoElement = (containerEl) => {
    const video = containerEl?.querySelector("video") || null;
    if (!video) return null;

    video.playsInline = true;
    video.setAttribute("playsinline", "true");
    video.setAttribute("webkit-playsinline", "true");
    video.muted = true;
    video.setAttribute("muted", "true");
    video.autoplay = true;
    video.setAttribute("autoplay", "true");
    video.style.width = "100%";
    video.style.height = "100%";
    video.style.display = "block";
    video.style.objectFit = "cover";
    video.style.transform = "none";
    return video;
};

const waitForActiveVideoPlayback = async (video, shouldAbort) => {
    if (!video) return false;
    try {
        if (video.paused) {
            await video.play();
        }
    } catch {
        // Browsers may reject redundant play calls while already starting
    }

    const deadline = Date.now() + 3500;
    while (Date.now() < deadline) {
        if (shouldAbort()) return false;
        const hasLiveTrack = Boolean(
            video.srcObject &&
            typeof video.srcObject.getVideoTracks === "function" &&
            video.srcObject.getVideoTracks().some((t) => t.readyState === "live")
        );
        if (
            hasLiveTrack &&
            !video.paused &&
            video.readyState >= 2 &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
        ) {
            return true;
        }
        await new Promise((resolve) => setTimeout(resolve, 60));
    }

    return Boolean(
        video.srcObject &&
        video.videoWidth > 0 &&
        video.videoHeight > 0 &&
        !video.paused
    );
};

export default function StaffCricketQRScanner() {
    const navigate = useNavigate();
    const scannerRef = useRef(null);
    const readerHostRef = useRef(null);
    const isScanningRef = useRef(false);
    const processingRef = useRef(false);
    const mountedRef = useRef(true);
    const startAttemptRef = useRef(0);
    const lastSourceRef = useRef("manual");

    const [cameraReady, setCameraReady] = useState(false);
    const [startingCamera, setStartingCamera] = useState(false);
    const [manualToken, setManualToken] = useState("");
    const [scannedToken, setScannedToken] = useState("");
    const [checking, setChecking] = useState(false);
    const [verifying, setVerifying] = useState(false);

    const [previewData, setPreviewData] = useState(null);
    const [verifiedResult, setVerifiedResult] = useState(null);
    const [error, setError] = useState("");

    const cleanupScannerInstance = useCallback(async () => {
        const currentScanner = scannerRef.current;
        scannerRef.current = null;
        isScanningRef.current = false;

        if (currentScanner) {
            try {
                await currentScanner.stop();
            } catch {
                // ignore stop errors when already stopped
            }
            try {
                await currentScanner.clear();
            } catch {
                // ignore clear errors
            }
        }

        forceStopVideoElementTracks(readerHostRef.current);
    }, []);

    const stopScanner = useCallback(async () => {
        startAttemptRef.current += 1;
        await cleanupScannerInstance();
        if (mountedRef.current) {
            setCameraReady(false);
            setStartingCamera(false);
        }
    }, [cleanupScannerInstance]);

    useEffect(() => {
        mountedRef.current = true;
        const handleVisibilityOrExit = () => {
            if (document.visibilityState === "hidden") {
                stopScanner();
            }
        };
        const handlePageHide = () => {
            stopScanner();
        };

        document.addEventListener("visibilitychange", handleVisibilityOrExit);
        window.addEventListener("pagehide", handlePageHide);

        return () => {
            mountedRef.current = false;
            document.removeEventListener("visibilitychange", handleVisibilityOrExit);
            window.removeEventListener("pagehide", handlePageHide);
            stopScanner();
        };
    }, [stopScanner]);

    const previewToken = async (rawValue) => {
        const cleanToken = String(rawValue || "").trim();
        if (!cleanToken) {
            setError("Enter or scan a valid Cricket Box QR token.");
            return;
        }

        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        try {
            setChecking(true);
            setError("");
            setVerifiedResult(null);
            setPreviewData(null);
            setScannedToken(cleanToken);

            const res = await fetch(`${API_URL}/api/staff/cricket-box/qr/preview`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ qr_token: cleanToken })
            });

            if (res.status === 401) {
                clearStaffSession();
                navigate("/staff/login", { replace: true });
                return;
            }

            const data = await res.json();
            if (!res.ok || !data.success) {
                setPreviewData(data.booking ? data : null);
                setError(data.message || "Unable to validate QR code.");
                return;
            }

            setPreviewData(data);
        } catch (err) {
            setError(err.message || "Network error while checking QR code.");
        } finally {
            setChecking(false);
        }
    };

    const startScanner = async () => {
        if (startingCamera || cameraReady || isScanningRef.current) return;

        const attemptId = ++startAttemptRef.current;
        const isStaleAttempt = () =>
            !mountedRef.current || attemptId !== startAttemptRef.current;

        setError("");
        setPreviewData(null);
        setVerifiedResult(null);
        setScannedToken("");
        processingRef.current = false;

        try {
            setStartingCamera(true);

            if (typeof window !== "undefined" && window.isSecureContext === false) {
                throw Object.assign(new Error("HTTPS required"), { name: "SecurityError" });
            }

            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error("Camera access is not available in this browser.");
            }

            await cleanupScannerInstance();
            if (isStaleAttempt()) return;

            const baseScanConfig = {
                fps: 10,
                qrbox: (viewfinderWidth, viewfinderHeight) => {
                    const maxW = Math.max(120, Math.floor(viewfinderWidth || 300));
                    const maxH = Math.max(120, Math.floor(viewfinderHeight || 300));
                    const safeSide = Math.min(250, Math.floor(Math.min(maxW, maxH) * 0.72));
                    const clamped = Math.max(110, Math.min(safeSide, maxW - 16, maxH - 16));
                    return { width: clamped, height: clamped };
                }
            };

            const onDecodedSuccess = async (decodedText) => {
                if (processingRef.current || isStaleAttempt()) return;
                const value = String(decodedText || "").trim();
                if (!value) return;

                processingRef.current = true;
                lastSourceRef.current = "camera";
                await stopScanner();
                await previewToken(value);
                processingRef.current = false;
            };

            const runStartAttempt = async (cameraIdOrConfig, extraConfig = {}) => {
                await cleanupScannerInstance();
                if (isStaleAttempt()) return false;

                const scanner = new Html5Qrcode(SCANNER_ELEMENT_ID, { verbose: false });
                scannerRef.current = scanner;

                await scanner.start(
                    cameraIdOrConfig,
                    { ...baseScanConfig, ...extraConfig },
                    onDecodedSuccess,
                    () => {}
                );

                if (isStaleAttempt()) {
                    await cleanupScannerInstance();
                    return false;
                }

                const videoEl = configureScannerVideoElement(readerHostRef.current);
                const videoPlaying = await waitForActiveVideoPlayback(videoEl, isStaleAttempt);
                if (!videoPlaying || isStaleAttempt()) {
                    await cleanupScannerInstance();
                    if (!isStaleAttempt()) {
                        throw new Error("Camera video stream did not produce live frames.");
                    }
                    return false;
                }

                return true;
            };

            let started = false;
            let lastErr = null;

            // Attempt 1: Prefer environment/rear camera via MediaTrackConstraints while allowing browser fallback to available webcam on desktops
            try {
                started = await runStartAttempt(
                    { facingMode: "environment" },
                    {
                        videoConstraints: {
                            facingMode: { ideal: "environment" },
                            width: { ideal: 1280 },
                            height: { ideal: 720 }
                        }
                    }
                );
            } catch (firstErr) {
                lastErr = firstErr;
                if (!isRecoverableConstraintError(firstErr) || isStaleAttempt()) {
                    throw firstErr;
                }
            }

            // Attempt 2: Retry without resolution/facingMode constraints for restrictive laptop drivers
            if (!started && !isStaleAttempt()) {
                try {
                    started = await runStartAttempt(
                        { facingMode: "environment" },
                        {
                            videoConstraints: {
                                facingMode: { ideal: "environment" }
                            }
                        }
                    );
                } catch (secondErr) {
                    lastErr = secondErr;
                    if (!isRecoverableConstraintError(secondErr) || isStaleAttempt()) {
                        throw secondErr;
                    }
                }
            }

            // Attempt 3: Explicit camera enumeration fallback picking rear label first, otherwise default available camera
            if (!started && !isStaleAttempt()) {
                const cameras = await Html5Qrcode.getCameras();
                if (!cameras || cameras.length === 0) {
                    throw Object.assign(new Error("No camera device was detected."), {
                        name: "NotFoundError"
                    });
                }
                const rearCam = cameras.find((cam) => {
                    const label = String(cam.label || "").toLowerCase();
                    return (
                        label.includes("back") ||
                        label.includes("rear") ||
                        label.includes("environment")
                    );
                });
                const chosenCam = rearCam || cameras[0];
                started = await runStartAttempt(chosenCam.id);
            }

            if (!started) {
                if (!isStaleAttempt()) {
                    throw lastErr || new Error("Unable to start camera preview.");
                }
                return;
            }

            if (!isStaleAttempt()) {
                isScanningRef.current = true;
                setCameraReady(true);
            }
        } catch (err) {
            await cleanupScannerInstance();
            if (!isStaleAttempt()) {
                setCameraReady(false);
                setError(mapCameraError(err));
            }
        } finally {
            if (mountedRef.current && attemptId === startAttemptRef.current) {
                setStartingCamera(false);
            } else if (mountedRef.current && !isScanningRef.current) {
                setStartingCamera(false);
            }
        }
    };

    const confirmVerification = async () => {
        if (!scannedToken || verifying) return;
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        try {
            setVerifying(true);
            setError("");

            const res = await fetch(`${API_URL}/api/staff/cricket-box/qr/verify`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({ qr_token: scannedToken })
            });

            if (res.status === 401) {
                clearStaffSession();
                navigate("/staff/login", { replace: true });
                return;
            }

            const data = await res.json();
            if (!res.ok || !data.success) {
                setError(data.message || "Booking verification failed.");
                if (data.booking) {
                    setPreviewData({ ...data, can_verify: false });
                }
                return;
            }

            setVerifiedResult(data);
            setPreviewData(null);
            setManualToken("");
            setScannedToken("");
        } catch (err) {
            setError(err.message || "Verification request failed.");
        } finally {
            setVerifying(false);
        }
    };

    const resetScannerState = () => {
        setError("");
        setPreviewData(null);
        setVerifiedResult(null);
        setScannedToken("");
        setManualToken("");
        processingRef.current = false;
    };

    const handleScanNextQr = async () => {
        const shouldAutoRestart = lastSourceRef.current === "camera";
        resetScannerState();
        if (shouldAutoRestart) {
            await startScanner();
        }
    };

    const activeBooking = verifiedResult?.booking || previewData?.booking || null;

    return (
        <CricketStaffLayout
            eyebrow="STAFF SERVICES"
            title="Scan Booking QR"
            subtitle="Scan a student's cricket box booking QR or enter the token manually to verify ground entry."
        >
            {error && (
                <div className="scb-alert scb-alert-error" role="alert">
                    <CricketStaffIcon name="alert" />
                    <span>{error}</span>
                </div>
            )}

            {verifiedResult && (
                <div className="scb-alert scb-alert-success" role="status">
                    <CricketStaffIcon name="check-circle" />
                    <span>
                        {verifiedResult.message} Verified at{" "}
                        {formatCricketDateTimeIST(verifiedResult.verified_at)}.
                    </span>
                </div>
            )}

            <div className="scb-scanner-grid">
                <section className="scb-card">
                    <div className="scb-card-header">
                        <div className="scb-card-header-left">
                            <h3>Camera & Token Input</h3>
                            <span>Point rear camera at booking QR or enter token manually</span>
                        </div>
                        {cameraReady && (
                            <span className="scb-badge scb-badge-green">Camera Active</span>
                        )}
                    </div>
                    <div className="scb-card-body">
                        <div className={`scb-camera-stage${cameraReady ? " active" : ""}`}>
                            <div
                                id={SCANNER_ELEMENT_ID}
                                ref={readerHostRef}
                            />

                            {cameraReady && (
                                <div className="scb-qr-overlay" aria-hidden="true">
                                    <div className="scb-qr-frame">
                                        <span className="scb-qr-corner tl" />
                                        <span className="scb-qr-corner tr" />
                                        <span className="scb-qr-corner bl" />
                                        <span className="scb-qr-corner br" />
                                        <span className="scb-qr-scanline" />
                                    </div>
                                    <p className="scb-qr-instruction">
                                        Position the QR code inside the frame.
                                    </p>
                                </div>
                            )}

                            {!cameraReady && (
                                <div className="scb-camera-placeholder">
                                    <CricketStaffIcon name="camera" />
                                    <strong>
                                        {startingCamera
                                            ? "Starting camera..."
                                            : "Camera Scanner Ready"}
                                    </strong>
                                    <p style={{ margin: 0, fontSize: "13px" }}>
                                        {startingCamera
                                            ? "Requesting rear camera stream and waiting for live video."
                                            : "Click Start Camera to scan or enter a booking QR token below."}
                                    </p>
                                </div>
                            )}
                        </div>

                        <div className="scb-scanner-controls">
                            {!cameraReady ? (
                                <button
                                    type="button"
                                    className="scb-btn-primary"
                                    disabled={startingCamera || checking}
                                    onClick={startScanner}
                                >
                                    <CricketStaffIcon name="camera" />
                                    <span>{startingCamera ? "Starting Camera..." : "Start Camera"}</span>
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    className="scb-btn-outline"
                                    onClick={stopScanner}
                                >
                                    <CricketStaffIcon name="close" />
                                    <span>Stop Camera</span>
                                </button>
                            )}

                            {(previewData || verifiedResult || error) && (
                                <button
                                    type="button"
                                    className="scb-btn-outline"
                                    onClick={resetScannerState}
                                >
                                    Reset
                                </button>
                            )}
                        </div>

                        <form
                            className="scb-manual-form"
                            onSubmit={(e) => {
                                e.preventDefault();
                                lastSourceRef.current = "manual";
                                previewToken(manualToken);
                            }}
                        >
                            <label
                                htmlFor="scb-manual-token"
                                style={{ fontSize: "12.5px", fontWeight: 700, color: "#334155" }}
                            >
                                Manual QR Token Lookup
                            </label>
                            <div className="scb-manual-row">
                                <input
                                    id="scb-manual-token"
                                    className="scb-input"
                                    type="text"
                                    placeholder="Paste CB1... or booking QR token"
                                    value={manualToken}
                                    onChange={(e) => setManualToken(e.target.value)}
                                />
                                <button
                                    type="submit"
                                    className="scb-btn-primary"
                                    disabled={checking || !manualToken.trim()}
                                >
                                    {checking ? "Checking..." : "Check QR"}
                                </button>
                            </div>
                        </form>
                    </div>
                </section>

                <section className="scb-card">
                    <div className="scb-card-header">
                        <div className="scb-card-header-left">
                            <h3>Booking Verification Preview</h3>
                            <span>Inspect booking & players before confirming entry</span>
                        </div>
                        {activeBooking && (
                            <span
                                className={`scb-badge ${
                                    verifiedResult
                                        ? "scb-badge-teal"
                                        : previewData?.can_verify
                                        ? "scb-badge-green"
                                        : "scb-badge-red"
                                }`}
                            >
                                {verifiedResult
                                    ? "Verified"
                                    : activeBooking.qr_status || previewData?.scan_status || "Checked"}
                            </span>
                        )}
                    </div>

                    <div className="scb-card-body">
                        {!activeBooking ? (
                            <div className="scb-empty">
                                <CricketStaffIcon name="scan" />
                                <h4>Awaiting QR Scan</h4>
                                <p>
                                    Scan or submit a booking QR code to verify assigned ground authorization and slot timing.
                                </p>
                            </div>
                        ) : (
                            <>
                                <div className="scb-preview-kv">
                                    <div>
                                        <span>Booking ID</span>
                                        <strong>#{activeBooking.booking_id}</strong>
                                    </div>
                                    <div>
                                        <span>Booking Owner Name</span>
                                        <strong>
                                            {activeBooking.student_name}
                                            {activeBooking.student_identifier
                                                ? ` (${activeBooking.student_identifier})`
                                                : ""}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Ground Name</span>
                                        <strong>{activeBooking.ground_name || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Ground Location</span>
                                        <strong>{activeBooking.ground_location || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Booking Date</span>
                                        <strong>{formatCricketDateIST(activeBooking.booking_date)}</strong>
                                    </div>
                                    <div>
                                        <span>Total Members</span>
                                        <strong>{activeBooking.player_count || 0} members</strong>
                                    </div>
                                    <div>
                                        <span>Start Time</span>
                                        <strong>{formatCricketTime12h(activeBooking.start_time)}</strong>
                                    </div>
                                    <div>
                                        <span>End Time</span>
                                        <strong>{formatCricketTime12h(activeBooking.end_time)}</strong>
                                    </div>
                                    <div>
                                        <span>Payment Status</span>
                                        <strong>
                                            {activeBooking.payment_status} ({formatCurrencyINR(activeBooking.total_amount)})
                                        </strong>
                                    </div>
                                    <div>
                                        <span>QR Status</span>
                                        <strong>
                                            {verifiedResult
                                                ? "Verified"
                                                : activeBooking.qr_status || previewData?.scan_status || "—"}
                                        </strong>
                                    </div>
                                </div>

                                {Array.isArray(activeBooking.players) &&
                                    activeBooking.players.length > 0 && (
                                        <div className="scb-player-mini-list">
                                            <strong style={{ fontSize: "12.5px", color: "#475569" }}>
                                                Player Names ({activeBooking.players.length})
                                            </strong>
                                            {activeBooking.players.map((pl, idx) => (
                                                <div className="scb-player-mini-row" key={pl.id || idx}>
                                                    <span>
                                                        <strong>{pl.student_name}</strong>
                                                        {pl.student_id ? ` • ${pl.student_id}` : ""}
                                                    </span>
                                                    <span style={{ color: "#64748b" }}>
                                                        {pl.mobile || "—"}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                {previewData?.can_verify && !verifiedResult && (
                                    <div className="scb-verify-actions">
                                        <button
                                            type="button"
                                            className="scb-btn-primary"
                                            disabled={verifying}
                                            onClick={confirmVerification}
                                        >
                                            <CricketStaffIcon name="check-circle" />
                                            <span>
                                                {verifying
                                                    ? "Verifying..."
                                                    : "Confirm Verification"}
                                            </span>
                                        </button>
                                        <button
                                            type="button"
                                            className="scb-btn-outline"
                                            disabled={verifying}
                                            onClick={resetScannerState}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                )}

                                {verifiedResult && (
                                    <div className="scb-verify-actions">
                                        <button
                                            type="button"
                                            className="scb-btn-primary"
                                            onClick={handleScanNextQr}
                                        >
                                            <CricketStaffIcon name="scan" />
                                            <span>Scan Next QR</span>
                                        </button>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </section>
            </div>
        </CricketStaffLayout>
    );
}
