import { API_ORIGIN } from "../../services/environment.js"
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./RectorLogin.css";

function RectorLogin() {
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
                `${API_ORIGIN}/api/rector/login`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(formData)
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.message ||
                    "Invalid email or password."
                );
            }

            localStorage.setItem(
                "rectorToken",
                data.token
            );

            localStorage.setItem(
                "rector",
                JSON.stringify(data.rector)
            );

            toast.success("Rector login successful.");
            navigate("/rector/dashboard", {
                replace: true
            });
        } catch (err) {
            console.error(
                "Rector Login Error:",
                err
            );
            toast.error(
                err.message ||
                "Unable to connect to backend server."
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="rector-login-page">

            <div className="rector-login-card">

                <div className="rector-login-header">

                    <div className="rector-login-icon">
                        👨‍🏫
                    </div>

                    <h1>
                        Rector Login
                    </h1>

                    <p>
                        Hostel Management System
                    </p>

                </div>

                <div className="rector-login-body">

                    <form noValidate onSubmit={handleSubmit}>

                        <div className="rector-login-field">

                            <label htmlFor="email">
                                Email Address
                            </label>

                            <input
                                id="email"
                                type="email"
                                name="email"
                                className={fieldErrors.email ? "hm-field-invalid" : ""}
                                value={formData.email}
                                onChange={handleChange}
                                placeholder="Enter rector email"
                                autoComplete="email"
                            />
                            <FieldError message={fieldErrors.email} />

                        </div>

                        <div className="rector-login-field">

                            <label htmlFor="password">
                                Password
                            </label>

                            <div className="rector-password-wrapper">
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    className={fieldErrors.password ? "hm-field-invalid" : ""}
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                />
                            </div>
                            <FieldError message={fieldErrors.password} />

                        </div>

                        <button
                            type="submit"
                            className="rector-login-button"
                            disabled={loading}
                        >
                            {loading
                                ? "Signing In..."
                                : "Sign In"}
                        </button>

                    </form>

                    <div className="rector-login-divider"></div>

                    <button
                        className="rector-back-home"
                        onClick={() => navigate("/")}
                    >
                        ← Back to Home
                    </button>

                </div>

            </div>

        </div>
    );
}

export default RectorLogin;
