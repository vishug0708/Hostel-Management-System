import { API_ORIGIN } from "../../services/environment.js"
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./StudentLogin.css";

const API_URL = API_ORIGIN;

const StudentLogin = () => {
    const navigate = useNavigate();
    const toast = useToast();

    const [formData, setFormData] = useState({
        email: "",
        password: ""
    });

    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});
    const [deactivationNotice] = useState(() => {
        try {
            const msg = sessionStorage.getItem("studentDeactivationMessage") || "";
            if (msg) sessionStorage.removeItem("studentDeactivationMessage");
            return msg;
        } catch {
            return "";
        }
    });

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
            toast.error("Please enter your email and password.");
            return;
        }

        try {
            setLoading(true);
            setFieldErrors({});

            const response = await fetch(
                `${API_URL}/api/student/auth/login`,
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
                    data.message || "Invalid email or password."
                );
            }

            if (data.token) {
                localStorage.setItem("studentToken", data.token);
            }

            if (data.student) {
                localStorage.setItem(
                    "student",
                    JSON.stringify(data.student)
                );
            }

            toast.success("Student login successful.");
            navigate(
                data.student?.portal_restricted
                    ? "/student/hostel-cancellation"
                    : "/student/dashboard",
                {
                    replace: true
                }
            );
        } catch (err) {
            console.error("Student Login Error:", err);
            toast.error(err.message || "Unable to login. Please try again.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="student-login-page">
            <div className="student-login-card">

                {/* HEADER */}
                <div className="student-login-header">

                    <div className="student-login-icon">
                        👨‍🎓
                    </div>

                    <h1>Student Login</h1>

                    <p>Hostel Management System</p>

                </div>

                {/* FORM */}
                <div className="student-login-body">

                    {deactivationNotice && (
                        <div className="student-login-error" role="status">
                            <span>{deactivationNotice}</span>
                        </div>
                    )}

                    <form
                        className="student-login-form"
                        noValidate
                        onSubmit={handleSubmit}
                    >

                        {/* EMAIL */}
                        <div className="student-login-field">

                            <label htmlFor="email">
                                Email Address
                            </label>

                            <div className="student-login-input-box">

                                <input
                                    id="email"
                                    type="email"
                                    name="email"
                                    className={fieldErrors.email ? "hm-field-invalid" : ""}
                                    value={formData.email}
                                    onChange={handleChange}
                                    placeholder="Enter student email"
                                    autoComplete="email"
                                    disabled={loading}
                                />

                            </div>
                            <FieldError message={fieldErrors.email} />

                        </div>

                        {/* PASSWORD */}
                        <div className="student-login-field">

                            <label htmlFor="password">
                                Password
                            </label>

                            <div className="student-login-input-box">
                                <PasswordInput
                                    id="password"
                                    name="password"
                                    className={fieldErrors.password ? "hm-field-invalid" : ""}
                                    value={formData.password}
                                    onChange={handleChange}
                                    placeholder="Enter your password"
                                    autoComplete="current-password"
                                    disabled={loading}
                                />
                            </div>
                            <FieldError message={fieldErrors.password} />

                        </div>

                        {/* LOGIN BUTTON */}
                        <button
                            type="submit"
                            className="student-login-button"
                            disabled={loading}
                        >
                            {loading ? (
                                <>
                                    <span className="student-login-spinner"></span>
                                    Signing In...
                                </>
                            ) : (
                                "Sign In"
                            )}
                        </button>

                    </form>

                    {/* DIVIDER */}
                    <div className="student-login-divider"></div>

                    {/* BACK */}
                    <button
                        type="button"
                        className="student-back-home"
                        onClick={() => navigate("/")}
                    >
                        ← Back to Home
                    </button>

                </div>

            </div>
        </div>
    );
};

export default StudentLogin;
