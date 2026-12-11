import { useCallback } from "react";
import { useParams } from "react-router-dom";
import RecipientAnnouncementDetail from "../../components/announcements/RecipientAnnouncementDetail";
import { clearStaffSession, getStaffToken } from "../../components/cricketPortalUtils";
import CricketStaffLayout from "./CricketStaffLayout";

export default function StaffCricketAnnouncementView() {
    const { id } = useParams();
    const getToken = useCallback(() => getStaffToken(), []);
    const clearAuth = useCallback(() => clearStaffSession(), []);

    return (
        <CricketStaffLayout hidePageHeader>
            <RecipientAnnouncementDetail
                role="staff"
                announcementId={id}
                apiBasePath="/api/staff/announcements"
                backRoute="/staff/cricket-box/announcements"
                loginRoute="/staff/login"
                getToken={getToken}
                clearAuth={clearAuth}
            />
        </CricketStaffLayout>
    );
}
