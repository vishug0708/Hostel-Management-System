import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Html5Qrcode } from "html5-qrcode";
import {
    clearStaffSession,
    formatCurrencyINR,
    formatCricketDateIST,
    formatCricketDateTimeIST,
    formatCricketSlotRange,
    getStaffToken
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export default function StaffCricketQRScanner() {
    const navigate = useNavigate();
    const scannerRef = useRef(null);
    const isScanningRef = useRef(false);
    const processingRef = useRef(false);

    const [cameraReady, setCameraReady] = useState(false);
    const [startingCamera, setStartingCamera] = useState(false);
    const [manualToken, setManualToken] = useState("");
    const [scannedToken, setScannedToken] = useState("");
    const [checking, setChecking] = useState(false);
    const [verifying, setVerifying] = useState(false);

    const [previewData, setPreviewData] = useState(null);
    const [verifiedResult, setVerifiedResult] = useState(null);
    const [error, setError] = useState("");

    const stopScanner = async () => {
        try {
            if (scannerRef.current && isScanningRef.current) {
                await scannerRef.current.stop();
            }
        } catch {
            // ignore stop errors
        }
        try {
            if (scannerRef.current) {
                await scannerRef.current.clear();
            }
        } catch {
            // ignore clear errors
        }
        scannerRef.current = null;
        isScanningRef.current = false;
        setCameraReady(false);
    };

    useEffect(() => {
        return () => {
            stopScanner();
        };
    }, []);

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
        if (startingCamera || cameraReady) return;
        setError("");
        setVerifiedResult(null);

        try {
            setStartingCamera(true);
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error("Camera access is not available in this browser.");
            }

            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: "environment" }
            });
            stream.getTracks().forEach((track) => track.stop());

            const cameras = await Html5Qrcode.getCameras();
            if (!cameras || cameras.length === 0) {
                throw new Error("No camera device was detected.");
            }

            const rear = cameras.find((cam) => {
                const lbl = String(cam.label || "").toLowerCase();
                return lbl.includes("back") || lbl.includes("rear") || lbl.includes("environment");
            });
            const selectedCamera = rear || cameras[0];

            const scanner = new Html5Qrcode("scb-qr-reader");
            scannerRef.current = scanner;

            await scanner.start(
                selectedCamera.id,
                { fps: 10, qrbox: { width: 250, height: 250 }, aspectRatio: 1 },
                async (decodedText) => {
                    if (processingRef.current) return;
                    const value = String(decodedText || "").trim();
                    if (!value) return;

                    processingRef.current = true;
                    await stopScanner();
                    await previewToken(value);
                    processingRef.current = false;
                },
                () => {}
            );

            isScanningRef.current = true;
            setCameraReady(true);
        } catch (err) {
            await stopScanner();
            setError(err.message || "Unable to access camera.");
        } finally {
            setStartingCamera(false);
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
                            <span>Use device camera or paste the QR token string</span>
                        </div>
                    </div>
                    <div className="scb-card-body">
                        <div className={`scb-camera-stage${cameraReady ? " active" : ""}`}>
                            <div
                                id="scb-qr-reader"
                                style={{ display: cameraReady ? "block" : "none" }}
                            />
                            {!cameraReady && (
                                <div className="scb-camera-placeholder">
                                    <CricketStaffIcon name="camera" />
                                    <strong>
                                        {startingCamera
                                            ? "Starting camera..."
                                            : "Camera Scanner Ready"}
                                    </strong>
                                    <p style={{ margin: 0, fontSize: "13px" }}>
                                        Start camera scanning or validate a booking QR token below.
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
                                    <span>{startingCamera ? "Opening Camera..." : "Start Camera Scan"}</span>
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
                                    : previewData?.scan_status || "Checked"}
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
                                        <span>Booking Reference</span>
                                        <strong>#{activeBooking.booking_id}</strong>
                                    </div>
                                    <div>
                                        <span>Ground</span>
                                        <strong>
                                            {activeBooking.ground_name}
                                            {activeBooking.ground_location
                                                ? ` (${activeBooking.ground_location})`
                                                : ""}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Student Owner</span>
                                        <strong>
                                            {activeBooking.student_name}
                                            {activeBooking.student_identifier
                                                ? ` (${activeBooking.student_identifier})`
                                                : ""}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Student Mobile</span>
                                        <strong>{activeBooking.student_mobile || "—"}</strong>
                                    </div>
                                    <div>
                                        <span>Booking Date</span>
                                        <strong>{formatCricketDateIST(activeBooking.booking_date)}</strong>
                                    </div>
                                    <div>
                                        <span>Time Slot</span>
                                        <strong>
                                            {activeBooking.time_slot_label ||
                                                formatCricketSlotRange(
                                                    activeBooking.start_time,
                                                    activeBooking.end_time
                                                )}
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Payment Status</span>
                                        <strong>
                                            {activeBooking.payment_status} ({formatCurrencyINR(activeBooking.total_amount)})
                                        </strong>
                                    </div>
                                    <div>
                                        <span>Player Count</span>
                                        <strong>{activeBooking.player_count || 0} players</strong>
                                    </div>
                                </div>

                                {Array.isArray(activeBooking.players) &&
                                    activeBooking.players.length > 0 && (
                                        <div className="scb-player-mini-list">
                                            <strong style={{ fontSize: "12.5px", color: "#475569" }}>
                                                Registered Players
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
                                                    ? "Verifying & Locking QR..."
                                                    : "Confirm & Verify Booking"}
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
                                            onClick={resetScannerState}
                                        >
                                            <CricketStaffIcon name="scan" />
                                            <span>Scan Next Booking QR</span>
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
