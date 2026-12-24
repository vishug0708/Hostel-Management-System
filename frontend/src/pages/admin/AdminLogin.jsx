import { API_ORIGIN } from "../../services/environment.js"
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./AdminLogin.css";

function AdminLogin() {

    const navigate = useNavigate();
    const toast = useToast();

    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});


    // =====================================================
    // ADMIN LOGIN
    // =====================================================

    const handleLogin = async (e) => {

        e.preventDefault();

        if (loading) return;
        const nextErrors = {};
        if (!email.trim()) nextErrors.email = "Email address is required.";
        if (!password) nextErrors.password = "Password is required.";
        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            toast.error("Please enter email and password.");
            return;
        }

        try {
            setLoading(true);
            setFieldErrors({});


            // =================================================
            // API REQUEST
            // =================================================

            const response = await fetch(
                `${API_ORIGIN}/api/auth/admin/login`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type": "application/json"
                    },

                    body: JSON.stringify({
                        email: email.trim(),
                        password: password
                    })
                }
            );


            const data = await response.json();


            console.log("Admin Login Response:", data);


            // =================================================
            // LOGIN FAILED
            // =================================================

            if (!response.ok || !data.success) {
                toast.error(data.message || "Invalid email or password.");
                return;
            }


            // =================================================
            // SAVE ADMIN JWT
            // =================================================

            localStorage.setItem(
                "adminToken",
                data.token
            );


            // =================================================
            // SAVE ADMIN INFORMATION
            // =================================================

            localStorage.setItem(
                "admin",
                JSON.stringify(data.admin)
            );


            toast.success("Admin login successful.");

            navigate("/admin/dashboard", { replace: true });


        } catch (error) {

            console.error(
                "Admin Login Error:",
                error
            );

            toast.error("Cannot connect to backend server.");

        } finally {

            setLoading(false);

        }

    };


    return (

        <div className="admin-login-page">

            <div className="admin-login-card">


                {/* =================================================
                    HEADER
                ================================================= */}

                <div className="admin-login-header">

                    <div className="admin-login-icon">
                        👨‍💼
                    </div>

                    <h1>
                        Admin Login
                    </h1>

                    <p>
                        Hostel Management System
                    </p>

                </div>


                {/* =================================================
                    LOGIN FORM
                ================================================= */}

                <form
                    className="admin-login-form"
                    onSubmit={handleLogin}
                >


                    {/* EMAIL */}

                    <div className="admin-form-group">

                        <label htmlFor="admin-email">
                            Email Address
                        </label>

                        <input
                            id="admin-email"
                            name="email"
                            type="email"
                            className={fieldErrors.email ? "hm-field-invalid" : ""}
                            placeholder="Enter admin email"
                            value={email}
                            onChange={(e) => {
                                setEmail(e.target.value);
                                setFieldErrors((prev) => ({ ...prev, email: "" }));
                            }}
                            autoComplete="email"
                        />
                        <FieldError message={fieldErrors.email} />

                    </div>


                    {/* PASSWORD */}

                    <div className="admin-form-group">

                        <label htmlFor="admin-password">
                            Password
                        </label>

                        <PasswordInput
                            id="admin-password"
                            name="password"
                            className={fieldErrors.password ? "hm-field-invalid" : ""}
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => {
                                setPassword(e.target.value);
                                setFieldErrors((prev) => ({ ...prev, password: "" }));
                            }}
                            autoComplete="current-password"
                        />
                        <FieldError message={fieldErrors.password} />

                    </div>


                    {/* LOGIN BUTTON */}

                    <button
                        type="submit"
                        className="admin-login-button"
                        disabled={loading}
                    >

                        {loading
                            ? "Signing In..."
                            : "Sign In"
                        }

                    </button>


                    {/* BACK TO HOME */}

                    <div className="admin-back-home">

                        <Link to="/">
                            ← Back to Home
                        </Link>

                    </div>

                </form>

            </div>

        </div>

    );

}

export default AdminLogin;
