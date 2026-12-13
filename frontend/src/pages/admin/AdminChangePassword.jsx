import { useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../components/admin/AdminSidebar";
import PasswordInput from "../components/common/PasswordInput";
import "./AdminChangePassword.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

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

    const [currentPassword, setCurrentPassword] = useState("");
    const [newPassword, setNewPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState("");
    const [error, setError] = useState("");

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage("");
        setError("");

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (!currentPassword || !newPassword || !confirmPassword) {
            setError("Please fill all password fields.");
            return;
        }

        if (newPassword.length < 6) {
            setError("New password must be at least 6 characters.");
            return;
        }

        if (newPassword !== confirmPassword) {
            setError("New password and confirm password do not match.");
            return;
        }

        if (currentPassword === newPassword) {
            setError("New password must be different from current password.");
            return;
        }

        try {
            setLoading(true);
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
                setError(data.message || "Password change failed.");
                return;
            }

            setMessage("Password changed successfully.");
            setCurrentPassword("");
            setNewPassword("");
            setConfirmPassword("");

            setTimeout(() => {
                navigate("/admin/dashboard");
            }, 1200);
        } catch (err) {
            console.error("Change Password Error:", err);
            setError("Cannot connect to backend server.");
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

                    <form className="change-password-form" onSubmit={handleSubmit}>
                        <div className="password-form-stack">
                            <div className="password-form-group">
                                <label htmlFor="acp-current">Current Password</label>
                                <PasswordInput
                                    id="acp-current"
                                    className="password-field-input"
                                    value={currentPassword}
                                    onChange={(e) => setCurrentPassword(e.target.value)}
                                    placeholder="Enter current password"
                                    autoComplete="current-password"
                                />
                            </div>

                            <div className="password-form-group">
                                <label htmlFor="acp-new">New Password</label>
                                <PasswordInput
                                    id="acp-new"
                                    className="password-field-input"
                                    value={newPassword}
                                    onChange={(e) => setNewPassword(e.target.value)}
                                    placeholder="Enter new password"
                                    autoComplete="new-password"
                                />
                                <small>Minimum 6 characters</small>
                            </div>

                            <div className="password-form-group">
                                <label htmlFor="acp-confirm">Confirm New Password</label>
                                <PasswordInput
                                    id="acp-confirm"
                                    className="password-field-input"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    placeholder="Confirm new password"
                                    autoComplete="new-password"
                                />
                            </div>
                        </div>

                        {message && (
                            <div className="password-success" role="status">
                                {message}
                            </div>
                        )}

                        {error && (
                            <div className="password-error" role="alert">
                                {error}
                            </div>
                        )}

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

                <footer className="change-password-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default AdminChangePassword;
