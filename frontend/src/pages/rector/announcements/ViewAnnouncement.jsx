import { useCallback } from "react";
import { useParams } from "react-router-dom";
import RecipientAnnouncementDetail from "../../components/announcements/RecipientAnnouncementDetail";
import RectorAnnouncementShell from "./RectorAnnouncementShell";
import "./ViewAnnouncement.css";

function RectorViewAnnouncement() {
    const { id } = useParams();

    const getToken = useCallback(
        () => localStorage.getItem("rectorToken") || localStorage.getItem("token"),
        []
    );

    const clearAuth = useCallback(() => {
        localStorage.removeItem("rectorToken");
        localStorage.removeItem("token");
        localStorage.removeItem("rector");
    }, []);

    return (
        <RectorAnnouncementShell>
            <RecipientAnnouncementDetail
                role="rector"
                announcementId={id}
                apiBasePath="/api/rector/announcements"
                backRoute="/rector/announcements"
                loginRoute="/rector/login"
                getToken={getToken}
                clearAuth={clearAuth}
            />
        </RectorAnnouncementShell>
    );
}

export default RectorViewAnnouncement;
