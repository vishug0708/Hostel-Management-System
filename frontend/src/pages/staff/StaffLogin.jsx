import { API_ORIGIN } from "../../services/environment.js"
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { isCricketBoxStaffRole } from "../components/cricketPortalUtils";
import PasswordInput from "../components/common/PasswordInput";
import { FieldError, useToast } from "../components/common/ToastContext";
import "./StaffLogin.css";

const API_URL = API_ORIGIN;

function StaffLogin() {
    const navigate = useNavigate();
    const toast = useToast();

    const [form, setForm] = useState({
        staff_id: "",
        password: ""
    });

    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    useEffect(() => {
        const token = sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken");
        if (!token) return;

        let parsed = null;
        try {
            const rawStaff = sessionStorage.getItem("staff") || localStorage.getItem("staff");
            if (rawStaff) parsed = JSON.parse(rawStaff);
        } catch {
            parsed = null;
        }

        if (parsed && (parsed.role || typeof parsed.is_cricket_box_staff === "boolean")) {
            const isCb = Boolean(parsed.is_cricket_box_staff) || isCricketBoxStaffRole(parsed.role);
            navigate(isCb ? "/staff/cricket-box" : "/staff/dashboard", { replace: true });
            return;
        }

        let cancelled = false;
        fetch(`${API_URL}/api/staff/profile`, {
            headers: { Authorization: `Bearer ${token}` }
        })
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (cancelled) return;
                if (data?.success && data.staff) {
                    sessionStorage.setItem("staff", JSON.stringify(data.staff));
                    localStorage.setItem("staff", JSON.stringify(data.staff));
                    const isCb =
                        Boolean(data.staff.is_cricket_box_staff) ||
                        isCricketBoxStaffRole(data.staff.role);
                    navigate(isCb ? "/staff/cricket-box" : "/staff/dashboard", { replace: true });
                } else {
                    ["staffToken", "staff", "staffPhoto", "currentStaffId"].forEach((k) => {
                        sessionStorage.removeItem(k);
                        localStorage.removeItem(k);
                    });
                }
            })
            .catch(() => {});

        return () => {
            cancelled = true;
        };
    }, [navigate]);

    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value
        }));
        setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();

        if (loading) return;

        const loginStaffId = form.staff_id.trim();
        const password = form.password;

        const nextErrors = {};
        if (!loginStaffId) nextErrors.staff_id = "Staff ID is required.";
        if (!password) nextErrors.password = "Password is required.";
        if (Object.keys(nextErrors).length > 0) {
            setFieldErrors(nextErrors);
            toast.error("Please enter Staff ID and password.");
            return;
        }

        try {
            setLoading(true);
            setFieldErrors({});

            const response = await fetch(
                `${API_URL}/api/staff/auth/login`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        staff_id: loginStaffId,
                        password: password
                    })
                }
            );

            const contentType = response.headers.get("content-type") || "";

            let data;
            if (contentType.includes("application/json")) {
                data = await response.json();
            } else {
                throw new Error(`Backend returned ${response.status} instead of JSON.`);
            }

            if (!response.ok || !data.success) {
                throw new Error(data.message || "Invalid Staff ID or password.");
            }

            if (!data.token) {
                throw new Error("Login successful but JWT token was not received from backend.");
            }

            // Save staff session data
            sessionStorage.setItem("staffToken", data.token);
            sessionStorage.setItem("staff", JSON.stringify(data.staff || {}));
            localStorage.setItem("staffToken", data.token);
            localStorage.setItem("staff", JSON.stringify(data.staff || {}));

            if (data.staff?.photo) {
                sessionStorage.setItem("staffPhoto", data.staff.photo);
                localStorage.setItem("staffPhoto", data.staff.photo);
            } else {
                sessionStorage.removeItem("staffPhoto");
                localStorage.removeItem("staffPhoto");
            }

            toast.success("Staff login successful.");

            const targetRoute =
                Boolean(data.staff?.is_cricket_box_staff) ||
                isCricketBoxStaffRole(data.staff?.role)
                    ? "/staff/cricket-box"
                    : "/staff/dashboard";

            // Instant navigation to role-specific dashboard
            navigate(targetRoute, {
                replace: true
            });
        } catch (err) {
            console.error("Staff Login Error:", err);
            toast.error(err.message || "Unable to login.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="staff-login-page">
            <div className="staff-login-card">

                <div className="staff-login-header">
                    <div className="staff-login-icon">
                        👨‍💼
                    </div>

                    <h1>
                        Staff Login
                    </h1>

                    <p>
                        Hostel Management System
                    </p>
                </div>

                <form
                    className="staff-login-form"
                    noValidate
                    onSubmit={handleSubmit}
                >

                    <div className="staff-form-group">
                        <label htmlFor="staff-id">
                            Staff ID
                        </label>

                        <input
                            id="staff-id"
                            name="staff_id"
                            type="text"
                            className={fieldErrors.staff_id ? "hm-field-invalid" : ""}
                            placeholder="Enter Staff ID"
                            value={form.staff_id}
                            onChange={handleChange}
                            autoComplete="username"
                            disabled={loading}
                        />
                        <FieldError message={fieldErrors.staff_id} />
                    </div>

                    <div className="staff-form-group">
                        <label htmlFor="staff-password">
                            Password
                        </label>

                        <PasswordInput
                            id="staff-password"
                            name="password"
                            className={fieldErrors.password ? "hm-field-invalid" : ""}
                            placeholder="Enter your password"
                            value={form.password}
                            onChange={handleChange}
                            autoComplete="current-password"
                            disabled={loading}
                        />
                        <FieldError message={fieldErrors.password} />
                    </div>

                    <button
                        type="submit"
                        className="staff-login-button"
                        disabled={loading}
                    >
                        {loading
                            ? "Signing In..."
                            : "Sign In"}
                    </button>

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

export default StaffLogin;
