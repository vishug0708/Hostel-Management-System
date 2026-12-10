import { useState } from "react";
import { getVisitorInitials, resolveVisitorMediaUrl } from "./visitorPortalUtils";

function VisitorAvatar({ src, name, className = "vp-avatar", altPrefix = "Photo of" }) {
  const [failedSrc, setFailedSrc] = useState("");
  const resolved = resolveVisitorMediaUrl(src);
  const showImage = Boolean(resolved) && failedSrc !== resolved;

  return (
    <div className={className} aria-label={`${altPrefix} ${name || "Visitor"}`}>
      {showImage ? (
        <img
          src={resolved}
          alt={`${altPrefix} ${name || "Visitor"}`}
          onError={() => setFailedSrc(resolved)}
        />
      ) : (
        <span>{getVisitorInitials(name)}</span>
      )}
    </div>
  );
}

export default VisitorAvatar;
