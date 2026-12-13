import { useState } from "react";
import { getStudentInitials, getStudentPhotoUrl } from "./studentCache";

export function StudentAvatar({ photo, name, size = 40, className = "" }) {
    const [failedSrc, setFailedSrc] = useState("");
    const src = getStudentPhotoUrl(photo);
    const showImg = Boolean(src) && failedSrc !== src;
    const initials = getStudentInitials(name);

    return (
        <div
            className={`sm-avatar ${className}`.trim()}
            style={{ width: size, height: size, minWidth: size, minHeight: size }}
            aria-hidden="true"
        >
            {showImg ? (
                <img
                    src={src}
                    alt=""
                    width={size}
                    height={size}
                    loading="lazy"
                    decoding="async"
                    onError={() => setFailedSrc(src)}
                />
            ) : (
                <span
                    className="sm-avatar-initials"
                    style={{ fontSize: Math.max(12, Math.round(size * 0.34)) }}
                >
                    {initials}
                </span>
            )}
        </div>
    );
}

export function StudentIcon({ name, size = 18 }) {
    const props = {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.9",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    switch (name) {
        case "graduation-cap":
            return (
                <svg {...props}>
                    <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
                    <path d="M6 12v5c3 3 9 3 12 0v-5" />
                </svg>
            );
        case "users":
            return (
                <svg {...props}>
                    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                    <circle cx="9" cy="7" r="4" />
                    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
            );
        case "school":
            return (
                <svg {...props}>
                    <path d="M14 22v-4a2 2 0 1 0-4 0v4" />
                    <path d="m18 10 4 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-8l4-2" />
                    <path d="M18 5v17" />
                    <path d="m4 6 8-4 8 4" />
                    <path d="M6 5v17" />
                    <circle cx="12" cy="9" r="2" />
                </svg>
            );
        case "search":
            return (
                <svg {...props}>
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.3-4.3" />
                </svg>
            );
        case "plus":
            return (
                <svg {...props}>
                    <path d="M5 12h14" />
                    <path d="M12 5v14" />
                </svg>
            );
        case "eye":
            return (
                <svg {...props}>
                    <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                    <circle cx="12" cy="12" r="3" />
                </svg>
            );
        case "square-pen":
            return (
                <svg {...props}>
                    <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />
                </svg>
            );
        case "camera":
            return (
                <svg {...props}>
                    <path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" />
                    <circle cx="12" cy="13" r="3.5" />
                </svg>
            );
        case "upload":
            return (
                <svg {...props}>
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1="12" y1="3" x2="12" y2="15" />
                </svg>
            );
        case "arrow-left":
            return (
                <svg {...props}>
                    <path d="m12 19-7-7 7-7" />
                    <path d="M19 12H5" />
                </svg>
            );
        case "user":
            return (
                <svg {...props}>
                    <circle cx="12" cy="8" r="4" />
                    <path d="M5 20a7 7 0 0 1 14 0" />
                </svg>
            );
        case "lock":
            return (
                <svg {...props}>
                    <rect x="3" y="11" width="18" height="11" rx="2" />
                    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
            );
        default:
            return (
                <svg {...props}>
                    <circle cx="12" cy="12" r="9" />
                </svg>
            );
    }
}
