import { useParams } from "react-router-dom";
import AnnouncementForm from "./AnnouncementForm";
import "./EditAnnouncement.css";

function EditAnnouncement() {
    const { id } = useParams();
    return <AnnouncementForm mode="edit" announcementId={id} />;
}

export default EditAnnouncement;
