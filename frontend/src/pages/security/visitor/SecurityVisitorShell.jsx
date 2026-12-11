import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import "../../student/visitor/Visitor.css";
import "./SecurityVisitor.css";

function SecurityVisitorShell({ children }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const security = (() => {
    try {
      return JSON.parse(localStorage.getItem("security") || "{}");
    } catch {
      return {};
    }
  })();

  const isActive = (path) => location.pathname === path;

  const goTo = (path) => {
    setMobileMenuOpen(false);
    navigate(path);
  };

  const handleLogout = () => {
    localStorage.removeItem("securityToken");
    localStorage.removeItem("security");
    navigate("/security/login", { replace: true });
  };

  return (
    <div className="sv-page">
      {mobileMenuOpen && (
        <div
          className="sv-overlay active"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside className={`sv-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}>
        <div className="sv-brand">
          <div className="sv-brand-icon">🛡️</div>
          <div>
            <h2>{security?.hostel_name || "Hostel"}</h2>
            <span>Security Panel</span>
          </div>
        </div>

        <div className="sv-nav-group">
          <span className="sv-nav-label">General</span>
          <nav className="sv-nav">
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/dashboard") ? "active" : ""}`}
              onClick={() => goTo("/security/dashboard")}
            >
              <span>📊</span>
              <span>Dashboard</span>
            </button>
          </nav>
        </div>

        <div className="sv-nav-group">
          <span className="sv-nav-label">Student Gate Pass</span>
          <nav className="sv-nav">
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/gatepass/scan") ? "active" : ""}`}
              onClick={() => goTo("/security/gatepass/scan")}
            >
              <span>📷</span>
              <span>Scan Gate Pass</span>
            </button>
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/gatepass/exit") ? "active" : ""}`}
              onClick={() => goTo("/security/gatepass/exit")}
            >
              <span>🚪</span>
              <span>Allow Exit</span>
            </button>
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/gatepass/entry") ? "active" : ""}`}
              onClick={() => goTo("/security/gatepass/entry")}
            >
              <span>↩️</span>
              <span>Allow Entry</span>
            </button>
          </nav>
        </div>

        <div className="sv-nav-group">
          <span className="sv-nav-label">Visitor Management</span>
          <nav className="sv-nav">
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/visitor-scanner") ? "active" : ""}`}
              onClick={() => goTo("/security/visitor-scanner")}
            >
              <span>🪪</span>
              <span>Visitor Scanner</span>
            </button>
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/visitors-inside") ? "active" : ""}`}
              onClick={() => goTo("/security/visitors-inside")}
            >
              <span>👥</span>
              <span>Visitors Inside</span>
            </button>
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/visitor-history") ? "active" : ""}`}
              onClick={() => goTo("/security/visitor-history")}
            >
              <span>📋</span>
              <span>Visitor History</span>
            </button>
          </nav>
        </div>

        <div className="sv-nav-group">
          <span className="sv-nav-label">Hostel Checkout</span>
          <nav className="sv-nav">
            <button
              type="button"
              className={`sv-nav-item ${isActive("/security/hostel-checkout") ? "active" : ""}`}
              onClick={() => goTo("/security/hostel-checkout")}
            >
              <span>📤</span>
              <span>Final Hostel Checkout</span>
            </button>
          </nav>
        </div>

        <button type="button" className="sv-logout" onClick={handleLogout}>
          <span>🚪</span>
          <span>Logout</span>
        </button>
      </aside>

      <main className="sv-main">
        <div className="sv-mobile-bar">
          <div className="sv-mobile-left">
            <button
              type="button"
              className="sv-hamburger"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Open security menu"
            >
              ☰
            </button>
            <div className="sv-mobile-brand">
              <strong>{security?.hostel_name || "Hostel"}</strong>
              <span>Security Portal</span>
            </div>
          </div>
          <div className="sv-online-pill">
            <span className="sv-online-dot" />
            Online
          </div>
        </div>

        {children}

        <footer className="sv-footer">
          <span>© {new Date().getFullYear()} Hostel Management System</span>
          <span>Security Portal</span>
        </footer>
      </main>
    </div>
  );
}

export default SecurityVisitorShell;
