import { API_ORIGIN } from "../../../services/environment.js"
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import RectorCancellationShell from "./RectorCancellationShell";
import { formatPortalDate, formatPortalDateTime } from "../../components/student/studentPortalUtils";

const API_URL = API_ORIGIN;

const badgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("completed") || s.includes("approved") || s.includes("admin approval")) return "hc-badge-green";
  if (s.includes("rejected")) return "hc-badge-red";
  if (s.includes("awaiting") || s.includes("processing")) return "hc-badge-teal";
  return "hc-badge-amber";
};

export default function RectorCancellations() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchRequests = useCallback(async () => {
    const token = localStorage.getItem("rectorToken") || localStorage.getItem("token");
    if (!token) {
      navigate("/rector/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_URL}/api/rector/hostel-cancellation`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401) {
        navigate("/rector/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Failed to load hostel cancellation requests.");
      }

      setRequests(data.requests || []);
    } catch (err) {
      setError(err.message || "Unable to fetch cancellation requests.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchRequests();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchRequests]);

  return (
    <RectorCancellationShell>
      <header className="hc-topbar">
        <div>
          <span className="hc-eyebrow">RECTOR VERIFICATION</span>
          <h1>Hostel Cancellation</h1>
          <p>Review assigned student cancellation applications, complete 5-point room inspection &amp; key submission, and forward to Admin.</p>
        </div>
      </header>

      {error && (
        <div className="hc-alert hc-alert-error" role="alert">
          <span>{error}</span>
        </div>
      )}

      <section className="hc-card">
        <div className="hc-card-header">
          <div>
            <h2>Cancellation Requests</h2>
            <span>{requests.length} total requests for your hostel assignment</span>
          </div>
        </div>

        {loading ? (
          <p className="hc-help">Loading cancellation requests...</p>
        ) : requests.length === 0 ? (
          <p className="hc-help">No hostel cancellation requests have been submitted yet.</p>
        ) : (
          <div className="hc-table-wrap">
            <table className="hc-table">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Cancellation ID</th>
                  <th>Student Name</th>
                  <th>Student ID</th>
                  <th>Hostel</th>
                  <th>Room Number</th>
                  <th>Application Date</th>
                  <th>Expected Leaving Date</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((item) => (
                  <tr key={item.id}>
                    <td>{item.serial_no}</td>
                    <td><strong>{item.cancellation_code}</strong></td>
                    <td>{item.student_name}</td>
                    <td>{item.student_identifier}</td>
                    <td>{item.hostel_name}</td>
                    <td>{item.room_no ? `${item.room_no}${item.block ? ` (${item.block})` : ""}` : "—"}</td>
                    <td>{formatPortalDateTime(item.created_at)}</td>
                    <td>{formatPortalDate(item.expected_leaving_date)}</td>
                    <td>
                      <span className={`hc-badge ${badgeClass(item.overall_status)}`}>
                        {item.overall_status}
                      </span>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="hc-btn-primary hc-btn-sm"
                        onClick={() => navigate(`/rector/hostel-cancellation/${item.id}`)}
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </RectorCancellationShell>
  );
}
