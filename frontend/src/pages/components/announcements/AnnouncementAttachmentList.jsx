import { useEffect, useState } from "react";
import { API_URL, formatFileSize } from "./announcementHelpers";
import "./AnnouncementAttachmentList.css";

function AnnouncementAttachmentList({
    attachments = [],
    endpointPrefix,
    announcementId,
    token
}) {
    const [blobUrls, setBlobUrls] = useState({});
    const [loadingId, setLoadingId] = useState(null);
    const [downloadError, setDownloadError] = useState("");

    useEffect(() => {
        if (!attachments.length || !token || !endpointPrefix || !announcementId) {
            return undefined;
        }

        let cancelled = false;
        const createdUrls = [];

        const preloadImages = async () => {
            const imageItems = attachments.filter((att) =>
                String(att.mime_type || "").startsWith("image/")
            );

            for (const att of imageItems) {
                try {
                    const response = await fetch(
                        `${API_URL}${endpointPrefix}/${announcementId}/attachments/${att.id}`,
                        {
                            headers: { Authorization: `Bearer ${token}` }
                        }
                    );
                    if (!response.ok) continue;
                    const blob = await response.blob();
                    if (cancelled) return;
                    const url = URL.createObjectURL(blob);
                    createdUrls.push(url);
                    setBlobUrls((prev) => ({ ...prev, [att.id]: url }));
                } catch {
                    // Fallback to on-demand open button
                }
            }
        };

        preloadImages();

        return () => {
            cancelled = true;
            for (const url of createdUrls) {
                URL.revokeObjectURL(url);
            }
        };
    }, [announcementId, attachments, endpointPrefix, token]);

    const handleOpenOrDownload = async (att, download = false) => {
        if (!token) return;
        setDownloadError("");
        setLoadingId(att.id);

        try {
            let objectUrl = blobUrls[att.id];
            if (!objectUrl) {
                const response = await fetch(
                    `${API_URL}${endpointPrefix}/${announcementId}/attachments/${att.id}`,
                    {
                        headers: { Authorization: `Bearer ${token}` }
                    }
                );
                if (!response.ok) {
                    throw new Error("Unable to access attachment.");
                }
                const blob = await response.blob();
                objectUrl = URL.createObjectURL(blob);
                setBlobUrls((prev) => ({ ...prev, [att.id]: objectUrl }));
            }

            if (download) {
                const a = document.createElement("a");
                a.href = objectUrl;
                a.download = att.original_name || "attachment";
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
            } else {
                window.open(objectUrl, "_blank", "noopener,noreferrer");
            }
        } catch (err) {
            setDownloadError(err.message || "Unable to open attachment.");
        } finally {
            setLoadingId(null);
        }
    };

    if (!attachments.length) {
        return <p className="ann-att-empty">No attachments uploaded.</p>;
    }

    return (
        <div className="ann-att-wrap">
            {downloadError && (
                <div className="ann-att-error" role="alert">
                    {downloadError}
                </div>
            )}

            <div className="ann-att-grid">
                {attachments.map((att) => {
                    const isImage = String(att.mime_type || "").startsWith("image/");
                    const previewUrl = blobUrls[att.id];

                    return (
                        <div key={att.id} className="ann-att-card">
                            {isImage && previewUrl ? (
                                <div className="ann-att-thumb">
                                    <img src={previewUrl} alt={att.original_name} />
                                </div>
                            ) : (
                                <div className="ann-att-file-icon">
                                    {isImage ? "🖼️" : "📄"}
                                </div>
                            )}

                            <div className="ann-att-meta">
                                <strong title={att.original_name}>{att.original_name}</strong>
                                <span>
                                    {isImage ? "Image" : "PDF Document"} • {formatFileSize(att.file_size)}
                                </span>
                            </div>

                            <div className="ann-att-actions">
                                <button
                                    type="button"
                                    className="ann-att-btn"
                                    onClick={() => handleOpenOrDownload(att, false)}
                                    disabled={loadingId === att.id}
                                >
                                    {loadingId === att.id ? "Opening..." : "View"}
                                </button>
                                <button
                                    type="button"
                                    className="ann-att-btn secondary"
                                    onClick={() => handleOpenOrDownload(att, true)}
                                    disabled={loadingId === att.id}
                                >
                                    Download
                                </button>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default AnnouncementAttachmentList;
