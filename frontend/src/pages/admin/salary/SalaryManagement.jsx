import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import { useToast } from "../../components/common/ToastContext";
import { formatStaffRoleDisplay } from "../../components/cricketPortalUtils";
import "./SalaryManagement.css";

const API_URL = API_ORIGIN;

const TABS = [
    { key: "staff", label: "Staff Salary", path: "/admin/salary/staff", icon: "users" },
    { key: "rector", label: "Rector Salary", path: "/admin/salary/rector", icon: "user-check" },
    { key: "pending", label: "Pending Salary", path: "/admin/salary/pending", icon: "clock" },
    { key: "history", label: "Payment History", path: "/admin/salary/history", icon: "history" },
    { key: "slips", label: "Salary Slips", path: "/admin/salary/slips", icon: "file-text" }
];

const MODE_META = {
    staff: {
        title: "Staff Salary",
        subtitle: "Manage monthly staff salaries and payment status."
    },
    rector: {
        title: "Rector Salary",
        subtitle: "Manage monthly rector salaries and payment status."
    },
    pending: {
        title: "Pending Salary",
        subtitle: "Review and process pending staff and rector salary payments."
    },
    history: {
        title: "Payment History",
        subtitle: "View completed simulated salary payments and transaction references."
    },
    slips: {
        title: "Salary Slips",
        subtitle: "View and download official monthly salary receipts."
    }
};

function getModeFromPath(pathname) {
    if (pathname.includes("/salary/rector")) return "rector";
    if (pathname.includes("/salary/pending")) return "pending";
    if (pathname.includes("/salary/history")) return "history";
    if (pathname.includes("/salary/slips")) return "slips";
    return "staff";
}

function getEndpointForMode(mode) {
    switch (mode) {
        case "rector":
            return `${API_URL}/api/admin/salary/rector`;
        case "pending":
            return `${API_URL}/api/admin/salary/pending`;
        case "history":
        case "slips":
            return `${API_URL}/api/admin/salary/history`;
        case "staff":
        default:
            return `${API_URL}/api/admin/salary/staff`;
    }
}

function getEmployeePhotoUrl(photo, type) {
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
    if (normalized.startsWith("uploads/")) return `${API_URL}/${normalized}`;
    if (type === "rector") {
        const clean = normalized.replace(/^rectors\//, "");
        return `${API_URL}/uploads/rectors/${clean}`;
    }
    const clean = normalized.replace(/^staff\//, "");
    return `${API_URL}/uploads/staff/${clean}`;
}

function getInitials(name) {
    const clean = String(name || "").trim();
    if (!clean) return "EM";
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return clean.slice(0, 2).toUpperCase();
}

function monthName(month) {
    if (!month) return "-";
    return new Date(2026, Number(month) - 1, 1).toLocaleString("en-IN", {
        month: "long"
    });
}

function formatDate(dateVal) {
    if (!dateVal) return "-";
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}

function formatSummaryMoney(amount) {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 0
    })}`;
}

function formatMoney(amount) {
    return `₹${Number(amount || 0).toLocaleString("en-IN", {
        maximumFractionDigits: 2
    })}`;
}

function SalaryIcon({ name, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 1.9,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "users":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            );
        case "user-check":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <polyline points="16 11 18 13 22 9" />
                </svg>
            );
        case "clock":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <polyline points="12 6 12 12 16 14" />
                </svg>
            );
        case "history":
            return (
                <svg {...props}>
                    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                    <path d="M3 3v5h5" />
                    <path d="M12 7v5l4 2" />
                </svg>
            );
        case "file-text":
            return (
                <svg {...props}>
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" y1="13" x2="8" y2="13" />
                    <line x1="16" y1="17" x2="8" y2="17" />
                </svg>
            );
        case "wallet":
            return (
                <svg {...props}>
                    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
                    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
                </svg>
            );
        case "check-circle":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                </svg>
            );
        case "search":
            return (
                <svg {...props}>
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
            );
        case "eye":
            return (
                <svg {...props}>
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                </svg>
            );
        case "download":
            return (
                <svg {...props}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="7 10 12 15 17 10" />
                    <line x1="12" y1="15" x2="12" y2="3" />
                </svg>
            );
        case "alert":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        case "x":
            return (
                <svg {...props}>
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
            );
        default:
            return null;
    }
}

export default function SalaryManagement() {
    const navigate = useNavigate();
    const toast = useToast();
    const location = useLocation();

    const mode = getModeFromPath(location.pathname);
    const meta = MODE_META[mode];

    const [salaries, setSalaries] = useState([]);
    const [cycleInfo, setCycleInfo] = useState(null);
    const [orphanedCount, setOrphanedCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [brokenPhotos, setBrokenPhotos] = useState({});

    // Default to previous working month in Asia/Kolkata (Jan -> Dec of year - 1)
    const nowKolkata = new Date(
        new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" })
    );
    const prevMonthNum =
        nowKolkata.getMonth() === 0 ? 12 : nowKolkata.getMonth();
    const prevYearNum =
        nowKolkata.getMonth() === 0
            ? nowKolkata.getFullYear() - 1
            : nowKolkata.getFullYear();
    const currentMonthStr = String(prevMonthNum);
    const currentYearStr = String(prevYearNum);

    const [search, setSearch] = useState("");
    const [month, setMonth] = useState(() =>
        mode === "staff" || mode === "rector" ? currentMonthStr : ""
    );
    const [year, setYear] = useState(() =>
        mode === "staff" || mode === "rector" ? currentYearStr : ""
    );
    const [statusFilter, setStatusFilter] = useState("all");

    const [selectedSalary, setSelectedSalary] = useState(null);
    const [showPayModal, setShowPayModal] = useState(false);
    const [paying, setPaying] = useState(false);
    const [checkoutState, setCheckoutState] = useState({
        status: "idle",
        message: "",
        receipt: null
    });

    const [receiptPreview, setReceiptPreview] = useState(null);
    const [loadingReceipt, setLoadingReceipt] = useState(false);
    const [downloadingId, setDownloadingId] = useState(null);
    const abortControllerRef = useRef(null);
    const requestIdRef = useRef(0);

    const loadSalaries = useCallback(async () => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
        }
        const controller = new AbortController();
        abortControllerRef.current = controller;
        const currentReqId = ++requestIdRef.current;

        try {
            setLoading(true);

            const response = await fetch(getEndpointForMode(mode), {
                headers: { Authorization: `Bearer ${token}` },
                signal: controller.signal
            });

            if (response.status === 401 || response.status === 403) {
                localStorage.removeItem("adminToken");
                localStorage.removeItem("admin");
                navigate("/admin/login", { replace: true });
                return;
            }

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Failed to load salary records."
                );
            }

            if (currentReqId !== requestIdRef.current) return;

            setSalaries(Array.isArray(data.salaries) ? data.salaries : []);
            setCycleInfo(data.cycle || null);
            setOrphanedCount(Number(data.orphanedCount || 0));
        } catch (err) {
            if (err.name === "AbortError") return;
            if (currentReqId !== requestIdRef.current) return;
            console.error("Load Salaries Error:", err);
            toast.error(err.message || "Unable to load salary records.");
        } finally {
            if (currentReqId === requestIdRef.current) {
                setLoading(false);
            }
        }
    }, [mode, navigate, toast]);

    useEffect(() => {
        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        Promise.resolve().then(() => {
            loadSalaries();
        });

        return () => {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort();
            }
        };
    }, [loadSalaries, navigate]);

    useEffect(() => {
        const handleEscape = (e) => {
            if (e.key === "Escape") {
                if (showPayModal && !paying) {
                    setShowPayModal(false);
                    setSelectedSalary(null);
                } else if (receiptPreview) {
                    setReceiptPreview(null);
                }
            }
        };
        document.addEventListener("keydown", handleEscape);
        return () => document.removeEventListener("keydown", handleEscape);
    }, [showPayModal, paying, receiptPreview]);

    const handleLogout = () => {
        localStorage.removeItem("adminToken");
        localStorage.removeItem("admin");
        navigate("/admin/login", { replace: true });
    };

    const availableYears = useMemo(() => {
        const set = new Set([new Date().getFullYear()]);
        for (const s of salaries) {
            if (s.salary_year) set.add(Number(s.salary_year));
        }
        return Array.from(set).sort((a, b) => b - a);
    }, [salaries]);

    const filteredSalaries = useMemo(() => {
        const q = search.trim().toLowerCase();

        return salaries.filter((s) => {
            const matchesSearch =
                !q ||
                String(s.person_name || "").toLowerCase().includes(q) ||
                String(s.person_code || "").toLowerCase().includes(q) ||
                String(s.person_role || "").toLowerCase().includes(q) ||
                String(s.receipt_number || "").toLowerCase().includes(q) ||
                String(s.transaction_reference || "").toLowerCase().includes(q);

            const matchesMonth =
                !month || Number(s.salary_month) === Number(month);
            const matchesYear =
                !year || Number(s.salary_year) === Number(year);

            const rowStatus =
                s.computed_status ||
                (String(s.payment_status).toLowerCase() === "paid"
                    ? "paid"
                    : Number(s.monthly_salary || 0) <= 0
                      ? "not_configured"
                      : "pending");

            const matchesStatus =
                (mode !== "staff" && mode !== "rector") ||
                statusFilter === "all" ||
                rowStatus === statusFilter;

            return matchesSearch && matchesMonth && matchesYear && matchesStatus;
        });
    }, [salaries, search, month, year, statusFilter, mode]);

    const totalAmount = useMemo(
        () =>
            filteredSalaries.reduce(
                (acc, s) =>
                    acc + Number(s.total_payable ?? s.monthly_salary ?? 0),
                0
            ),
        [filteredSalaries]
    );

    const paidAmount = useMemo(
        () =>
            filteredSalaries
                .filter(
                    (s) => String(s.payment_status).toLowerCase() === "paid"
                )
                .reduce(
                    (acc, s) =>
                        acc + Number(s.total_payable ?? s.monthly_salary ?? 0),
                    0
                ),
        [filteredSalaries]
    );

    const pendingAmount = useMemo(
        () =>
            filteredSalaries
                .filter(
                    (s) => String(s.payment_status).toLowerCase() === "pending"
                )
                .reduce(
                    (acc, s) =>
                        acc + Number(s.total_payable ?? s.monthly_salary ?? 0),
                    0
                ),
        [filteredSalaries]
    );

    const totalLateCompensation = useMemo(
        () =>
            filteredSalaries.reduce(
                (acc, s) => acc + Number(s.late_compensation || 0),
                0
            ),
        [filteredSalaries]
    );

    const hasActiveFilters = Boolean(
        search.trim() || month || year || statusFilter !== "all"
    );

    const clearFilters = () => {
        setSearch("");
        setMonth("");
        setYear("");
        setStatusFilter("all");
    };

    const loadRazorpayScript = () =>
        new Promise((resolve) => {
            if (window.Razorpay) {
                resolve(true);
                return;
            }
            const existing = document.querySelector(
                'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
            );
            if (existing) {
                existing.addEventListener("load", () => resolve(true));
                existing.addEventListener("error", () => resolve(false));
                return;
            }
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.async = true;
            script.onload = () => resolve(true);
            script.onerror = () => resolve(false);
            document.body.appendChild(script);
        });

    const openPayModal = (salary) => {
        setSelectedSalary(salary);
        setCheckoutState({ status: "idle", message: "", receipt: null });
        setShowPayModal(true);
    };

    const closePayModal = () => {
        if (paying) return;
        setShowPayModal(false);
        setSelectedSalary(null);
        setCheckoutState({ status: "idle", message: "", receipt: null });
    };

    const handleLaunchCheckout = async () => {
        if (!selectedSalary || paying) return;

        const token = localStorage.getItem("adminToken");
        if (!token) {
            navigate("/admin/login", { replace: true });
            return;
        }

        try {
            setPaying(true);
            setCheckoutState({
                status: "processing",
                message: "Initializing simulated payment checkout...",
                receipt: null
            });

            const orderResponse = await fetch(
                `${API_URL}/api/admin/salary/${selectedSalary.id}/create-order`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${token}`
                    }
                }
            );

            const orderData = await orderResponse.json();
            if (!orderResponse.ok || !orderData.success) {
                throw new Error(
                    orderData.message || "Unable to initialize salary checkout."
                );
            }

            const scriptLoaded = await loadRazorpayScript();
            if (!scriptLoaded || !window.Razorpay) {
                throw new Error(
                    "Razorpay Checkout could not be loaded. Please check your connection."
                );
            }

            let paymentCompleted = false;
            const periodLabel = `${monthName(
                selectedSalary.salary_month
            )} ${selectedSalary.salary_year}`;

            const options = {
                key: orderData.key,
                amount: orderData.order.amount,
                currency: orderData.order.currency || "INR",
                name: "Hostel Management System",
                description: `Simulated Payment — ${periodLabel} Salary`,
                order_id: orderData.order.id,
                prefill: {
                    name: selectedSalary.person_name || "",
                    email: selectedSalary.email || ""
                },
                notes: {
                    salary_id: String(selectedSalary.id),
                    employee_type:
                        selectedSalary.person_type === "rector"
                            ? "Rector"
                            : "Staff",
                    mode: "Simulated Payment"
                },
                theme: {
                    color: "#0F766E"
                },
                modal: {
                    ondismiss: () => {
                        if (!paymentCompleted) {
                            setPaying(false);
                            setCheckoutState({
                                status: "cancelled",
                                message:
                                    "Payment cancelled. Salary remains Pending.",
                                receipt: null
                            });
                        }
                    }
                },
                handler: async (response) => {
                    paymentCompleted = true;
                    try {
                        setCheckoutState({
                            status: "processing",
                            message: "Verifying simulated payment...",
                            receipt: null
                        });

                        const verifyResponse = await fetch(
                            `${API_URL}/api/admin/salary/${selectedSalary.id}/verify-payment`,
                            {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json",
                                    Authorization: `Bearer ${token}`
                                },
                                body: JSON.stringify({
                                    razorpay_order_id:
                                        response.razorpay_order_id,
                                    razorpay_payment_id:
                                        response.razorpay_payment_id,
                                    razorpay_signature:
                                        response.razorpay_signature
                                })
                            }
                        );

                        const verifyData = await verifyResponse.json();
                        if (!verifyResponse.ok || !verifyData.success) {
                            throw new Error(
                                verifyData.message ||
                                    "Payment verification failed."
                            );
                        }

                        setCheckoutState({
                            status: "success",
                            message:
                                "Simulated salary payment completed successfully.",
                            receipt: verifyData.receipt || null
                        });
                        toast.success(
                            `Salary paid successfully. Receipt ${
                                verifyData.receipt?.receipt_number || ""
                            } generated.`
                        );
                        await loadSalaries();
                    } catch (verifyErr) {
                        setCheckoutState({
                            status: "failed",
                            message:
                                verifyErr.message ||
                                "Payment verification failed. Salary remains Pending.",
                            receipt: null
                        });
                    } finally {
                        setPaying(false);
                    }
                }
            };

            const rzpCheckout = new window.Razorpay(options);
            rzpCheckout.on("payment.failed", (resp) => {
                paymentCompleted = true;
                setPaying(false);
                setCheckoutState({
                    status: "failed",
                    message:
                        resp?.error?.description ||
                        "Simulated payment failed. Salary remains Pending.",
                    receipt: null
                });
            });
            rzpCheckout.open();
        } catch (err) {
            console.error("Salary Checkout Error:", err);
            setPaying(false);
            setCheckoutState({
                status: "failed",
                message:
                    err.message || "Unable to complete salary payment checkout.",
                receipt: null
            });
        }
    };

    const handleViewReceipt = async (salaryId) => {
        const token = localStorage.getItem("adminToken");
        if (!token) return;

        try {
            setLoadingReceipt(true);
            const response = await fetch(
                `${API_URL}/api/admin/salary/${salaryId}/receipt`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );
            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(
                    data.message || "Unable to load salary receipt."
                );
            }
            setReceiptPreview(data.receipt);
        } catch (err) {
            toast.error(err.message || "Unable to load salary receipt.");
        } finally {
            setLoadingReceipt(false);
        }
    };

    const handleDownloadReceiptPdf = async (salaryId, receiptNumber) => {
        const token = localStorage.getItem("adminToken");
        if (!token || downloadingId) return;

        try {
            setDownloadingId(salaryId);
            const response = await fetch(
                `${API_URL}/api/admin/salary/${salaryId}/receipt/pdf`,
                {
                    headers: { Authorization: `Bearer ${token}` }
                }
            );
            if (!response.ok) {
                const errData = await response.json().catch(() => ({}));
                throw new Error(
                    errData.message || "Failed to download receipt PDF."
                );
            }
            const blob = await response.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `${receiptNumber || `salary-receipt-${salaryId}`}.pdf`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
        } catch (err) {
            toast.error(err.message || "Failed to download receipt PDF.");
        } finally {
            setDownloadingId(null);
        }
    };

    const renderPersonCell = (salary, { showRole = false, showType = false } = {}) => {
        const orphaned = Number(salary.is_orphaned) === 1;
        const name = orphaned
            ? `Unmapped Employee (Record #${salary.id})`
            : salary.person_name || "Unknown Employee";
        const code = orphaned
            ? "Orphaned Record"
            : salary.person_code || `ID-${salary.person_id}`;
        const photoUrl = orphaned
            ? ""
            : getEmployeePhotoUrl(salary.person_photo, salary.person_type);
        const showPhoto = Boolean(photoUrl) && !brokenPhotos[salary.id];

        return (
            <div className="salary-person">
                <div
                    className={`salary-avatar${
                        orphaned ? " is-orphaned" : ""
                    }`}
                >
                    {showPhoto ? (
                        <img
                            src={photoUrl}
                            alt={name}
                            onError={() =>
                                setBrokenPhotos((prev) => ({
                                    ...prev,
                                    [salary.id]: true
                                }))
                            }
                        />
                    ) : (
                        getInitials(orphaned ? "OR" : name)
                    )}
                </div>
                <div className="salary-person-meta">
                    <strong>{name}</strong>
                    <span>
                        {code}
                        {showRole && !orphaned && salary.person_role
                            ? ` · ${formatStaffRoleDisplay(salary.person_role)}`
                            : ""}
                        {showType
                            ? ` · ${
                                  salary.person_type === "rector"
                                      ? "Rector"
                                      : "Staff"
                              }`
                            : ""}
                    </span>
                </div>
            </div>
        );
    };

    return (
        <div className="salary-page">
            <AdminSidebar showMobileBar onLogout={handleLogout} />

            <main className="salary-main">
                <header className="salary-header">
                    <div className="salary-header-text">
                        <span className="salary-eyebrow">SALARY MANAGEMENT</span>
                        <h1>{meta.title}</h1>
                        <p>{meta.subtitle}</p>
                    </div>
                    {cycleInfo && (
                        <div className="salary-cycle-pill">
                            <SalaryIcon name="clock" size={16} />
                            <div>
                                <strong>
                                    Cycle: {cycleInfo.salaryPeriodLabel}
                                </strong>
                                <span>
                                    Payment Window:{" "}
                                    {cycleInfo.windowStartDisplay} –{" "}
                                    {cycleInfo.windowEndDisplay}
                                </span>
                            </div>
                        </div>
                    )}
                </header>

                <nav
                    className="salary-tabs"
                    aria-label="Salary Management sections"
                >
                    {TABS.map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            className={`salary-tab${
                                mode === tab.key ? " active" : ""
                            }`}
                            onClick={() => {
                                if (
                                    tab.key === "staff" ||
                                    tab.key === "rector"
                                ) {
                                    setMonth(currentMonthStr);
                                    setYear(currentYearStr);
                                } else {
                                    setMonth("");
                                    setYear("");
                                }
                                setStatusFilter("all");
                                navigate(tab.path);
                            }}
                        >
                            <SalaryIcon name={tab.icon} size={16} />
                            <span>{tab.label}</span>
                        </button>
                    ))}
                </nav>

                <section className="salary-summary">
                    <div className="salary-summary-card">
                        <div className="salary-summary-icon total">
                            <SalaryIcon name="file-text" size={20} />
                        </div>
                        <div className="salary-summary-body">
                            <small>TOTAL RECORDS</small>
                            <strong>
                                {loading ? "—" : filteredSalaries.length}
                            </strong>
                        </div>
                    </div>

                    <div className="salary-summary-card">
                        <div className="salary-summary-icon wallet">
                            <SalaryIcon name="wallet" size={20} />
                        </div>
                        <div className="salary-summary-body">
                            <small>TOTAL SALARY</small>
                            <strong>
                                {loading ? "—" : formatSummaryMoney(totalAmount)}
                            </strong>
                        </div>
                    </div>

                    <div className="salary-summary-card">
                        <div className="salary-summary-icon paid">
                            <SalaryIcon name="check-circle" size={20} />
                        </div>
                        <div className="salary-summary-body">
                            <small>PAID SALARY</small>
                            <strong>
                                {loading ? "—" : formatSummaryMoney(paidAmount)}
                            </strong>
                        </div>
                    </div>

                    <div className="salary-summary-card">
                        <div className="salary-summary-icon pending">
                            <SalaryIcon name="clock" size={20} />
                        </div>
                        <div className="salary-summary-body">
                            <small>PENDING SALARY</small>
                            <strong>
                                {loading
                                    ? "—"
                                    : formatSummaryMoney(pendingAmount)}
                            </strong>
                        </div>
                    </div>

                    <div className="salary-summary-card">
                        <div className="salary-summary-icon compensation">
                            <SalaryIcon name="alert" size={20} />
                        </div>
                        <div className="salary-summary-body">
                            <small>TOTAL LATE COMPENSATION</small>
                            <strong>
                                {loading
                                    ? "—"
                                    : formatSummaryMoney(totalLateCompensation)}
                            </strong>
                        </div>
                    </div>
                </section>

                {orphanedCount > 0 && (
                    <div className="salary-banner warning" role="status">
                        <SalaryIcon name="alert" size={18} />
                        <span>
                            Data integrity notice: {orphanedCount} salary
                            record(s) have no matching employee in Staff or
                            Rector tables and are flagged as unmapped.
                        </span>
                    </div>
                )}

                <section className="salary-toolbar">
                    <div className="salary-search">
                        <span className="salary-search-icon">
                            <SalaryIcon name="search" size={16} />
                        </span>
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder={
                                mode === "history" || mode === "slips"
                                    ? "Search employee, ID, receipt or reference..."
                                    : "Search employee name or ID..."
                            }
                        />
                    </div>

                    <select
                        className="salary-select"
                        value={month}
                        onChange={(e) => setMonth(e.target.value)}
                        aria-label="Filter by month"
                    >
                        <option value="">All Months</option>
                        {Array.from({ length: 12 }, (_, idx) => idx + 1).map(
                            (m) => (
                                <option key={m} value={m}>
                                    {monthName(m)}
                                </option>
                            )
                        )}
                    </select>

                    <select
                        className="salary-select"
                        value={year}
                        onChange={(e) => setYear(e.target.value)}
                        aria-label="Filter by year"
                    >
                        <option value="">All Years</option>
                        {availableYears.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>

                    {(mode === "staff" || mode === "rector") && (
                        <select
                            className="salary-select"
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            aria-label="Filter by payment status"
                        >
                            <option value="all">All Status</option>
                            <option value="paid">Paid</option>
                            <option value="pending">Pending</option>
                            <option value="upcoming">Upcoming</option>
                            <option value="overdue">Overdue</option>
                            <option value="not_configured">
                                Not Configured
                            </option>
                        </select>
                    )}

                    {hasActiveFilters && (
                        <button
                            type="button"
                            className="salary-clear-btn"
                            onClick={clearFilters}
                        >
                            Clear Filters
                        </button>
                    )}
                </section>

                <section className="salary-card">
                    <div className="salary-card-header">
                        <h2>
                            {mode === "staff" && "Staff Salary Directory"}
                            {mode === "rector" && "Rector Salary Directory"}
                            {mode === "pending" && "Pending Salary Directory"}
                            {mode === "history" && "Payment History"}
                            {mode === "slips" && "Salary Slips"}
                        </h2>
                        <span className="salary-count">
                            {loading
                                ? "Loading..."
                                : `${filteredSalaries.length} Records`}
                        </span>
                    </div>

                    {loading ? (
                        <div className="salary-inline-loading" role="status">
                            Loading salary records...
                        </div>
                    ) : filteredSalaries.length === 0 ? (
                        <div className="salary-empty">
                            <div className="salary-empty-icon">
                                <SalaryIcon name="wallet" size={24} />
                            </div>
                            <h3>No Salary Records</h3>
                            <p>
                                No salary records match your selected filters.
                            </p>
                        </div>
                    ) : (
                        <div className="salary-table-wrapper">
                            <table className="salary-table">
                                <thead>
                                    {mode === "staff" && (
                                        <tr>
                                            <th>Staff</th>
                                            <th>Salary Month</th>
                                            <th>Base Salary</th>
                                            <th>Overdue Days</th>
                                            <th>Late Compensation</th>
                                            <th>Total Payable</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    )}
                                    {mode === "rector" && (
                                        <tr>
                                            <th>Rector</th>
                                            <th>Salary Month</th>
                                            <th>Base Salary</th>
                                            <th>Overdue Days</th>
                                            <th>Late Compensation</th>
                                            <th>Total Payable</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    )}
                                    {mode === "pending" && (
                                        <tr>
                                            <th>Employee</th>
                                            <th>Employee Type</th>
                                            <th>Salary Month</th>
                                            <th>Base Salary</th>
                                            <th>Overdue Days</th>
                                            <th>Late Compensation</th>
                                            <th>Total Payable</th>
                                            <th>Status</th>
                                            <th>Action</th>
                                        </tr>
                                    )}
                                    {mode === "history" && (
                                        <tr>
                                            <th>Employee</th>
                                            <th>Salary Month</th>
                                            <th>Paid Amount</th>
                                            <th>Payment Date</th>
                                            <th>Payment Reference</th>
                                            <th>Action</th>
                                        </tr>
                                    )}
                                    {mode === "slips" && (
                                        <tr>
                                            <th>Employee</th>
                                            <th>Salary Month</th>
                                            <th>Receipt Number</th>
                                            <th>Paid Amount</th>
                                            <th>Action</th>
                                        </tr>
                                    )}
                                </thead>

                                <tbody>
                                    {filteredSalaries.map((salary) => {
                                        const isPaid =
                                            String(
                                                salary.payment_status
                                            ).toLowerCase() === "paid";
                                        const isOrphaned =
                                            Number(salary.is_orphaned) === 1;
                                        const periodLabel = `${monthName(
                                            salary.salary_month
                                        )} ${salary.salary_year}`;
                                        const receiptNum =
                                            salary.receipt_number ||
                                            `SAL-RCP-${salary.salary_year}-${String(
                                                salary.id
                                            ).padStart(5, "0")}`;

                                        if (mode === "history") {
                                            return (
                                                <tr key={salary.id}>
                                                    <td>
                                                        {renderPersonCell(
                                                            salary,
                                                            { showType: true }
                                                        )}
                                                    </td>
                                                    <td>{periodLabel}</td>
                                                    <td>
                                                        <strong className="salary-amount">
                                                            {formatMoney(
                                                                salary.total_payable ??
                                                                    salary.monthly_salary
                                                            )}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        {formatDate(
                                                            salary.payment_date
                                                        )}
                                                    </td>
                                                    <td>
                                                        <span className="salary-ref">
                                                            {salary.transaction_reference ||
                                                                "-"}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <div className="salary-actions">
                                                            <button
                                                                type="button"
                                                                className="salary-btn-view"
                                                                onClick={() =>
                                                                    handleViewReceipt(
                                                                        salary.id
                                                                    )
                                                                }
                                                                disabled={
                                                                    loadingReceipt
                                                                }
                                                            >
                                                                <SalaryIcon
                                                                    name="eye"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    {receiptNum}
                                                                </span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        }

                                        if (mode === "slips") {
                                            return (
                                                <tr key={salary.id}>
                                                    <td>
                                                        {renderPersonCell(
                                                            salary,
                                                            { showType: true }
                                                        )}
                                                    </td>
                                                    <td>{periodLabel}</td>
                                                    <td>
                                                        <strong className="salary-receipt-code">
                                                            {receiptNum}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <strong className="salary-amount">
                                                            {formatMoney(
                                                                salary.total_payable ??
                                                                    salary.monthly_salary
                                                            )}
                                                        </strong>
                                                    </td>
                                                    <td>
                                                        <div className="salary-actions">
                                                            <button
                                                                type="button"
                                                                className="salary-btn-view"
                                                                onClick={() =>
                                                                    handleViewReceipt(
                                                                        salary.id
                                                                    )
                                                                }
                                                                disabled={
                                                                    loadingReceipt
                                                                }
                                                            >
                                                                <SalaryIcon
                                                                    name="eye"
                                                                    size={14}
                                                                />
                                                                <span>View</span>
                                                            </button>

                                                            <button
                                                                type="button"
                                                                className="salary-btn-download"
                                                                onClick={() =>
                                                                    handleDownloadReceiptPdf(
                                                                        salary.id,
                                                                        receiptNum
                                                                    )
                                                                }
                                                                disabled={
                                                                    downloadingId ===
                                                                    salary.id
                                                                }
                                                            >
                                                                <SalaryIcon
                                                                    name="download"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    {downloadingId ===
                                                                    salary.id
                                                                        ? "..."
                                                                        : "Download"}
                                                                </span>
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        }

                                        const rowStatus =
                                            salary.computed_status ||
                                            (isPaid
                                                ? "paid"
                                                : Number(
                                                        salary.monthly_salary ||
                                                            0
                                                    ) <= 0
                                                  ? "not_configured"
                                                  : "pending");
                                        const statusLabelMap = {
                                            paid: "Paid",
                                            pending: "Pending",
                                            upcoming: "Upcoming",
                                            overdue: "Overdue",
                                            not_configured: "Not Configured"
                                        };

                                        return (
                                            <tr key={salary.id}>
                                                <td>
                                                    {renderPersonCell(salary, {
                                                        showRole:
                                                            mode === "staff"
                                                    })}
                                                </td>
                                                {mode === "pending" && (
                                                    <td>
                                                        <span className="salary-type-pill">
                                                            {salary.person_type ===
                                                            "rector"
                                                                ? "Rector"
                                                                : "Staff"}
                                                        </span>
                                                    </td>
                                                )}
                                                <td>{periodLabel}</td>
                                                <td>
                                                    {formatMoney(
                                                        salary.monthly_salary
                                                    )}
                                                </td>
                                                <td>
                                                    {Number(
                                                        salary.overdue_days || 0
                                                    ) > 0
                                                        ? `${salary.overdue_days} day(s)`
                                                        : "0"}
                                                </td>
                                                <td>
                                                    {formatMoney(
                                                        salary.late_compensation ||
                                                            0
                                                    )}
                                                </td>
                                                <td>
                                                    <strong className="salary-amount">
                                                        {formatMoney(
                                                            salary.total_payable ??
                                                                salary.monthly_salary
                                                        )}
                                                    </strong>
                                                </td>
                                                <td>
                                                    <span
                                                        className={`salary-status ${rowStatus.replace(
                                                            "_",
                                                            "-"
                                                        )}`}
                                                    >
                                                        {statusLabelMap[
                                                            rowStatus
                                                        ] || "Pending"}
                                                    </span>
                                                </td>
                                                <td>
                                                    <div className="salary-actions">
                                                        {rowStatus === "paid" ? (
                                                            <button
                                                                type="button"
                                                                className="salary-btn-view"
                                                                onClick={() =>
                                                                    handleViewReceipt(
                                                                        salary.id
                                                                    )
                                                                }
                                                                disabled={
                                                                    loadingReceipt
                                                                }
                                                            >
                                                                <SalaryIcon
                                                                    name="eye"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    View Receipt
                                                                </span>
                                                            </button>
                                                        ) : rowStatus ===
                                                          "not_configured" ? (
                                                            <button
                                                                type="button"
                                                                className="salary-btn-configure"
                                                                onClick={() =>
                                                                    navigate(
                                                                        salary.person_type ===
                                                                            "rector"
                                                                            ? `/admin/rectors/edit/${salary.person_id}`
                                                                            : `/admin/staff/edit/${salary.person_id}`
                                                                    )
                                                                }
                                                            >
                                                                <span>
                                                                    Configure
                                                                    Salary
                                                                </span>
                                                            </button>
                                                        ) : (
                                                            <button
                                                                type="button"
                                                                className="salary-btn-pay"
                                                                disabled={
                                                                    isOrphaned ||
                                                                    rowStatus ===
                                                                        "upcoming"
                                                                }
                                                                title={
                                                                    isOrphaned
                                                                        ? "Orphaned record cannot be paid"
                                                                        : rowStatus ===
                                                                            "upcoming"
                                                                          ? `Payment window opens on ${
                                                                                salary.payment_window_start_display ||
                                                                                "5th"
                                                                            }`
                                                                          : "Pay Salary"
                                                                }
                                                                onClick={() =>
                                                                    openPayModal(
                                                                        salary
                                                                    )
                                                                }
                                                            >
                                                                <SalaryIcon
                                                                    name="wallet"
                                                                    size={14}
                                                                />
                                                                <span>
                                                                    Pay Salary
                                                                </span>
                                                            </button>
                                                        )}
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
            </main>

            {showPayModal && selectedSalary && (
                <div
                    className="salary-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="pay-salary-title"
                >
                    <div className="salary-modal">
                        <div className="salary-modal-header">
                            <div className="salary-modal-title-wrap">
                                <span className="salary-modal-icon">
                                    <SalaryIcon name="wallet" size={18} />
                                </span>
                                <div>
                                    <h3 id="pay-salary-title">
                                        Hostel Management System
                                    </h3>
                                    <span className="salary-checkout-subtitle">
                                        Salary Payment Checkout
                                    </span>
                                </div>
                            </div>
                            <span className="salary-simulated-badge">
                                Simulated Payment
                            </span>
                            <button
                                type="button"
                                className="salary-modal-close"
                                onClick={closePayModal}
                                disabled={paying}
                                aria-label="Close modal"
                            >
                                <SalaryIcon name="x" size={18} />
                            </button>
                        </div>

                        <div className="salary-modal-body">
                            <div className="salary-modal-employee">
                                <div className="salary-avatar">
                                    {getInitials(selectedSalary.person_name)}
                                </div>
                                <div className="salary-modal-emp-info">
                                    <strong>
                                        {selectedSalary.person_name}
                                    </strong>
                                    <span>
                                        {selectedSalary.person_code} ·{" "}
                                        {selectedSalary.person_type === "rector"
                                            ? "Rector"
                                            : "Staff"}
                                        {selectedSalary.person_role &&
                                        selectedSalary.person_type === "staff"
                                            ? ` (${selectedSalary.person_role})`
                                            : ""}
                                    </span>
                                </div>
                                <span
                                    className={`salary-status ${
                                        checkoutState.status === "success"
                                            ? "paid"
                                            : "pending"
                                    }`}
                                >
                                    {checkoutState.status === "success"
                                        ? "Paid"
                                        : "Pending"}
                                </span>
                            </div>

                            <div className="salary-modal-summary-grid">
                                <div>
                                    <small>Employee Type</small>
                                    <strong>
                                        {selectedSalary.person_type === "rector"
                                            ? "Rector"
                                            : "Staff"}
                                    </strong>
                                </div>
                                <div>
                                    <small>Salary Period</small>
                                    <strong>
                                        {monthName(selectedSalary.salary_month)}{" "}
                                        {selectedSalary.salary_year}
                                    </strong>
                                </div>
                                <div>
                                    <small>Base Salary</small>
                                    <strong>
                                        {formatMoney(
                                            selectedSalary.monthly_salary
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Scheduled Working Days</small>
                                    <strong>
                                        {Number(selectedSalary.scheduled_working_days || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Present / Paid Leave</small>
                                    <strong>
                                        {Number(selectedSalary.present_days || 0)} / {Number(selectedSalary.paid_leave_days || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Unpaid Leave / Absent / Half-Day</small>
                                    <strong>
                                        {Number(selectedSalary.unpaid_leave_days || 0)} / {Number(selectedSalary.absent_days || 0)} / {Number(selectedSalary.half_day_deductions || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Total Attendance Deduction</small>
                                    <strong style={{ color: "#DC2626" }}>
                                        -{formatMoney(selectedSalary.attendance_deduction || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Overdue Days</small>
                                    <strong>
                                        {Number(
                                            selectedSalary.overdue_days || 0
                                        ) > 0
                                            ? `${selectedSalary.overdue_days} day(s)`
                                            : "0 days"}
                                    </strong>
                                </div>
                                <div>
                                    <small>Late Compensation (₹50/day)</small>
                                    <strong>
                                        {formatMoney(
                                            selectedSalary.late_compensation ||
                                                0
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Final Payable Salary</small>
                                    <strong className="salary-modal-amount">
                                        {formatMoney(
                                            selectedSalary.total_payable ??
                                                selectedSalary.monthly_salary
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Payment Options</small>
                                    <span>
                                        Razorpay Test (UPI, Cards, Netbanking)
                                    </span>
                                </div>
                            </div>

                            {checkoutState.status !== "idle" && (
                                <div
                                    className={`salary-checkout-status is-${checkoutState.status}`}
                                    role="status"
                                >
                                    <SalaryIcon
                                        name={
                                            checkoutState.status === "success"
                                                ? "check-circle"
                                                : checkoutState.status ===
                                                    "processing"
                                                  ? "clock"
                                                  : "alert"
                                        }
                                        size={17}
                                    />
                                    <div>
                                        <strong>{checkoutState.message}</strong>
                                        {checkoutState.receipt && (
                                            <span>
                                                Receipt:{" "}
                                                {
                                                    checkoutState.receipt
                                                        .receipt_number
                                                }{" "}
                                                · Ref:{" "}
                                                {
                                                    checkoutState.receipt
                                                        .transaction_reference
                                                }
                                            </span>
                                        )}
                                    </div>
                                </div>
                            )}

                            <div className="salary-modal-actions">
                                {checkoutState.status === "success" ? (
                                    <>
                                        <button
                                            type="button"
                                            className="salary-modal-cancel"
                                            onClick={closePayModal}
                                        >
                                            Done
                                        </button>
                                        <button
                                            type="button"
                                            className="salary-modal-confirm"
                                            onClick={() => {
                                                const idToView =
                                                    selectedSalary.id;
                                                closePayModal();
                                                handleViewReceipt(idToView);
                                            }}
                                        >
                                            View Receipt
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            className="salary-modal-cancel"
                                            onClick={closePayModal}
                                            disabled={paying}
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            className="salary-modal-confirm"
                                            onClick={handleLaunchCheckout}
                                            disabled={paying}
                                        >
                                            {paying
                                                ? "Processing..."
                                                : `Pay ${formatMoney(
                                                      selectedSalary.total_payable ??
                                                          selectedSalary.monthly_salary
                                                  )}`}
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {receiptPreview && (
                <div
                    className="salary-modal-backdrop"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="receipt-modal-title"
                >
                    <div className="salary-modal salary-receipt-modal">
                        <div className="salary-modal-header">
                            <div className="salary-modal-title-wrap">
                                <span className="salary-modal-icon">
                                    <SalaryIcon name="file-text" size={18} />
                                </span>
                                <h3 id="receipt-modal-title">Salary Receipt</h3>
                            </div>
                            <button
                                type="button"
                                className="salary-modal-close"
                                onClick={() => setReceiptPreview(null)}
                                aria-label="Close receipt preview"
                            >
                                <SalaryIcon name="x" size={18} />
                            </button>
                        </div>

                        <div className="salary-receipt-body">
                            <div className="salary-receipt-brand">
                                <div>
                                    <strong>Hostel Management System</strong>
                                    <span>Official Salary Payment Receipt</span>
                                </div>
                                <span className="salary-status paid">Paid</span>
                            </div>

                            <div className="salary-receipt-grid">
                                <div>
                                    <small>Receipt Number</small>
                                    <strong>
                                        {receiptPreview.receipt_number}
                                    </strong>
                                </div>
                                <div>
                                    <small>Salary Period</small>
                                    <strong>
                                        {receiptPreview.salary_period}
                                    </strong>
                                </div>
                                <div>
                                    <small>Employee Name</small>
                                    <strong>
                                        {receiptPreview.person_name}
                                    </strong>
                                </div>
                                <div>
                                    <small>Employee ID</small>
                                    <strong>
                                        {receiptPreview.person_code}
                                    </strong>
                                </div>
                                <div>
                                    <small>Designation / Role</small>
                                    <strong>
                                        {receiptPreview.person_role}
                                    </strong>
                                </div>
                                <div>
                                    <small>Base Monthly Salary</small>
                                    <strong>
                                        {formatMoney(
                                            receiptPreview.monthly_salary
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Scheduled / Present / Paid Leave</small>
                                    <strong>
                                        {Number(receiptPreview.scheduled_working_days || 0)} / {Number(receiptPreview.present_days || 0)} / {Number(receiptPreview.paid_leave_days || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Unpaid Leave / Absent / Half-Day</small>
                                    <strong>
                                        {Number(receiptPreview.unpaid_leave_days || 0)} / {Number(receiptPreview.absent_days || 0)} / {Number(receiptPreview.half_day_deductions || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Attendance Deduction</small>
                                    <strong style={{ color: "#DC2626" }}>
                                        -{formatMoney(receiptPreview.attendance_deduction || 0)}
                                    </strong>
                                </div>
                                <div>
                                    <small>Overdue Days</small>
                                    <strong>
                                        {Number(
                                            receiptPreview.overdue_days || 0
                                        ) > 0
                                            ? `${receiptPreview.overdue_days} day(s)`
                                            : "0 days"}
                                    </strong>
                                </div>
                                <div>
                                    <small>Late Compensation (₹50/day)</small>
                                    <strong>
                                        {formatMoney(
                                            receiptPreview.late_compensation ||
                                                0
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Final Payable Salary</small>
                                    <strong className="salary-modal-amount">
                                        {formatMoney(
                                            receiptPreview.total_payable ??
                                                receiptPreview.paid_amount
                                        )}
                                    </strong>
                                </div>
                                <div>
                                    <small>Payment Date</small>
                                    <strong>
                                        {receiptPreview.payment_date_display}
                                    </strong>
                                </div>
                                <div>
                                    <small>Payment Method</small>
                                    <strong>
                                        {receiptPreview.payment_method}
                                    </strong>
                                </div>
                                <div>
                                    <small>Payment Reference</small>
                                    <strong>
                                        {receiptPreview.transaction_reference}
                                    </strong>
                                </div>
                            </div>

                            <div className="salary-modal-actions">
                                <button
                                    type="button"
                                    className="salary-modal-cancel"
                                    onClick={() => setReceiptPreview(null)}
                                >
                                    Close
                                </button>
                                <button
                                    type="button"
                                    className="salary-modal-confirm"
                                    onClick={() =>
                                        handleDownloadReceiptPdf(
                                            receiptPreview.id,
                                            receiptPreview.receipt_number
                                        )
                                    }
                                    disabled={
                                        downloadingId === receiptPreview.id
                                    }
                                >
                                    {downloadingId === receiptPreview.id
                                        ? "Downloading..."
                                        : "Download PDF"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
