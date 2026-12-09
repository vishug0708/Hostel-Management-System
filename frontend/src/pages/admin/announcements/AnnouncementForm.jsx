import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import {
    ANNOUNCEMENT_CATEGORIES,
    ANNOUNCEMENT_PRIORITIES,
    API_URL,
    AUDIENCE_TYPES,
    formatFileSize,
    getISTDateInput,
    getISTTimeInput,
    parseJsonSafe,
    resolveProfilePhotoUrl
} from "../../components/announcements/announcementHelpers";
import "./AnnouncementForm.css";

const MAX_FILES = 5;
const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
    "application/pdf",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp"
]);

function AnnouncementForm({ mode = "create", announcementId = null }) {
    const navigate = useNavigate();
    const isEdit = mode === "edit";

    const [admin] = useState(() => {
        try {
            const saved = localStorage.getItem("admin");
            return saved ? JSON.parse(saved) : null;
        } catch {
            return null;
        }
    });
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const [loadingExisting, setLoadingExisting] = useState(isEdit);
    const [loadError, setLoadError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [formError, setFormError] = useState("");

    const [existingStatus, setExistingStatus] = useState("Draft");
    const [existingCode, setExistingCode] = useState("");

    const [title, setTitle] = useState("");
    const [category, setCategory] = useState("General");
    const [priority, setPriority] = useState("Normal");
    const [description, setDescription] = useState("");
    const [audienceType, setAudienceType] = useState("Everyone");

    const [selectedHostels, setSelectedHostels] = useState([]);
    const [selectedBlocks, setSelectedBlocks] = useState([]);
    const [selectedRoomIds, setSelectedRoomIds] = useState([]);
    const [selectedStudents, setSelectedStudents] = useState([]);

    const [targetOptions, setTargetOptions] = useState({
        hostels: [],
        blocks: [],
        rooms: [],
        students: []
    });
    const [blockHostelFilter, setBlockHostelFilter] = useState("All");
    const [roomFilterText, setRoomFilterText] = useState("");
    const [studentSearch, setStudentSearch] = useState("");

    const [publishMode, setPublishMode] = useState("publish");
    const [publishDate, setPublishDate] = useState("");
    const [publishTime, setPublishTime] = useState("09:00");
    const [expiryDate, setExpiryDate] = useState("");
    const [expiryTime, setExpiryTime] = useState("23:59");
    const [sendEmail, setSendEmail] = useState(true);

    const [existingAttachments, setExistingAttachments] = useState([]);
    const [removedAttachmentIds, setRemovedAttachmentIds] = useState([]);
    const [newFiles, setNewFiles] = useState([]);

    const [estimate, setEstimate] = useState({
        loading: false,
        totalRecipients: null,
        emailEligibleCount: null
    });

    const isPublishedLocked = isEdit && existingStatus === "Published";
    const isReadOnlyArchived = isEdit && (existingStatus === "Archived" || existingStatus === "Expired");

    // Fetch target dropdown/list options
    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const controller = new AbortController();
        const fetchTargets = async () => {
            try {
                const res = await fetch(`${API_URL}/api/admin/announcements/targets`, {
                    headers: { Authorization: `Bearer ${token}` },
                    signal: controller.signal
                });
                if (res.status === 401) {
                    localStorage.removeItem("adminToken");
                    localStorage.removeItem("admin");
                    navigate("/admin/login", { replace: true });
                    return;
                }
                const data = await parseJsonSafe(res);
                if (res.ok && data.success) {
                    setTargetOptions({
                        hostels: data.hostels || [],
                        blocks: data.blocks || [],
                        rooms: data.rooms || [],
                        students: data.students || []
                    });
                }
            } catch (err) {
                if (err.name !== "AbortError") {
                    console.error("Target options error:", err);
                }
            }
        };

        fetchTargets();
        return () => controller.abort();
    }, [navigate]);

    // Load announcement details when editing
    useEffect(() => {
        if (!isEdit || !announcementId) return;

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        const controller = new AbortController();
        const loadAnnouncement = async () => {
            setLoadingExisting(true);
            setLoadError("");
            try {
                const res = await fetch(
                    `${API_URL}/api/admin/announcements/${announcementId}`,
                    {
                        headers: { Authorization: `Bearer ${token}` },
                        signal: controller.signal
                    }
                );
                if (res.status === 401) {
                    navigate("/admin/login", { replace: true });
                    return;
                }
                const data = await parseJsonSafe(res);
                if (!res.ok || !data.success || !data.announcement) {
                    throw new Error(data.message || "Unable to load announcement details.");
                }

                const ann = data.announcement;
                setExistingStatus(ann.status || "Draft");
                setExistingCode(ann.announcement_code || "");
                setTitle(ann.title || "");
                setCategory(ann.category || "General");
                setPriority(ann.priority || "Normal");
                setDescription(ann.description || "");
                setAudienceType(ann.audience_type || "Everyone");
                setSendEmail(Boolean(ann.send_email));

                setSelectedHostels(ann.targets?.hostels || []);
                setSelectedBlocks(ann.targets?.blocks || []);
                setSelectedRoomIds(ann.targets?.roomIds || []);
                setSelectedStudents(ann.targetDetails?.students || []);

                setExistingAttachments(ann.attachments || []);
                setRemovedAttachmentIds([]);

                if (ann.status === "Scheduled") {
                    setPublishMode("schedule");
                    setPublishDate(getISTDateInput(ann.publish_at));
                    setPublishTime(getISTTimeInput(ann.publish_at) || "09:00");
                } else if (ann.status === "Draft") {
                    setPublishMode("draft");
                } else {
                    setPublishMode("publish");
                }

                if (ann.expires_at) {
                    setExpiryDate(getISTDateInput(ann.expires_at));
                    setExpiryTime(getISTTimeInput(ann.expires_at) || "23:59");
                } else {
                    setExpiryDate("");
                    setExpiryTime("23:59");
                }
            } catch (err) {
                if (err.name === "AbortError") return;
                setLoadError(err.message || "Unable to load announcement.");
            } finally {
                setLoadingExisting(false);
            }
        };

        loadAnnouncement();
        return () => controller.abort();
    }, [announcementId, isEdit, navigate]);

    // Estimate eligible recipients cleanly when audience/targets change
    useEffect(() => {
        if (isPublishedLocked || isReadOnlyArchived || loadingExisting) return;

        const token = localStorage.getItem("adminToken");
        if (!token) return;

        const hasRequiredTargets =
            audienceType === "Everyone" ||
            audienceType === "All Students" ||
            audienceType === "All Rectors" ||
            audienceType === "All Staff" ||
            (audienceType === "Specific Hostel" && selectedHostels.length > 0) ||
            (audienceType === "Specific Block" && selectedBlocks.length > 0) ||
            (audienceType === "Specific Room" && selectedRoomIds.length > 0) ||
            (audienceType === "Specific Students" && selectedStudents.length > 0);

        if (!hasRequiredTargets) {
            const resetTimer = setTimeout(() => {
                setEstimate({ loading: false, totalRecipients: 0, emailEligibleCount: 0 });
            }, 0);
            return () => clearTimeout(resetTimer);
        }

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setEstimate((prev) => ({ ...prev, loading: true }));
            try {
                const res = await fetch(`${API_URL}/api/admin/announcements/estimate-recipients`, {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    },
                    signal: controller.signal,
                    body: JSON.stringify({
                        audience_type: audienceType,
                        targets: {
                            hostels: selectedHostels,
                            blocks: selectedBlocks,
                            roomIds: selectedRoomIds,
                            studentIds: selectedStudents.map((s) => s.id)
                        }
                    })
                });
                const data = await parseJsonSafe(res);
                if (res.ok && data.success) {
                    setEstimate({
                        loading: false,
                        totalRecipients: data.totalRecipients,
                        emailEligibleCount: data.emailEligibleCount
                    });
                } else {
                    setEstimate((prev) => ({ ...prev, loading: false }));
                }
            } catch (err) {
                if (err.name !== "AbortError") {
                    setEstimate((prev) => ({ ...prev, loading: false }));
                }
            }
        }, 220);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [
        audienceType,
        isPublishedLocked,
        isReadOnlyArchived,
        loadingExisting,
        selectedBlocks,
        selectedHostels,
        selectedRoomIds,
        selectedStudents
    ]);

    // Cleanup object URLs on unmount
    useEffect(() => {
        return () => {
            for (const item of newFiles) {
                if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
            }
        };
    }, [newFiles]);

    const filteredBlocks = useMemo(() => {
        if (blockHostelFilter === "All") return targetOptions.blocks;
        return targetOptions.blocks.filter(
            (b) => b.hostel_name === blockHostelFilter
        );
    }, [blockHostelFilter, targetOptions.blocks]);

    const filteredRooms = useMemo(() => {
        const q = roomFilterText.trim().toLowerCase();
        if (!q) return targetOptions.rooms;
        return targetOptions.rooms.filter((r) =>
            `${r.hostel} ${r.block} ${r.room_no}`.toLowerCase().includes(q)
        );
    }, [roomFilterText, targetOptions.rooms]);

    const filteredStudents = useMemo(() => {
        const q = studentSearch.trim().toLowerCase();
        const selectedIds = new Set(selectedStudents.map((s) => Number(s.id)));
        return targetOptions.students.filter((s) => {
            if (selectedIds.has(Number(s.id))) return false;
            if (!q) return true;
            return (
                String(s.name || "").toLowerCase().includes(q) ||
                String(s.id).includes(q) ||
                String(s.email || "").toLowerCase().includes(q) ||
                String(s.mobile || "").toLowerCase().includes(q)
            );
        });
    }, [selectedStudents, studentSearch, targetOptions.students]);

    const toggleHostel = (hostel) => {
        setSelectedHostels((prev) =>
            prev.includes(hostel) ? prev.filter((h) => h !== hostel) : [...prev, hostel]
        );
    };

    const toggleBlock = (blk) => {
        const key = `${blk.hostel_name}::${blk.block_name}`;
        setSelectedBlocks((prev) => {
            const exists = prev.some(
                (item) => `${item.hostel_name}::${item.block_name}` === key
            );
            if (exists) {
                return prev.filter(
                    (item) => `${item.hostel_name}::${item.block_name}` !== key
                );
            }
            return [...prev, blk];
        });
    };

    const toggleRoom = (roomId) => {
        const numId = Number(roomId);
        setSelectedRoomIds((prev) =>
            prev.includes(numId) ? prev.filter((id) => id !== numId) : [...prev, numId]
        );
    };

    const addStudent = (student) => {
        setSelectedStudents((prev) => {
            if (prev.some((s) => Number(s.id) === Number(student.id))) return prev;
            return [...prev, student];
        });
    };

    const removeStudent = (studentId) => {
        setSelectedStudents((prev) => prev.filter((s) => Number(s.id) !== Number(studentId)));
    };

    const handleFileSelect = (e) => {
        const chosen = Array.from(e.target.files || []);
        e.target.value = "";
        if (!chosen.length) return;

        const keptExistingCount = existingAttachments.filter(
            (a) => !removedAttachmentIds.includes(a.id)
        ).length;

        if (keptExistingCount + newFiles.length + chosen.length > MAX_FILES) {
            setFormError(`Maximum ${MAX_FILES} attachments allowed per announcement.`);
            return;
        }

        const accepted = [];
        for (const file of chosen) {
            const mime = String(file.type || "").toLowerCase();
            if (!ALLOWED_MIME.has(mime)) {
                setFormError(`"${file.name}" is unsupported. Only PDF, JPG, JPEG, PNG, and WEBP are allowed.`);
                return;
            }
            if (file.size > MAX_SIZE_BYTES) {
                setFormError(`"${file.name}" exceeds the 5 MB file limit.`);
                return;
            }
            const previewUrl = mime.startsWith("image/") ? URL.createObjectURL(file) : "";
            accepted.push({
                key: `${file.name}-${file.size}-${Date.now()}-${Math.random()}`,
                file,
                previewUrl
            });
        }

        setFormError("");
        setNewFiles((prev) => [...prev, ...accepted]);
    };

    const removeNewFile = (key) => {
        setNewFiles((prev) => {
            const target = prev.find((f) => f.key === key);
            if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
            return prev.filter((f) => f.key !== key);
        });
    };

    const toggleRemoveExistingAttachment = (attId) => {
        setRemovedAttachmentIds((prev) =>
            prev.includes(attId) ? prev.filter((id) => id !== attId) : [...prev, attId]
        );
    };

    const submitAnnouncement = async (requestedAction) => {
        if (submitting) return;
        setFormError("");

        const cleanTitle = title.trim();
        const cleanDesc = description.trim();
        if (!cleanTitle) {
            setFormError("Announcement title is required.");
            return;
        }
        if (!cleanDesc) {
            setFormError("Announcement description is required.");
            return;
        }

        if (!isPublishedLocked) {
            if (audienceType === "Specific Hostel" && selectedHostels.length === 0) {
                setFormError("Please select at least one hostel.");
                return;
            }
            if (audienceType === "Specific Block" && selectedBlocks.length === 0) {
                setFormError("Please select at least one block.");
                return;
            }
            if (audienceType === "Specific Room" && selectedRoomIds.length === 0) {
                setFormError("Please select at least one room.");
                return;
            }
            if (audienceType === "Specific Students" && selectedStudents.length === 0) {
                setFormError("Please select at least one student.");
                return;
            }
            if (requestedAction === "schedule") {
                if (!publishDate || !publishTime) {
                    setFormError("Publish date and time are required for scheduled announcements.");
                    return;
                }
                const scheduledDt = new Date(`${publishDate}T${publishTime}:00+05:30`);
                if (Number.isNaN(scheduledDt.getTime()) || scheduledDt <= new Date()) {
                    setFormError("Scheduled publish date and time must be in the future (IST).");
                    return;
                }
            }
        }

        if (expiryDate) {
            const expDt = new Date(`${expiryDate}T${expiryTime || "23:59"}:00+05:30`);
            const refDt =
                !isPublishedLocked && requestedAction === "schedule" && publishDate
                    ? new Date(`${publishDate}T${publishTime}:00+05:30`)
                    : new Date();
            if (Number.isNaN(expDt.getTime()) || expDt <= refDt) {
                setFormError("Expiry date and time must be after the publish time.");
                return;
            }
        }

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        setSubmitting(true);
        try {
            const body = new FormData();
            body.append("title", cleanTitle);
            body.append("category", category);
            body.append("priority", priority);
            body.append("description", cleanDesc);
            body.append("action", requestedAction);

            if (!isPublishedLocked) {
                body.append("audience_type", audienceType);
                body.append(
                    "targets",
                    JSON.stringify({
                        hostels: selectedHostels,
                        blocks: selectedBlocks,
                        roomIds: selectedRoomIds,
                        studentIds: selectedStudents.map((s) => s.id)
                    })
                );
                body.append("send_email", sendEmail ? "1" : "0");
                if (requestedAction === "schedule") {
                    body.append("publish_date", publishDate);
                    body.append("publish_time", publishTime);
                }
            }

            if (expiryDate) {
                body.append("expiry_date", expiryDate);
                body.append("expiry_time", expiryTime || "23:59");
            }

            if (isEdit && removedAttachmentIds.length > 0) {
                body.append("removeAttachmentIds", JSON.stringify(removedAttachmentIds));
            }

            for (const item of newFiles) {
                body.append("attachments", item.file);
            }

            const endpoint = isEdit
                ? `${API_URL}/api/admin/announcements/${announcementId}`
                : `${API_URL}/api/admin/announcements`;

            const res = await fetch(endpoint, {
                method: isEdit ? "PUT" : "POST",
                headers: { Authorization: `Bearer ${token}` },
                body
            });

            if (res.status === 401) {
                navigate("/admin/login", { replace: true });
                return;
            }

            const data = await parseJsonSafe(res);
            if (!res.ok || !data.success) {
                throw new Error(data.message || "Failed to save announcement.");
            }

            navigate("/admin/announcements");
        } catch (err) {
            setFormError(err.message || "Unable to save announcement.");
        } finally {
            setSubmitting(false);
        }
    };

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const adminPhoto = resolveProfilePhotoUrl(admin?.photo, "admins");

    return (
        <div className="admin-ann-form-page">
            <AdminSidebar
                mobileOpen={mobileMenuOpen}
                onClose={() => setMobileMenuOpen(false)}
                onLogout={handleLogout}
            />

            <main className="admin-ann-form-main">
                {/* MOBILE HEADER */}
                <div className="admin-ann-form-mobile-header">
                    <div className="admin-ann-form-mobile-left">
                        <button
                            type="button"
                            className="admin-ann-form-hamburger"
                            onClick={() => setMobileMenuOpen(true)}
                            aria-label="Open menu"
                        >
                            ☰
                        </button>
                        <div className="admin-ann-form-mobile-brand">
                            <div className="admin-ann-form-mobile-brand-icon">🏠</div>
                            <div>
                                <strong>Hostel</strong>
                                <span>Admin Panel</span>
                            </div>
                        </div>
                    </div>
                    <button
                        type="button"
                        className="admin-ann-form-mobile-profile"
                        onClick={() => navigate("/admin/profile")}
                        aria-label="Open profile"
                    >
                        {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : "👤"}
                    </button>
                </div>

                {/* PAGE HEADER */}
                <header className="admin-ann-form-header">
                    <div>
                        <span className="admin-ann-form-eyebrow">ANNOUNCEMENT MANAGEMENT</span>
                        <h1>
                            {isEdit
                                ? `Edit Announcement${existingCode ? ` (${existingCode})` : ""}`
                                : "Create Announcement"}
                        </h1>
                        <p>
                            {isEdit
                                ? "Update notice details, schedule, or attachments."
                                : "Compose and target an official hostel announcement."}
                        </p>
                    </div>

                    <div className="admin-ann-form-header-right">
                        <button
                            type="button"
                            className="admin-ann-form-back"
                            onClick={() => navigate("/admin/announcements")}
                        >
                            ← Back to Announcements
                        </button>

                        <button
                            type="button"
                            className="admin-ann-form-profile-btn"
                            onClick={() => navigate("/admin/profile")}
                            aria-label="Open admin profile"
                        >
                            {adminPhoto ? <img src={adminPhoto} alt="Admin" /> : <span>👤</span>}
                        </button>
                    </div>
                </header>

                {loadingExisting ? (
                    <section className="admin-ann-form-state">
                        <div>⏳</div>
                        <h2>Loading Announcement...</h2>
                        <p>Fetching existing details and target configuration.</p>
                    </section>
                ) : loadError ? (
                    <section className="admin-ann-form-state">
                        <div>⚠️</div>
                        <h2>Unable to Load Announcement</h2>
                        <p>{loadError}</p>
                        <button
                            type="button"
                            className="admin-ann-form-btn primary"
                            onClick={() => navigate("/admin/announcements")}
                        >
                            Back to Announcements
                        </button>
                    </section>
                ) : (
                    <form
                        className="admin-ann-form-card"
                        onSubmit={(e) => {
                            e.preventDefault();
                            submitAnnouncement(isPublishedLocked ? "save" : publishMode);
                        }}
                    >
                        <div className="admin-ann-form-banner">
                            <div className="admin-ann-form-banner-icon">📢</div>
                            <div>
                                <h2>Official Notice Composer</h2>
                                <p>
                                    {isPublishedLocked
                                        ? "Published notices preserve recipient lists and read tracking."
                                        : "All announcement actions and schedules operate in Asia/Kolkata (IST)."}
                                </p>
                            </div>
                        </div>

                        {formError && (
                            <div className="admin-ann-form-error" role="alert">
                                <span>⚠️</span>
                                <p>{formError}</p>
                                <button type="button" onClick={() => setFormError("")}>×</button>
                            </div>
                        )}

                        {isReadOnlyArchived && (
                            <div className="admin-ann-form-notice">
                                This announcement is currently <strong>{existingStatus}</strong> and cannot be edited.
                            </div>
                        )}

                        {/* SECTION A — BASIC INFORMATION */}
                        <section className="admin-ann-form-section">
                            <h3>Section A — Basic Information</h3>
                            <div className="admin-ann-form-grid">
                                <div className="admin-ann-form-field full">
                                    <label htmlFor="ann-title">
                                        Announcement Title <span>*</span>
                                    </label>
                                    <input
                                        id="ann-title"
                                        type="text"
                                        maxLength={200}
                                        value={title}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setTitle(e.target.value)}
                                        placeholder="e.g. Semester 2 Hostel Fee Payment Schedule"
                                        required
                                    />
                                </div>

                                <div className="admin-ann-form-field">
                                    <label htmlFor="ann-category">
                                        Category <span>*</span>
                                    </label>
                                    <select
                                        id="ann-category"
                                        value={category}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setCategory(e.target.value)}
                                    >
                                        {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                                            <option key={cat} value={cat}>{cat}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="admin-ann-form-field">
                                    <label htmlFor="ann-priority">
                                        Priority <span>*</span>
                                    </label>
                                    <select
                                        id="ann-priority"
                                        value={priority}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setPriority(e.target.value)}
                                    >
                                        {ANNOUNCEMENT_PRIORITIES.map((p) => (
                                            <option key={p} value={p}>{p}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="admin-ann-form-field full">
                                    <label htmlFor="ann-description">
                                        Description <span>*</span>
                                    </label>
                                    <textarea
                                        id="ann-description"
                                        rows="5"
                                        value={description}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="Write clear instructions, dates, and details for recipients..."
                                        required
                                    />
                                </div>
                            </div>
                        </section>

                        {/* SECTION B — TARGET AUDIENCE */}
                        <section className="admin-ann-form-section">
                            <div className="admin-ann-form-section-head">
                                <h3>Section B — Target Audience</h3>
                                {!isPublishedLocked && (
                                    <span className="admin-ann-form-estimate">
                                        {estimate.loading
                                            ? "Calculating recipients..."
                                            : `Estimated Recipients: ${estimate.totalRecipients ?? "—"}`}
                                    </span>
                                )}
                            </div>

                            {isPublishedLocked ? (
                                <div className="admin-ann-form-notice">
                                    Target audience is locked as <strong>{audienceType}</strong> so existing recipient snapshots and read tracking remain intact.
                                </div>
                            ) : (
                                <>
                                    <div className="admin-ann-audience-grid">
                                        {AUDIENCE_TYPES.map((type) => (
                                            <label
                                                key={type}
                                                className={`admin-ann-audience-chip ${audienceType === type ? "selected" : ""}`}
                                            >
                                                <input
                                                    type="radio"
                                                    name="audience_type"
                                                    value={type}
                                                    checked={audienceType === type}
                                                    disabled={isReadOnlyArchived}
                                                    onChange={() => setAudienceType(type)}
                                                />
                                                <span>{type}</span>
                                            </label>
                                        ))}
                                    </div>

                                    {audienceType === "Specific Hostel" && (
                                        <div className="admin-ann-target-box">
                                            <p className="admin-ann-target-label">Select Hostel(s)</p>
                                            {targetOptions.hostels.length === 0 ? (
                                                <p className="admin-ann-target-empty">No hostels found in database.</p>
                                            ) : (
                                                <div className="admin-ann-check-grid">
                                                    {targetOptions.hostels.map((h) => (
                                                        <label key={h} className="admin-ann-check-item">
                                                            <input
                                                                type="checkbox"
                                                                checked={selectedHostels.includes(h)}
                                                                onChange={() => toggleHostel(h)}
                                                            />
                                                            <span>{h}</span>
                                                        </label>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    {audienceType === "Specific Block" && (
                                        <div className="admin-ann-target-box">
                                            <div className="admin-ann-target-toolbar">
                                                <p className="admin-ann-target-label">Select Block(s)</p>
                                                <select
                                                    value={blockHostelFilter}
                                                    onChange={(e) => setBlockHostelFilter(e.target.value)}
                                                    aria-label="Filter blocks by hostel"
                                                >
                                                    <option value="All">All Hostels</option>
                                                    {targetOptions.hostels.map((h) => (
                                                        <option key={h} value={h}>{h}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <div className="admin-ann-check-grid">
                                                {filteredBlocks.map((blk) => {
                                                    const key = `${blk.hostel_name}::${blk.block_name}`;
                                                    const checked = selectedBlocks.some(
                                                        (b) => `${b.hostel_name}::${b.block_name}` === key
                                                    );
                                                    return (
                                                        <label key={key} className="admin-ann-check-item">
                                                            <input
                                                                type="checkbox"
                                                                checked={checked}
                                                                onChange={() => toggleBlock(blk)}
                                                            />
                                                            <span>
                                                                Block {blk.block_name}
                                                                {blk.hostel_name ? ` (${blk.hostel_name})` : ""}
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    )}

                                    {audienceType === "Specific Room" && (
                                        <div className="admin-ann-target-box">
                                            <div className="admin-ann-target-toolbar">
                                                <p className="admin-ann-target-label">Select Room(s)</p>
                                                <input
                                                    type="text"
                                                    value={roomFilterText}
                                                    onChange={(e) => setRoomFilterText(e.target.value)}
                                                    placeholder="Filter by room number, block, or hostel..."
                                                />
                                            </div>
                                            <div className="admin-ann-check-grid rooms">
                                                {filteredRooms.map((room) => (
                                                    <label key={room.id} className="admin-ann-check-item">
                                                        <input
                                                            type="checkbox"
                                                            checked={selectedRoomIds.includes(room.id)}
                                                            onChange={() => toggleRoom(room.id)}
                                                        />
                                                        <span>
                                                            {room.block ? `Block ${room.block} • ` : ""}
                                                            Room {room.room_no} ({room.hostel})
                                                        </span>
                                                    </label>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {audienceType === "Specific Students" && (
                                        <div className="admin-ann-target-box">
                                            <div className="admin-ann-target-toolbar">
                                                <p className="admin-ann-target-label">
                                                    Select Students ({selectedStudents.length} selected)
                                                </p>
                                                <input
                                                    type="text"
                                                    value={studentSearch}
                                                    onChange={(e) => setStudentSearch(e.target.value)}
                                                    placeholder="Search student by name, ID, email, or mobile..."
                                                />
                                            </div>

                                            {selectedStudents.length > 0 && (
                                                <div className="admin-ann-selected-chips">
                                                    {selectedStudents.map((stu) => (
                                                        <span key={stu.id} className="admin-ann-student-chip">
                                                            {stu.name} (#{stu.id})
                                                            <button
                                                                type="button"
                                                                onClick={() => removeStudent(stu.id)}
                                                                aria-label={`Remove ${stu.name}`}
                                                            >
                                                                ×
                                                            </button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="admin-ann-student-results">
                                                {filteredStudents.slice(0, 40).map((stu) => (
                                                    <button
                                                        key={stu.id}
                                                        type="button"
                                                        className="admin-ann-student-option"
                                                        onClick={() => addStudent(stu)}
                                                    >
                                                        <div>
                                                            <strong>{stu.name} (#{stu.id})</strong>
                                                            <span>
                                                                {stu.email || stu.mobile || "No contact"}
                                                                {stu.room_no ? ` • Room ${stu.room_no}` : ""}
                                                            </span>
                                                        </div>
                                                        <em>+ Add</em>
                                                    </button>
                                                ))}
                                                {filteredStudents.length === 0 && (
                                                    <p className="admin-ann-target-empty">
                                                        No matching students available to add.
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </section>

                        {/* SECTION C — ATTACHMENTS */}
                        <section className="admin-ann-form-section">
                            <h3>Section C — Attachments (Optional)</h3>
                            <p className="admin-ann-form-help">
                                Supported: PDF, JPG, JPEG, PNG, WEBP. Maximum 5 files, 5 MB each. Stored privately with authenticated download access.
                            </p>

                            {!isReadOnlyArchived && (
                                <label className="admin-ann-upload-drop">
                                    <input
                                        type="file"
                                        multiple
                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                        onChange={handleFileSelect}
                                    />
                                    <span>📎 Choose Attachment Files</span>
                                </label>
                            )}

                            {existingAttachments.length > 0 && (
                                <div className="admin-ann-att-list">
                                    {existingAttachments.map((att) => {
                                        const markedRemoved = removedAttachmentIds.includes(att.id);
                                        return (
                                            <div
                                                key={att.id}
                                                className={`admin-ann-att-item ${markedRemoved ? "removed" : ""}`}
                                            >
                                                <div>
                                                    <strong>{att.original_name}</strong>
                                                    <span>Existing • {formatFileSize(att.file_size)}</span>
                                                </div>
                                                {!isReadOnlyArchived && (
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleRemoveExistingAttachment(att.id)}
                                                    >
                                                        {markedRemoved ? "Undo Remove" : "Remove"}
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}

                            {newFiles.length > 0 && (
                                <div className="admin-ann-att-list">
                                    {newFiles.map((item) => (
                                        <div key={item.key} className="admin-ann-att-item">
                                            <div className="admin-ann-att-preview-row">
                                                {item.previewUrl ? (
                                                    <img src={item.previewUrl} alt={item.file.name} />
                                                ) : (
                                                    <span className="admin-ann-att-pdf-badge">📄</span>
                                                )}
                                                <div>
                                                    <strong>{item.file.name}</strong>
                                                    <span>New Upload • {formatFileSize(item.file.size)}</span>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => removeNewFile(item.key)}
                                            >
                                                Remove
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* SECTION D — PUBLISHING OPTIONS */}
                        <section className="admin-ann-form-section">
                            <h3>Section D — Publishing Options (Asia/Kolkata IST)</h3>

                            {!isPublishedLocked && !isReadOnlyArchived && (
                                <div className="admin-ann-publish-options">
                                    <label className={publishMode === "publish" ? "selected" : ""}>
                                        <input
                                            type="radio"
                                            name="publishMode"
                                            checked={publishMode === "publish"}
                                            onChange={() => setPublishMode("publish")}
                                        />
                                        <div>
                                            <strong>Publish Now</strong>
                                            <small>Make visible immediately to targeted recipients.</small>
                                        </div>
                                    </label>

                                    <label className={publishMode === "schedule" ? "selected" : ""}>
                                        <input
                                            type="radio"
                                            name="publishMode"
                                            checked={publishMode === "schedule"}
                                            onChange={() => setPublishMode("schedule")}
                                        />
                                        <div>
                                            <strong>Schedule Publication</strong>
                                            <small>Automatically publish at the chosen IST date & time.</small>
                                        </div>
                                    </label>

                                    <label className={publishMode === "draft" ? "selected" : ""}>
                                        <input
                                            type="radio"
                                            name="publishMode"
                                            checked={publishMode === "draft"}
                                            onChange={() => setPublishMode("draft")}
                                        />
                                        <div>
                                            <strong>Save as Draft</strong>
                                            <small>Keep private to Admin without notifying recipients.</small>
                                        </div>
                                    </label>
                                </div>
                            )}

                            {!isPublishedLocked && publishMode === "schedule" && (
                                <div className="admin-ann-form-grid spaced">
                                    <div className="admin-ann-form-field">
                                        <label htmlFor="ann-pub-date">
                                            Publish Date (IST) <span>*</span>
                                        </label>
                                        <input
                                            id="ann-pub-date"
                                            type="date"
                                            value={publishDate}
                                            onChange={(e) => setPublishDate(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="admin-ann-form-field">
                                        <label htmlFor="ann-pub-time">
                                            Publish Time (IST) <span>*</span>
                                        </label>
                                        <input
                                            id="ann-pub-time"
                                            type="time"
                                            value={publishTime}
                                            onChange={(e) => setPublishTime(e.target.value)}
                                            required
                                        />
                                    </div>
                                </div>
                            )}

                            <div className="admin-ann-form-grid spaced">
                                <div className="admin-ann-form-field">
                                    <label htmlFor="ann-exp-date">Expiry Date (Optional, IST)</label>
                                    <input
                                        id="ann-exp-date"
                                        type="date"
                                        value={expiryDate}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setExpiryDate(e.target.value)}
                                    />
                                </div>
                                <div className="admin-ann-form-field">
                                    <label htmlFor="ann-exp-time">Expiry Time (IST)</label>
                                    <input
                                        id="ann-exp-time"
                                        type="time"
                                        value={expiryTime}
                                        disabled={isReadOnlyArchived || !expiryDate}
                                        onChange={(e) => setExpiryTime(e.target.value)}
                                    />
                                </div>
                            </div>
                        </section>

                        {/* SECTION E — EMAIL NOTIFICATION */}
                        <section className="admin-ann-form-section">
                            <h3>Section E — Email Notification</h3>
                            {isPublishedLocked ? (
                                <p className="admin-ann-form-help">
                                    Editing a published announcement will not resend emails to existing recipients.
                                </p>
                            ) : (
                                <label className="admin-ann-email-toggle">
                                    <input
                                        type="checkbox"
                                        checked={sendEmail}
                                        disabled={isReadOnlyArchived}
                                        onChange={(e) => setSendEmail(e.target.checked)}
                                    />
                                    <div>
                                        <strong>Send announcement to recipients by email</strong>
                                        <small>
                                            {publishMode === "draft"
                                                ? "No emails are sent while saving as Draft."
                                                : publishMode === "schedule"
                                                    ? `Emails will queue automatically when published (${estimate.emailEligibleCount ?? "—"} valid recipient email(s)).`
                                                    : `Estimated email recipients: ${estimate.emailEligibleCount ?? "—"} valid email address(es).`}
                                        </small>
                                    </div>
                                </label>
                            )}
                        </section>

                        {/* SECTION F — FORM ACTIONS */}
                        <div className="admin-ann-form-actions">
                            <button
                                type="button"
                                className="admin-ann-form-btn cancel"
                                disabled={submitting}
                                onClick={() => navigate("/admin/announcements")}
                            >
                                Cancel
                            </button>

                            {!isPublishedLocked && !isReadOnlyArchived && (
                                <button
                                    type="button"
                                    className="admin-ann-form-btn secondary"
                                    disabled={submitting}
                                    onClick={() => submitAnnouncement("draft")}
                                >
                                    Save as Draft
                                </button>
                            )}

                            {!isReadOnlyArchived && (
                                <button
                                    type="submit"
                                    className="admin-ann-form-btn primary"
                                    disabled={submitting}
                                >
                                    {submitting
                                        ? "Saving..."
                                        : isPublishedLocked
                                            ? "Save Changes"
                                            : publishMode === "schedule"
                                                ? "Schedule Announcement"
                                                : publishMode === "draft"
                                                    ? "Save Draft"
                                                    : "Publish Announcement"}
                                </button>
                            )}
                        </div>
                    </form>
                )}

                <footer className="admin-ann-form-footer">
                    <span>© {new Date().getFullYear()} Hostel Management System</span>
                    <span>Admin Panel</span>
                </footer>
            </main>
        </div>
    );
}

export default AnnouncementForm;
