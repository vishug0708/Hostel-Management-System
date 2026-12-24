import { API_ORIGIN } from "../../services/environment.js"
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../components/admin/AdminSidebar";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./AdminChangePassword.css";

const API_URL = API_ORIGIN;

function LockKeyholeIcon() {
    return (
        <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <circle cx="12" cy="16" r="1" />
            <rect x="3" y="10" width="18" height="12" rx="2" />
            <path d="M7 10V7a5 5 0 0 1 10 0v3" />
        </svg>
    );
}

function AdminChangePassword() {
    const navigate = useNavigate();
    const toast = useToast();

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const nextErrors = {};
        if (!currentPassword) {
            nextErrors.currentPassword = "Current password is required.";
        }
        if (!newPassword) {
            nextErrors.newPassword = "New password is required.";
        } else if (newPassword.length < 6) {
            nextErrors.newPassword = "New password must be at least 6 characters.";
        } else if (currentPassword && currentPassword === newPassword) {
            nextErrors.newPassword =
                "New password must be different from current password.";
        }
        if (!confirmPassword) {
            nextErrors.confirmPassword = "Confirm password is required.";
        } else if (newPassword !== confirmPassword) {
            nextErrors.confirmPassword =
                "New password and confirm password do not match.";
        }

        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            toast.error("Please fix the highlighted fields.");
            return;
        }

        try {
            setLoading(true);
            setFieldErrors({});
            const response = await fetch(`${API_URL}/api/admin/change-password`, {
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

            const data = await response.json();

            if (!response.ok || !data.success) {
                toast.error(data.message || "Password change failed.");
                return;
            }

            toast.success("Password changed successfully.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");
            navigate("/admin/dashboard");
        } catch (err) {
            console.error("Change Password Error:", err);
            toast.error("Cannot connect to backend server.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="admin-change-password-page">
            <AdminSidebar showMobileBar />

            <main className="change-password-main">
                <header className="change-password-header">
                    <div>
                        <span className="change-password-eyebrow">ACCOUNT SECURITY</span>
                        <h1>Change Password</h1>
                        <p>Update your administrator account password.</p>
                    </div>

                    <button
                        type="button"
                        className="password-back-btn"
                        onClick={() => navigate("/admin/profile")}
                    >
                        ← Back to Profile
                    </button>
                </header>

                <section className="change-password-card">
                    <div className="change-password-card-header">
                        <div className="security-icon">
                            <LockKeyholeIcon />
                        </div>
                        <div>
                            <h2>Update Password</h2>
                            <p>Enter your current password and choose a new password.</p>
                        </div>
                    </div>

                    <form className="change-password-form" noValidate onSubmit={handleSubmit}>
                        <div className="password-form-stack">
                            <div className="password-form-group">
                                <label htmlFor="acp-current">Current Password</label>
                                <PasswordInput
                                    id="acp-current"
                                    className={`password-field-input${fieldErrors.currentPassword ? " hm-field-invalid" : ""}`}
                                    value={currentPassword}
                                    onChange={(e) => {
                                        setCurrentPassword(e.target.value);
                                        setFieldErrors((prev) => ({ ...prev, currentPassword: "" }));
                                    }}
                                    placeholder="Enter current password"
                                    autoComplete="current-password"
                                />
                                <FieldError message={fieldErrors.currentPassword} />
                            </div>

                            <div className="password-form-group">
                                <label htmlFor="acp-new">New Password</label>
                                <PasswordInput
                                    id="acp-new"
                                    className={`password-field-input${fieldErrors.newPassword ? " hm-field-invalid" : ""}`}
                                    value={newPassword}
                                    onChange={(e) => {
                                        setNewPassword(e.target.value);
                                        setFieldErrors((prev) => ({ ...prev, newPassword: "" }));
                                    }}
                                    placeholder="Enter new password"
                                    autoComplete="new-password"
                                />
                                <FieldError message={fieldErrors.newPassword} />
                                <small>Minimum 6 characters</small>
                            </div>

                            <div className="password-form-group">
                                <label htmlFor="acp-confirm">Confirm New Password</label>
                                <PasswordInput
                                    id="acp-confirm"
                                    className={`password-field-input${fieldErrors.confirmPassword ? " hm-field-invalid" : ""}`}
                                    value={confirmPassword}
                                    onChange={(e) => {
                                        setConfirmPassword(e.target.value);
                                        setFieldErrors((prev) => ({ ...prev, confirmPassword: "" }));
                                    }}
                                    placeholder="Confirm new password"
                                    autoComplete="new-password"
                                />
                                <FieldError message={fieldErrors.confirmPassword} />
                            </div>
                        </div>

                        <div className="password-actions">
                            <button
                                type="button"
                                className="password-cancel-btn"
                                onClick={() => navigate("/admin/profile")}
                                disabled={loading}
                            >
                                Cancel
                            </button>

                            <button
                                type="submit"
                                className="password-save-btn"
                                disabled={loading}
                            >
                                {loading ? "Updating..." : "Update Password"}
                            </button>
                        </div>
                    </form>
                </section>

            </main>
        </div>
    );
}

export default AdminChangePassword;
