import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    clearStaffSession,
    formatCurrencyINR,
    formatStaffRoleDisplay,
    getStaffToken,
    resolveStaffPhotoUrl,
    saveStoredStaff
} from "../../components/cricketPortalUtils";
import { CricketStaffIcon } from "./CricketStaffIcons";
import CricketStaffLayout from "./CricketStaffLayout";
import "./StaffCricketPortal.css";

const API_URL = API_ORIGIN;

export default function StaffCricketProfile() {
    const navigate = useNavigate();
    const photoInputRef = useRef(null);

    const [loading, setLoading] = useState(true);
    const [savingProfile, setSavingProfile] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);

    const [profile, setProfile] = useState({
        name: "",
        email: "",
        mobile: "",
        staff_id: "",
        role: "",
        role_label: "Cricket Box Staff",
        status: "active",
        salary: 0,
        photo: "",
        assigned_grounds: []
    });

    const [photoFile, setPhotoFile] = useState(null);
    const [photoPreview, setPhotoPreview] = useState("");
    const [photoError, setPhotoError] = useState(false);
    const [profileSuccess, setProfileSuccess] = useState("");
    const [profileError, setProfileError] = useState("");

    const [pwForm, setPwForm] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });
    const [showPw, setShowPw] = useState({
        current: false,
        next: false,
        confirm: false
    });
    const [pwSuccess, setPwSuccess] = useState("");
    const [pwError, setPwError] = useState("");

    const loadProfile = useCallback(async () => {
        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }
        try {
            setLoading(true);
            const res = await fetch(`${API_URL}/api/staff/profile`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearStaffSession();
                navigate("/staff/login", { replace: true });
                return;
            }
            const data = await res.json();
            if (!res.ok || !data.success || !data.staff) {
                throw new Error(data.message || "Failed to load profile.");
            }
            const s = data.staff;
            setProfile({
                id: s.id,
                staff_id: s.staff_id || "",
                name: s.name || "",
                email: s.email || "",
                mobile: s.mobile || "",
                role: s.role || "",
                role_label: s.role_label || formatStaffRoleDisplay(s.role),
                status: s.status || "active",
                salary: s.salary || 0,
                photo: s.photo || "",
                assigned_grounds: Array.isArray(s.assigned_grounds) ? s.assigned_grounds : []
            });
            setPhotoPreview(resolveStaffPhotoUrl(s.photo));
            setPhotoError(false);
            saveStoredStaff(s);
        } catch (err) {
            setProfileError(err.message || "Unable to fetch profile.");
        } finally {
            setLoading(false);
        }
    }, [navigate]);

    useEffect(() => {
        const timer = setTimeout(() => loadProfile(), 0);
        return () => clearTimeout(timer);
    }, [loadProfile]);

    const handlePhotoSelect = (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setProfileSuccess("");
        setProfileError("");
        if (!file.type.startsWith("image/")) {
            setProfileError("Please choose a valid image file (JPG, PNG, WEBP).");
            return;
        }
        if (file.size > 5 * 1024 * 1024) {
            setProfileError("Photo size must be 5 MB or less.");
            return;
        }
        setPhotoFile(file);
        setPhotoPreview(URL.createObjectURL(file));
        setPhotoError(false);
    };

    const handleSaveProfile = async (e) => {
        e.preventDefault();
        setProfileSuccess("");
        setProfileError("");

        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        if (!profile.name.trim() || !profile.email.trim()) {
            setProfileError("Name and email address are required.");
            return;
        }

        try {
            setSavingProfile(true);
            const body = new FormData();
            body.append("name", profile.name.trim());
            body.append("email", profile.email.trim());
            body.append("mobile", profile.mobile.trim());
            if (photoFile) {
                body.append("photo", photoFile);
            }

            const res = await fetch(`${API_URL}/api/staff/profile`, {
                method: "PUT",
                headers: { Authorization: `Bearer ${token}` },
                body
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Profile update failed.");
            }

            const updated = data.staff;
            setProfile((prev) => ({
                ...prev,
                name: updated.name || prev.name,
                email: updated.email || prev.email,
                mobile: updated.mobile || prev.mobile,
                photo: updated.photo || prev.photo,
                assigned_grounds: Array.isArray(updated.assigned_grounds)
                    ? updated.assigned_grounds
                    : prev.assigned_grounds
            }));
            setPhotoPreview(resolveStaffPhotoUrl(updated.photo));
            setPhotoFile(null);
            if (photoInputRef.current) photoInputRef.current.value = "";
            saveStoredStaff(updated);
            window.dispatchEvent(new Event("staff-profile-updated"));
            setProfileSuccess("Profile updated successfully.");
        } catch (err) {
            setProfileError(err.message || "Unable to update profile.");
        } finally {
            setSavingProfile(false);
        }
    };

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setPwSuccess("");
        setPwError("");

        const { currentPassword, newPassword, confirmPassword } = pwForm;
        if (!currentPassword || !newPassword || !confirmPassword) {
            setPwError("Please complete all password fields.");
            return;
        }
        if (newPassword.length < 6) {
            setPwError("New password must be at least 6 characters.");
            return;
        }
        if (newPassword !== confirmPassword) {
            setPwError("New password and confirm password do not match.");
            return;
        }
        if (currentPassword === newPassword) {
            setPwError("New password must differ from current password.");
            return;
        }

        const token = getStaffToken();
        if (!token) {
            navigate("/staff/login", { replace: true });
            return;
        }

        try {
            setSavingPassword(true);
            const res = await fetch(`${API_URL}/api/staff/change-password`, {
                method: "PUT",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`
                },
                body: JSON.stringify({
                    currentPassword,
                    newPassword,
                    confirmPassword
                })
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Password change failed.");
            }
            setPwForm({ currentPassword: "", newPassword: "", confirmPassword: "" });
            setPwSuccess("Password updated successfully.");
        } catch (err) {
            setPwError(err.message || "Unable to update password.");
        } finally {
            setSavingPassword(false);
        }
    };

    return (
        <CricketStaffLayout
            eyebrow="ACCOUNT & SECURITY"
            title="My Profile"
            subtitle="Manage your personal information, view assigned grounds and update your password."
        >
            {loading ? (
                <div className="scb-card">
                    <div className="scb-loading">
                        <div className="scb-spinner" />
                        <span>Loading staff profile...</span>
                    </div>
                </div>
            ) : (
                <div className="scb-profile-grid">
                    <section className="scb-card">
                        <div className="scb-card-header">
                            <div className="scb-card-header-left">
                                <h3>Staff Profile Information</h3>
                                <span>Role, salary and ground assignments are managed by Admin</span>
                            </div>
                        </div>
                        <div className="scb-card-body">
                            <div className="scb-profile-hero">
                                <div className="scb-avatar-lg">
                                    {photoPreview && !photoError ? (
                                        <img
                                            src={photoPreview}
                                            alt={profile.name || "Staff"}
                                            onError={() => setPhotoError(true)}
                                        />
                                    ) : (
                                        (profile.name || "CB").slice(0, 2).toUpperCase()
                                    )}
                                </div>
                                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                                    <strong style={{ fontSize: "18px", color: "#0f172a" }}>
                                        {profile.name || "Cricket Staff"}
                                    </strong>
                                    <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                                        <span className="scb-badge scb-badge-teal">
                                            {profile.role_label}
                                        </span>
                                        <span className="scb-badge scb-badge-green">
                                            {String(profile.status || "Active")}
                                        </span>
                                        <span className="scb-badge scb-badge-slate">
                                            ID: {profile.staff_id || "—"}
                                        </span>
                                    </div>
                                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
                                        <input
                                            ref={photoInputRef}
                                            type="file"
                                            accept="image/*"
                                            onChange={handlePhotoSelect}
                                            style={{ display: "none" }}
                                        />
                                        <button
                                            type="button"
                                            className="scb-btn-outline"
                                            onClick={() => photoInputRef.current?.click()}
                                        >
                                            <CricketStaffIcon name="camera" />
                                            <span>{photoFile ? "Change Selected Photo" : "Upload Photo"}</span>
                                        </button>
                                        <small style={{ color: "#64748b", fontSize: "12px" }}>
                                            Max 5 MB (JPG/PNG/WEBP)
                                        </small>
                                    </div>
                                </div>
                            </div>

                            {profileSuccess && (
                                <div className="scb-alert scb-alert-success" style={{ marginTop: "14px" }}>
                                    <CricketStaffIcon name="check-circle" />
                                    <span>{profileSuccess}</span>
                                </div>
                            )}
                            {profileError && (
                                <div className="scb-alert scb-alert-error" style={{ marginTop: "14px" }}>
                                    <CricketStaffIcon name="alert" />
                                    <span>{profileError}</span>
                                </div>
                            )}

                            <form onSubmit={handleSaveProfile}>
                                <div className="scb-form-grid">
                                    <div className="scb-field">
                                        <label htmlFor="cb-prof-name">Full Name</label>
                                        <input
                                            id="cb-prof-name"
                                            className="scb-input"
                                            type="text"
                                            value={profile.name}
                                            onChange={(e) =>
                                                setProfile((prev) => ({ ...prev, name: e.target.value }))
                                            }
                                            required
                                        />
                                    </div>
                                    <div className="scb-field">
                                        <label htmlFor="cb-prof-email">Email Address</label>
                                        <input
                                            id="cb-prof-email"
                                            className="scb-input"
                                            type="email"
                                            value={profile.email}
                                            onChange={(e) =>
                                                setProfile((prev) => ({ ...prev, email: e.target.value }))
                                            }
                                            required
                                        />
                                    </div>
                                    <div className="scb-field">
                                        <label htmlFor="cb-prof-mobile">Mobile Number</label>
                                        <input
                                            id="cb-prof-mobile"
                                            className="scb-input"
                                            type="tel"
                                            value={profile.mobile}
                                            onChange={(e) =>
                                                setProfile((prev) => ({ ...prev, mobile: e.target.value }))
                                            }
                                        />
                                    </div>
                                    <div className="scb-field">
                                        <label>Monthly Salary (Read-only)</label>
                                        <input
                                            className="scb-input"
                                            type="text"
                                            value={formatCurrencyINR(profile.salary)}
                                            readOnly
                                        />
                                    </div>
                                    <div className="scb-field">
                                        <label>Assigned Role (Read-only)</label>
                                        <input
                                            className="scb-input"
                                            type="text"
                                            value={profile.role_label}
                                            readOnly
                                        />
                                    </div>
                                    <div className="scb-field">
                                        <label>Staff Identifier</label>
                                        <input
                                            className="scb-input"
                                            type="text"
                                            value={profile.staff_id}
                                            readOnly
                                        />
                                    </div>
                                    <div className="scb-field full">
                                        <label>Assigned Cricket Grounds (Read-only)</label>
                                        {profile.assigned_grounds.length === 0 ? (
                                            <div className="scb-alert scb-alert-warn">
                                                <CricketStaffIcon name="alert" />
                                                <span>No cricket grounds assigned yet. Ask Admin to assign grounds.</span>
                                            </div>
                                        ) : (
                                            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", paddingTop: "2px" }}>
                                                {profile.assigned_grounds.map((g) => (
                                                    <span key={g.id} className="scb-badge scb-badge-teal">
                                                        {g.name}{g.location ? ` — ${g.location}` : ""}
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div style={{ marginTop: "18px", display: "flex", gap: "10px", justifyContent: "flex-end" }}>
                                    <button
                                        type="submit"
                                        className="scb-btn-primary"
                                        disabled={savingProfile}
                                    >
                                        {savingProfile ? "Saving Changes..." : "Save Profile Changes"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </section>

                    <section className="scb-card">
                        <div className="scb-card-header">
                            <div className="scb-card-header-left">
                                <h3>Change Password</h3>
                                <span>Update your account password securely</span>
                            </div>
                        </div>
                        <div className="scb-card-body">
                            {pwSuccess && (
                                <div className="scb-alert scb-alert-success" style={{ marginBottom: "14px" }}>
                                    <CricketStaffIcon name="check-circle" />
                                    <span>{pwSuccess}</span>
                                </div>
                            )}
                            {pwError && (
                                <div className="scb-alert scb-alert-error" style={{ marginBottom: "14px" }}>
                                    <CricketStaffIcon name="alert" />
                                    <span>{pwError}</span>
                                </div>
                            )}

                            <form onSubmit={handleChangePassword} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                                <div className="scb-field">
                                    <label htmlFor="cb-cur-pw">Current Password</label>
                                    <div className="scb-password-wrap">
                                        <input
                                            id="cb-cur-pw"
                                            className="scb-input"
                                            type={showPw.current ? "text" : "password"}
                                            value={pwForm.currentPassword}
                                            onChange={(e) =>
                                                setPwForm((p) => ({ ...p, currentPassword: e.target.value }))
                                            }
                                            placeholder="Enter current password"
                                            required
                                        />
                                        <button
                                            type="button"
                                            className="scb-pw-toggle"
                                            onClick={() => setShowPw((p) => ({ ...p, current: !p.current }))}
                                            aria-label="Toggle current password visibility"
                                        >
                                            <CricketStaffIcon name={showPw.current ? "eye-off" : "eye"} />
                                        </button>
                                    </div>
                                </div>

                                <div className="scb-field">
                                    <label htmlFor="cb-new-pw">New Password</label>
                                    <div className="scb-password-wrap">
                                        <input
                                            id="cb-new-pw"
                                            className="scb-input"
                                            type={showPw.next ? "text" : "password"}
                                            value={pwForm.newPassword}
                                            onChange={(e) =>
                                                setPwForm((p) => ({ ...p, newPassword: e.target.value }))
                                            }
                                            placeholder="Minimum 6 characters"
                                            required
                                        />
                                        <button
                                            type="button"
                                            className="scb-pw-toggle"
                                            onClick={() => setShowPw((p) => ({ ...p, next: !p.next }))}
                                            aria-label="Toggle new password visibility"
                                        >
                                            <CricketStaffIcon name={showPw.next ? "eye-off" : "eye"} />
                                        </button>
                                    </div>
                                </div>

                                <div className="scb-field">
                                    <label htmlFor="cb-confirm-pw">Confirm New Password</label>
                                    <div className="scb-password-wrap">
                                        <input
                                            id="cb-confirm-pw"
                                            className="scb-input"
                                            type={showPw.confirm ? "text" : "password"}
                                            value={pwForm.confirmPassword}
                                            onChange={(e) =>
                                                setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))
                                            }
                                            placeholder="Re-enter new password"
                                            required
                                        />
                                        <button
                                            type="button"
                                            className="scb-pw-toggle"
                                            onClick={() => setShowPw((p) => ({ ...p, confirm: !p.confirm }))}
                                            aria-label="Toggle confirm password visibility"
                                        >
                                            <CricketStaffIcon name={showPw.confirm ? "eye-off" : "eye"} />
                                        </button>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    className="scb-btn-primary"
                                    disabled={savingPassword}
                                    style={{ marginTop: "4px" }}
                                >
                                    <CricketStaffIcon name="lock" />
                                    <span>{savingPassword ? "Updating Password..." : "Update Password"}</span>
                                </button>
                            </form>
                        </div>
                    </section>
                </div>
            )}
        </CricketStaffLayout>
    );
}
