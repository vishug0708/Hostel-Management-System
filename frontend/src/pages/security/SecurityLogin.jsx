import { API_ORIGIN } from "../../services/environment.js"
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./SecurityLogin.css";

const API_URL = API_ORIGIN;

const SecurityLogin = () => {
    const navigate = useNavigate();
    const toast = useToast();

    const [formData, setFormData] = useState({
        email: "",
        password: ""
    });

    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value
        }));

        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();

        if (loading) return;
        const nextErrors = {};
        if (!formData.email.trim()) nextErrors.email = "Email address is required.";
        if (!formData.password) nextErrors.password = "Password is required.";
        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            toast.error("Please enter email and password.");
            return;
        }

        try {
            setLoading(true);
            setFieldErrors({});

            const response = await fetch(
                `${API_URL}/api/security/auth/login`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        email: formData.email.trim(),
                        password: formData.password
                    })
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Invalid email or password."
                );
            }

            if (data.token) {
                localStorage.setItem("securityToken", data.token);
            }

            if (data.security) {
                localStorage.setItem(
                    "security",
                    JSON.stringify(data.security)
                );
            }

            toast.success("Security login successful.");
            navigate("/security/dashboard", {
                replace: true
            });
        } catch (err) {
            console.error("Security Login Error:", err);
            toast.error(err.message || "Unable to login. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="security-login-page">
            <div className="security-login-card">

                {/* HEADER */}
                <div className="security-login-header">
                    <div className="security-login-icon">
                        🛡️
                    </div>

                    <h1>Security Login</h1>
                    <p>Hostel Management System</p>
                </div>

                {/* FORM BODY */}
                <div className="security-login-body">

                    <form
                        className="security-login-form"
                        noValidate
                        onSubmit={handleSubmit}
                    >

                        {/* EMAIL */}
                        <div className="security-login-field">
                            <label htmlFor="email">
                                Email Address
                            </label>

                            <div className="security-login-input-box">
                                <input
                                    id="email"
                                    type="email"
                                    name="email"
                                    className={fieldErrors.email ? "hm-field-invalid" : ""}
                                    value={formData.email}
                                    onChange={handleChange}
                                    placeholder="Enter security email"
                                    autoComplete="username"
                                    disabled={loading}
                                />
                            </div>
                            <FieldError message={fieldErrors.email} />
                        </div>

                        {/* PASSWORD */}
                        <div className="security-login-field">
                            <label htmlFor="password">
                                Password
                            </label>

                            <div className="security-login-input-box">
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    className={fieldErrors.password ? "hm-field-invalid" : ""}
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Enter security password"
                                    autoComplete="current-password"
                                    disabled={loading}
                                />
                            </div>
                            <FieldError message={fieldErrors.password} />
                        </div>

                        {/* LOGIN BUTTON */}
                        <button
                            type="submit"
                            className="security-login-button"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <span className="security-login-spinner"></span>
                                    Signing In...
                                </>
                            ) : (
                                "Sign In"
                            )}
                        </button>
                    </form>

                    {/* DIVIDER */}
                    <div className="security-login-divider"></div>

                    {/* BACK HOME */}
                    <button
                        type="button"
                        className="security-back-home"
                        onClick={() => navigate("/")}
                    >
                        ← Back to Home
                    </button>

                </div>
            </div>
        </div>
    );
};

export default SecurityLogin;