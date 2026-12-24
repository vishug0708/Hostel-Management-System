import { API_ORIGIN } from "../../../services/environment.js"
import { useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  getStudentToken,
  isStudentPortalRestrictedLocal,
  syncStudentPortalFlags,
  triggerStudentDeactivatedLogout
} from "./studentPortalUtils";

const API_URL = API_ORIGIN;

const StudentPortalGuard = ({ children, allowWhenRestricted = false }) => {
  const navigate = useNavigate();
  const token = getStudentToken();
  const [restricted, setRestricted] = useState(() => isStudentPortalRestrictedLocal());

  useEffect(() => {
    if (!token) return;
    let active = true;

    const verifyPortalState = async () => {
      try {
        const res = await fetch(`${API_URL}/api/student/hostel-cancellation/portal-state`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (res.status === 401 || data?.code === "ACCOUNT_DEACTIVATED") {
          triggerStudentDeactivatedLogout(navigate, data?.message);
          return;
        }

        if (res.status === 403 && data?.code === "PORTAL_RESTRICTED") {
          setRestricted(true);
          syncStudentPortalFlags({ portal_restricted: true });
          return;
        }

        if (res.ok && data?.success) {
          const isRest = Boolean(data.portal_restricted);
          setRestricted(isRest);
          syncStudentPortalFlags({
            portal_restricted: isRest,
            admission_status: data.admission_status,
            status: data.status
          });
        }
      } catch {
        // Keep cached state offline
      }
    };

    verifyPortalState();
    return () => {
      active = false;
    };
  }, [navigate, token]);

  if (!token) {
    return <Navigate to="/student/login" replace />;
  }

  if (restricted && !allowWhenRestricted) {
    return <Navigate to="/student/hostel-cancellation" replace />;
  }

  return children;
};

export default StudentPortalGuard;
