import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    fetchStudentsCached,
    getCachedStudents,
    isStudentActive
} from "./studentCache";
import { StudentAvatar, StudentIcon } from "./studentUi";
import "./StudentManagement.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

function ManageStudents() {
    const navigate = useNavigate();

    const initialCache = useMemo(() => getCachedStudents(), []);
    const [students, setStudents] = useState(() => initialCache.data || []);
    const [loading, setLoading] = useState(() => !initialCache.data);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    const loadStudents = useCallback(
        async ({ background = false } = {}) => {
            const token = localStorage.getItem("adminToken");
            if (!token) {
                navigate("/admin/login", { replace: true });
                return;
            }

            try {
                if (!background) {
                    setError("");
                }
                const list = await fetchStudentsCached({
                    apiUrl: API_URL,
                    token,
                    forceRefresh: background
                });
                setStudents(list);
                setError("");
            } catch (err) {
                if (err.status === 401 || err.status === 403) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                console.error("Fetch Students Error:", err);
                if (!background || students.length === 0) {
                    setError(err.message || "Unable to load students.");
                }
            } finally {
                setLoading(false);
            }
        },
        [navigate, students.length]
    );

    useEffect(() => {
        const timer = setTimeout(() => {
            if (initialCache.data) {
                if (initialCache.isStale) {
                    loadStudents({ background: true });
                }
            } else {
                loadStudents({ background: false });
            }
        }, 0);
        return () => clearTimeout(timer);
    }, [initialCache.data, initialCache.isStale, loadStudents]);

    const stats = useMemo(() => {
        const totalStudents = students.length;
        const activeStudents = students.filter(isStudentActive).length;
        const colleges = new Set(
            students
                .map((s) => String(s.college || "").trim().toLowerCase())
                .filter(Boolean)
        ).size;
        return { totalStudents, activeStudents, colleges };
    }, [students]);

    const filteredStudents = useMemo(() => {
        const q = search.toLowerCase().trim();
        if (!q) return students;
        return students.filter((s) =>
            [s.name, s.email, s.mobile, s.college, s.course, s.hostel, `STU-${String(s.id).padStart(4, "0")}`]
                .some((field) => String(field || "").toLowerCase().includes(q))
        );
    }, [students, search]);

    return (
        <div className="sm-page">
            <AdminSidebar showMobileBar />

            <main className="sm-main">
                <header className="sm-topbar">
                    <div>
                        <span className="sm-eyebrow">HOSTEL MANAGEMENT</span>
                        <h1>Manage Students</h1>
                        <p>View, search, register, and manage student admissions and profiles.</p>
                    </div>

                    <div className="sm-topbar-actions">
                        <button
                            type="button"
                            className="sm-btn-primary"
                            onClick={() => navigate("/admin/students/add")}
                        >
                            <StudentIcon name="plus" size={17} />
                            <span>Add Student</span>
                        </button>
                    </div>
                </header>

                <section className="sm-stats-grid" aria-label="Student statistics">
                    <div className="sm-stat-card">
                        <div className="sm-stat-icon">
                            <StudentIcon name="graduation-cap" size={22} />
                        </div>
                        <div className="sm-stat-body">
                            <strong>{loading ? "—" : stats.totalStudents}</strong>
                            <span>Total Students</span>
                        </div>
                    </div>

                    <div className="sm-stat-card">
                        <div className="sm-stat-icon">
                            <StudentIcon name="users" size={22} />
                        </div>
                        <div className="sm-stat-body">
                            <strong>{loading ? "—" : stats.activeStudents}</strong>
                            <span>Active Students</span>
                        </div>
                    </div>

                    <div className="sm-stat-card">
                        <div className="sm-stat-icon navy">
                            <StudentIcon name="school" size={22} />
                        </div>
                        <div className="sm-stat-body">
                            <strong>{loading ? "—" : stats.colleges}</strong>
                            <span>Colleges</span>
                        </div>
                    </div>
                </section>

                <div className="sm-toolbar">
                    <div className="sm-search-box">
                        <span className="sm-search-icon">
                            <StudentIcon name="search" size={18} />
                        </span>
                        <input
                            type="text"
                            className="sm-search-input"
                            placeholder="Search by student name, email, mobile, college, or course..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            aria-label="Search students"
                        />
                    </div>
                </div>

                {error && (
                    <div className="sm-alert sm-alert-error" role="alert">
                        {error}
                    </div>
                )}

                <section className="sm-card">
                    {loading ? (
                        <div className="sm-table-wrap">
                            <table className="sm-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Student</th>
                                        <th>Mobile</th>
                                        <th>College</th>
                                        <th>Course</th>
                                        <th>Hostel</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {[1, 2, 3, 4, 5].map((row) => (
                                        <tr key={row}>
                                            <td><div className="sm-skeleton-line" style={{ width: 64 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 180 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 96 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 130 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 90 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 110 }} /></td>
                                            <td><div className="sm-skeleton-line" style={{ width: 72 }} /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : filteredStudents.length === 0 ? (
                        <div className="sm-empty">
                            <div className="sm-empty-icon">
                                <StudentIcon name="graduation-cap" size={24} />
                            </div>
                            <strong>No Students Found</strong>
                            <span>
                                {search.trim()
                                    ? "No student records match your current search query."
                                    : "No students have been registered yet."}
                            </span>
                        </div>
                    ) : (
                        <div className="sm-table-wrap">
                            <table className="sm-table">
                                <thead>
                                    <tr>
                                        <th>ID</th>
                                        <th>Student</th>
                                        <th>Mobile</th>
                                        <th>College</th>
                                        <th>Course</th>
                                        <th>Hostel</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredStudents.map((student) => {
                                        const active = isStudentActive(student);
                                        return (
                                            <tr key={student.id}>
                                                <td>
                                                    <span className="sm-id-pill">
                                                        STU-{String(student.id).padStart(4, "0")}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="sm-student-cell">
                                                        <StudentAvatar
                                                            photo={student.photo}
                                                            name={student.name}
                                                            size={38}
                                                        />
                                                        <div className="sm-student-meta">
                                                            <div className="sm-student-name-row">
                                                                <strong>{student.name}</strong>
                                                                {!active && (
                                                                    <span className="sm-badge-cancelled">
                                                                        Cancelled
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <small>{student.email}</small>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td>{student.mobile || "—"}</td>
                                                <td>{student.college || "—"}</td>
                                                <td>{student.course || "—"}</td>
                                                <td>{student.hostel || "—"}</td>
                                                <td>
                                                    <div className="sm-actions-cell">
                                                        <button
                                                            type="button"
                                                            className="sm-icon-btn"
                                                            onClick={() => navigate(`/admin/students/view/${student.id}`)}
                                                            title="View Student"
                                                            aria-label={`View ${student.name}`}
                                                        >
                                                            <StudentIcon name="eye" size={16} />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="sm-icon-btn"
                                                            onClick={() => navigate(`/admin/students/edit/${student.id}`)}
                                                            title="Edit Student"
                                                            aria-label={`Edit ${student.name}`}
                                                        >
                                                            <StudentIcon name="square-pen" size={16} />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                <footer className="sm-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default ManageStudents;
