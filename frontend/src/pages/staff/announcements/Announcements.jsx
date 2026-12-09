import { useCallback } from "react";
import RecipientAnnouncementBoard from "../../components/announcements/RecipientAnnouncementBoard";
import StaffAnnouncementShell from "./StaffAnnouncementShell";

function StaffAnnouncements() {
    const getToken = useCallback(
        () => sessionStorage.getItem("staffToken") || localStorage.getItem("staffToken"),
        []
    );

    const clearAuth = useCallback(() => {
        ["staffToken", "staff", "staffPhoto", "currentStaffId"].forEach((k) => {
            sessionStorage.removeItem(k);
            localStorage.removeItem(k);
        });
    }, []);

    return (
        <StaffAnnouncementShell>
            <RecipientAnnouncementBoard
                role="staff"
                apiBasePath="/api/staff/announcements"
                viewRouteBase="/staff/announcements/view"
                loginRoute="/staff/login"
                getToken={getToken}
                clearAuth={clearAuth}
                eyebrow="STAFF NOTICE BOARD"
            />
        </StaffAnnouncementShell>
    );
}

export default StaffAnnouncements;
