/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import "./ToastContext.css";

const ToastContext = createContext(null);

const DURATIONS = {
    success: 3000,
    error: 6000,
    warning: 4500,
    info: 4000
};

function ToastIcon({ type, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: 2,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (type) {
        case "success":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <path d="m9 12 2 2 4-4" />
                </svg>
            );
        case "error":
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
            );
        case "warning":
            return (
                <svg {...props}>
                    <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
                    <line x1="12" y1="9" x2="12" y2="13" />
                    <line x1="12" y1="17" x2="12.01" y2="17" />
                </svg>
            );
        case "info":
        default:
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                </svg>
            );
    }
}

function ToastItem({ item, onDismiss }) {
    const [exiting, setExiting] = useState(false);
    const timerRef = useRef(null);
    const remainingRef = useRef(item.duration);
    const startedAtRef = useRef(0);

    const startTimer = useCallback(() => {
        if (remainingRef.current <= 0) return;
        clearTimeout(timerRef.current);
        startedAtRef.current = Date.now();
        timerRef.current = setTimeout(() => {
            setExiting(true);
            setTimeout(() => onDismiss(item.id), 220);
        }, remainingRef.current);
    }, [item.id, onDismiss]);

    const pauseTimer = useCallback(() => {
        clearTimeout(timerRef.current);
        if (startedAtRef.current > 0) {
            const elapsed = Date.now() - startedAtRef.current;
            remainingRef.current = Math.max(0, remainingRef.current - elapsed);
            startedAtRef.current = 0;
        }
    }, []);

    useEffect(() => {
        remainingRef.current = item.duration;
        startTimer();
        return () => clearTimeout(timerRef.current);
    }, [item.duration, item.refreshKey, startTimer]);

    const handleClose = () => {
        clearTimeout(timerRef.current);
        setExiting(true);
        setTimeout(() => onDismiss(item.id), 220);
    };

    const isAssertive = item.type === "error" || item.type === "warning";

    return (
        <div
            className={`hm-toast hm-toast--${item.type}${exiting ? " is-exiting" : ""}`}
            role={isAssertive ? "alert" : "status"}
            aria-live={isAssertive ? "assertive" : "polite"}
            tabIndex={0}
            onMouseEnter={pauseTimer}
            onMouseLeave={startTimer}
            onFocus={pauseTimer}
            onBlur={startTimer}
        >
            <span className="hm-toast-icon">
                <ToastIcon type={item.type} size={18} />
            </span>
            <p className="hm-toast-message">{item.message}</p>
            <button
                type="button"
                className="hm-toast-close"
                onClick={handleClose}
                aria-label="Close notification"
            >
                <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
            </button>
        </div>
    );
}

export function ToastProvider({ children }) {
    const [toasts, setToasts] = useState([]);
    const idSeqRef = useRef(0);

    const dismiss = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const show = useCallback((type, message, customDuration) => {
        const cleanMsg = String(message || "").trim();
        if (!cleanMsg) return;

        const duration = customDuration ?? DURATIONS[type] ?? 4000;

        setToasts((prev) => {
            const existingIdx = prev.findIndex(
                (t) => t.type === type && t.message === cleanMsg
            );
            if (existingIdx !== -1) {
                const updated = [...prev];
                updated[existingIdx] = {
                    ...updated[existingIdx],
                    duration,
                    refreshKey: Date.now()
                };
                return updated;
            }
            idSeqRef.current += 1;
            return [
                ...prev.slice(-4),
                {
                    id: `toast-${idSeqRef.current}`,
                    type,
                    message: cleanMsg,
                    duration,
                    refreshKey: Date.now()
                }
            ];
        });
    }, []);

    const toastApi = useMemo(
        () => ({
            success: (msg, ms) => show("success", msg, ms),
            error: (msg, ms) => show("error", msg, ms),
            warning: (msg, ms) => show("warning", msg, ms),
            info: (msg, ms) => show("info", msg, ms),
            dismiss
        }),
        [dismiss, show]
    );

    return (
        <ToastContext.Provider value={toastApi}>
            {children}
            <div className="hm-toast-viewport" aria-label="Notifications">
                {toasts.map((item) => (
                    <ToastItem key={item.id} item={item} onDismiss={dismiss} />
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        return {
            success: () => {},
            error: () => {},
            warning: () => {},
            info: () => {},
            dismiss: () => {}
        };
    }
    return ctx;
}

export function FieldError({ message }) {
    if (!message) return null;
    return (
        <span className="hm-field-error-msg" role="alert">
            <ToastIcon type="error" size={13} />
            <span>{message}</span>
        </span>
    );
}

export function focusFirstInvalidField(errors, formEl) {
    if (!errors || typeof errors !== "object") return;
    const keys = Object.keys(errors).filter((k) => Boolean(errors[k]));
    if (!keys.length) return;
    const scope = formEl || document;
    for (const key of keys) {
        const target =
            scope.querySelector(`[name="${key}"]`) ||
            scope.querySelector(`#${CSS.escape(key)}`);
        if (target && typeof target.focus === "function") {
            target.focus();
            break;
        }
    }
}
