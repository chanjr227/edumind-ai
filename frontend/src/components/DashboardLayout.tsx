import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import "../styles/Dashboard.css";

function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();

  const role = user?.role ?? "STUDENT";
  const isStudent = role === "STUDENT";

  const menuItems = [
    { label: "Dashboard", icon: "⌂", path: "/dashboard" },
    {
      label: isStudent ? "My Courses" : "Course Management",
      icon: "▤",
      path: isStudent ? "/my-courses" : "/courses",
    },
    { label: "Explore Courses", icon: "⌕", path: "/explore" },
    { label: "AI Assistant", icon: "✧", path: "/ai-assistant" },
    { label: "Documents", icon: "▧", path: "/documents" },
    ...(isStudent
      ? [{ label: "Certificates", icon: "♧", path: "/certificates" }]
      : []),
  ];

  const pageTitles: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/courses": "Course Management",
    "/my-courses": "My Courses",
    "/explore": "Explore Courses",
    "/ai-assistant": "AI Assistant",
    "/documents": "Documents",
    "/certificates": "Certificates",
  };

  const currentTitle = pageTitles[location.pathname] ?? "EduMind AI";

  return (
    <div className="dashboard-layout">
      <aside className="dashboard-sidebar">
        <NavLink to="/dashboard" className="dashboard-brand">
          <span className="dashboard-brand-icon">E</span>
          <span>
            EduMind <strong>AI</strong>
          </span>
        </NavLink>

        <div className="sidebar-section-label">WORKSPACE</div>

        <nav className="dashboard-navigation">
          {menuItems.map((item) => (
            <NavLink
              key={item.label}
              to={item.path}
              end={item.path === "/dashboard"}
              className={({ isActive }) =>
                `dashboard-nav-item ${isActive ? "active" : ""}`
              }
            >
              <span className="dashboard-nav-icon">{item.icon}</span>

              {item.label}

              {item.label === "AI Assistant" && (
                <span className="nav-new-badge">AI</span>
              )}

              {item.label === "Documents" && (
                <span className="nav-new-badge">RAG</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-help-card">
            <div className="help-icon">✦</div>
            <h4>Need learning help?</h4>
            <p>Your AI learning assistant is here to help you.</p>
          </div>

          <button className="dashboard-logout" onClick={logout}>
            <span>↪</span>
            Sign Out
          </button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <div className="breadcrumb">Workspace / {currentTitle}</div>
            <h2>{currentTitle}</h2>
          </div>

          <div className="dashboard-user">
            <button
              className="notification-button"
              aria-label="Notifications"
              type="button"
            >
              ♧
              <span />
            </button>

            <div className="user-avatar">
              {user?.name?.charAt(0).toUpperCase() || "U"}
            </div>

            <div className="user-info">
              <strong>{user?.name || "User"}</strong>
              <span>{role.replaceAll("_", " ")}</span>
            </div>
          </div>
        </header>

        <div className="dashboard-page-content">
          <Outlet />
        </div>

        <footer className="dashboard-footer">
          © 2026 EduMind AI. Empowering smarter learning.
        </footer>
      </main>
    </div>
  );
}

export default DashboardLayout;
