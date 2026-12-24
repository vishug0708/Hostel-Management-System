import { API_ORIGIN } from "../../../services/environment.js"
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import StudentSidebar from "../../components/student/StudentSidebar";
import StudentMobileHeader from "../../components/student/StudentMobileHeader";
import "./CricketBox.css";

const API_URL =
    API_ORIGIN;

const getPhotoUrl = (photo) => {
    if (!photo) return "";
    const value = String(photo).trim();
    if (
        value.startsWith("data:") ||
        value.startsWith("blob:") ||
        value.startsWith("http://") ||
        value.startsWith("https://")
    ) {
        return value;
    }
    const normalized = value.replace(/^\/+/, "");
    if (normalized.startsWith("uploads/")) {
        return `${API_URL}/${normalized}`;
    }
    return `${API_URL}/uploads/students/${normalized}`;
};

const getStudent = () => {
    try {
        return JSON.parse(localStorage.getItem("student") || "{}");
    } catch {
        return {};
    }
};

function CricketBox() {
    const navigate = useNavigate();

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const student = getStudent();
    const studentPhoto = getPhotoUrl(
        student.photo ||
        student.profile_photo ||
        student.student_photo ||
        student.image
    );

    const [grounds, setGrounds] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        const fetchGrounds = async () => {
            const token =
                localStorage.getItem("studentToken") ||
                localStorage.getItem("token");

            if (!token) {
                navigate("/student/login", {
                    replace: true
                });
                return;
            }

            try {
                setLoading(true);
                setError("");

                const response = await fetch(
                    `${API_URL}/api/student/cricket/grounds`,
                    {
                        method: "GET",
                        headers: {
                            Authorization: `Bearer ${token}`
                        }
                    }
                );

                const data = await response.json();

                if (!response.ok || !data.success) {
                    throw new Error(
                        data.message ||
                        "Unable to load cricket grounds."
                    );
                }

                setGrounds(data.grounds || []);
            } catch (err) {
                console.error(
                    "Cricket Grounds Error:",
                    err
                );

                setError(
                    err.message ||
                    "Unable to load cricket grounds."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchGrounds();
    }, []);

    const handleLogout = () => {
        localStorage.removeItem("token");
        localStorage.removeItem("studentToken");
        localStorage.removeItem("student");

        navigate("/student/login", {
            replace: true
        });
    };

    const handleBookNow = (groundId) => {
        navigate(
            `/student/cricket-box/book?ground=${groundId}`
        );
    };

    const handleMyBookings = () => {
        navigate("/student/cricket-box/bookings");
    };

    return (
        <div className="cricketbox-page">
            <StudentSidebar
                mobileOpen={sidebarOpen}
                onClose={() => setSidebarOpen(false)}
                onLogout={handleLogout}
            />

            {/* MAIN */}
            <main className="cricketbox-main">
                <StudentMobileHeader
                    mobileOpen={sidebarOpen}
                    onMenuClick={() => setSidebarOpen((prev) => !prev)}
                    student={student}
                />
                <header className="cricketbox-topbar">
                    <div className="cricketbox-heading">
                        <span className="cricketbox-eyebrow">CRICKET FACILITIES</span>
                        <h1>Cricket Box</h1>
                        <p>View hostel cricket grounds and reserve your playtime.</p>
                    </div>

                    <div className="cricketbox-desktop-actions">
                        <button
                            type="button"
                            className="cricketbox-my-bookings"
                            onClick={handleMyBookings}
                        >
                            📋 My Bookings
                        </button>

                        <div className="cricketbox-desktop-photo">
                            <button
                                type="button"
                                onClick={() => navigate("/student/profile")}
                                aria-label="Open student profile"
                            >
                                {studentPhoto ? (
                                    <img
                                        src={studentPhoto}
                                        alt="Student profile"
                                        onError={(event) => {
                                            event.currentTarget.style.display = "none";
                                        }}
                                    />
                                ) : (
                                    "👤"
                                )}
                            </button>
                        </div>
                    </div>
                </header>

                <section className="cricketbox-content">
                    <div className="cricketbox-section-heading">
                        <div>
                            <span>
                                CRICKET FACILITIES
                            </span>

                            <h2>
                                Available Grounds
                            </h2>
                        </div>

                        <span className="cricketbox-ground-count">
                            {grounds.length} Grounds
                        </span>
                    </div>

                    {/* LOADING */}
                    {loading && (
                        <div className="cricketbox-message">
                            <div className="cricketbox-loader">
                                ⏳
                            </div>

                            <p>
                                Loading cricket grounds...
                            </p>
                        </div>
                    )}

                    {/* ERROR */}
                    {!loading && error && (
                        <div className="cricketbox-error">
                            <span>⚠️</span>

                            <div>
                                <strong>
                                    Unable to load grounds
                                </strong>

                                <p>
                                    {error}
                                </p>
                            </div>
                        </div>
                    )}

                    {/* EMPTY */}
                    {!loading &&
                        !error &&
                        grounds.length === 0 && (
                            <div className="cricketbox-empty">
                                <div>
                                    🏏
                                </div>

                                <h3>
                                    No Cricket Ground Available
                                </h3>

                                <p>
                                    There are currently no
                                    active cricket grounds
                                    available for booking.
                                </p>
                            </div>
                        )}

                    {/* GROUNDS */}
                    {!loading &&
                        !error &&
                        grounds.length > 0 && (
                            <div className="cricketbox-ground-grid">

                                {grounds.map((ground) => (
                                    <article
                                        className="cricketbox-ground-card"
                                        key={ground.id}
                                    >

                                        <div className="cricketbox-ground-icon">
                                            🏏
                                        </div>

                                        <div className="cricketbox-ground-status">
                                            <span></span>
                                            Available
                                        </div>

                                        <div className="cricketbox-ground-info">

                                            <h3>
                                                {ground.name}
                                            </h3>

                                            <p className="cricketbox-location">
                                                📍{" "}
                                                {ground.location ||
                                                    "Location not specified"}
                                            </p>

                                            <p className="cricketbox-description">
                                                {ground.description ||
                                                    "Cricket ground available for student booking."}
                                            </p>

                                        </div>

                                        <div className="cricketbox-ground-details">

                                            <div>
                                                <span>
                                                    CAPACITY
                                                </span>

                                                <strong>
                                                    {ground.capacity ||
                                                        "N/A"}
                                                </strong>
                                            </div>

                                            <div>
                                                <span>
                                                    PRICE / HOUR
                                                </span>

                                                <strong>
                                                    ₹
                                                    {Number(
                                                        ground.price_per_hour ||
                                                        0
                                                    ).toFixed(2)}
                                                </strong>
                                            </div>

                                        </div>

                                        <div className="cricketbox-ground-time">

                                            <div>
                                                <span>
                                                    OPENING
                                                </span>

                                                <strong>
                                                    {ground.opening_time ||
                                                        "N/A"}
                                                </strong>
                                            </div>

                                            <div>
                                                <span>
                                                    CLOSING
                                                </span>

                                                <strong>
                                                    {ground.closing_time ||
                                                        "N/A"}
                                                </strong>
                                            </div>

                                        </div>

                                        <button
                                            className="cricketbox-book-button"
                                            onClick={() =>
                                                handleBookNow(
                                                    ground.id
                                                )
                                            }
                                        >
                                            Book Now
                                            <span>→</span>
                                        </button>

                                    </article>
                                ))}

                            </div>
                        )}

                </section>

                {/* FOOTER */}
                <footer className="cricketbox-footer">
                    <span>
                        © 2026 Hostel Management System
                    </span>

                    <span>
                        Student Portal
                    </span>
                </footer>

            </main>

        </div>
    );
}

export default CricketBox;