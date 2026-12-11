import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminSidebar from "../../components/admin/AdminSidebar";
import "../../components/cancellation/HostelCancellationPortal.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

const badgeClass = (status) => {
  const s = String(status || "").toLowerCase();
  if (s.includes("completed") || s.includes("approved") || s.includes("verified") || s.includes("successful")) return "hc-badge-green";
  if (s.includes("rejected") || s.includes("failed") || s.includes("pending dues")) return "hc-badge-red";
  if (s.includes("awaiting") || s.includes("processing")) return "hc-badge-teal";
  if (s.includes("pending")) return "hc-badge-amber";
  return "hc-badge-slate";
};

export default function AdminCancellations() {
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchList = useCallback(async () => {
    const token = localStorage.getItem("adminToken");
    if (!token) {
      navigate("/admin/login", { replace: true });
      return;
    }

    try {
      setLoading(true);
      setError("");
      const res = await fetch(`${API_URL}/api/admin/hostel-cancellation`, {
        headers: { Authorization: `Bearer ${token}` }
      });

      if (res.status === 401 || res.status === 403) {
        navigate("/admin/login", { replace: true });
        return;
      }

      const data = await res.json();
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Failed to fetch cancellation requests.");
      }

      setRequests(data.requests || []);
    } catch (err) {
      setError(err.message || "Failed to load hostel cancellations.");
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchList();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchList]);

  return (
    <div className="hc-shell-page">
      <AdminSidebar showMobileBar />

      <main className="hc-shell-main">
        <header className="hc-topbar">
          <div>
            <span className="hc-eyebrow">ADMIN CLEARANCE &amp; REFUNDS</span>
            <h1>Hostel Cancellation</h1>
            <p>Verify student financial dues, authorize final checkout passes, and execute Razorpay Test Mode refunds.</p>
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
              <span>{requests.length} applications tracked end-to-end</span>
            </div>
          </div>

          {loading ? (
            <p className="hc-help">Loading hostel cancellation requests...</p>
          ) : requests.length === 0 ? (
            <p className="hc-help">No hostel cancellation applications found.</p>
          ) : (
            <div className="hc-table-wrap">
              <table className="hc-table">
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Cancellation ID</th>
                    <th>Student Name</th>
                    <th>Hostel</th>
                    <th>Room Number</th>
                    <th>Rector Approval</th>
                    <th>Financial Status</th>
                    <th>Refund Status</th>
                    <th>Cancellation Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {requests.map((item) => (
                    <tr key={item.id}>
                      <td>{item.serial_no}</td>
                      <td><strong>{item.cancellation_code}</strong></td>
                      <td>{item.student_name}</td>
                      <td>{item.hostel_name}</td>
                      <td>{item.room_no ? `${item.room_no}${item.block ? ` (${item.block})` : ""}` : "—"}</td>
                      <td>
                        <span className={`hc-badge ${badgeClass(item.rector_approval_status)}`}>
                          {item.rector_approval_status}
                        </span>
                      </td>
                      <td>
                        <span className={`hc-badge ${badgeClass(item.financial_clearance_status)}`}>
                          {item.financial_clearance_status}
                        </span>
                      </td>
                      <td>
                        <span className={`hc-badge ${badgeClass(item.refund_status)}`}>
                          {item.refund_status}
                        </span>
                      </td>
                      <td>
                        <span className={`hc-badge ${badgeClass(item.overall_status)}`}>
                          {item.overall_status}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="hc-btn-primary hc-btn-sm"
                          onClick={() => navigate(`/admin/hostel-cancellation/${item.id}`)}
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

        <footer className="hc-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Admin Panel</span>
        </footer>
      </main>
    </div>
  );
}
