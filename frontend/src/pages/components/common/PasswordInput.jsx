import { useState } from "react";
import "./PasswordInput.css";

function EyeIcon({ visible }) {
    const props = {
        width: 20,
        height: 20,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth: "1.8",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true"
    };

    if (visible) {
        return (
            <svg {...props}>
                <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                <circle cx="12" cy="12" r="3" />
            </svg>
        );
    }

    return (
        <svg {...props}>
            <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49" />
            <path d="M14.084 14.158a3 3 0 0 1-4.242-4.242" />
            <path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143" />
            <path d="m2 2 20 20" />
        </svg>
    );
}

function PasswordInput({
    wrapperClassName = "",
    className = "",
    disabled = false,
    ...inputProps
}) {
    const [visible, setVisible] = useState(false);

    return (
        <div className={`shared-password-wrapper ${wrapperClassName}`.trim()}>
            <input
                {...inputProps}
                type={visible ? "text" : "password"}
                disabled={disabled}
                className={`shared-password-input ${className}`.trim()}
            />
            <button
                type="button"
                className="shared-password-toggle"
                onClick={() => setVisible((prev) => !prev)}
                disabled={disabled}
                aria-label={visible ? "Hide Password" : "Show Password"}
                title={visible ? "Hide Password" : "Show Password"}
            >
                <EyeIcon visible={visible} />
            </button>
        </div>
    );
}

export default PasswordInput;
