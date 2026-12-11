import { useCallback } from "react";
import RecipientAnnouncementBoard from "../../components/announcements/RecipientAnnouncementBoard";
import { clearStaffSession, getStaffToken } from "../../components/cricketPortalUtils";
import CricketStaffLayout from "./CricketStaffLayout";

export default function StaffCricketAnnouncements() {
    const getToken = useCallback(() => getStaffToken(), []);
    const clearAuth = useCallback(() => clearStaffSession(), []);

    return (
        <CricketStaffLayout hidePageHeader>
            <RecipientAnnouncementBoard
                role="staff"
                apiBasePath="/api/staff/announcements"
                viewRouteBase="/staff/cricket-box/announcements/view"
                loginRoute="/staff/login"
                getToken={getToken}
                clearAuth={clearAuth}
                eyebrow="STAFF NOTICE BOARD"
            />
        </CricketStaffLayout>
    );
}
