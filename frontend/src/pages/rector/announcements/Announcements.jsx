import { useCallback } from "react";
import RecipientAnnouncementBoard from "../../components/announcements/RecipientAnnouncementBoard";
import RectorAnnouncementShell from "./RectorAnnouncementShell";

function RectorAnnouncements() {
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
            <RecipientAnnouncementBoard
                role="rector"
                apiBasePath="/api/rector/announcements"
                viewRouteBase="/rector/announcements/view"
                loginRoute="/rector/login"
                getToken={getToken}
                clearAuth={clearAuth}
                eyebrow="RECTOR NOTICE BOARD"
            />
        </RectorAnnouncementShell>
    );
}

export default RectorAnnouncements;
