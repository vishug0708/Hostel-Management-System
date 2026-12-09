import { useCallback } from "react";
import { useParams } from "react-router-dom";
import RecipientAnnouncementDetail from "../../components/announcements/RecipientAnnouncementDetail";
import StaffAnnouncementShell from "./StaffAnnouncementShell";
import "./ViewAnnouncement.css";

function StaffViewAnnouncement() {
    const { id } = useParams();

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
            <RecipientAnnouncementDetail
                role="staff"
                announcementId={id}
                apiBasePath="/api/staff/announcements"
                backRoute="/staff/announcements"
                loginRoute="/staff/login"
                getToken={getToken}
                clearAuth={clearAuth}
            />
        </StaffAnnouncementShell>
    );
}

export default StaffViewAnnouncement;
