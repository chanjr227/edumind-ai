import { useEffect, useState } from "react";
import { NavLink, Navigate, Outlet, useLocation } from "react-router-dom";

import {
  Activity,
  BookOpen,
  BrainCircuit,
  Compass,
  FileSearch,
  FileText,
  LayoutDashboard,
  LogOut,
  Award,
  ClipboardCheck,
  Users,
  UserRound,
} from "lucide-react";

import { useAuth } from "../hooks/useAuth";
import "../styles/Dashboard.css";

function DashboardLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [isExamTaking, setIsExamTaking] = useState(
    () => sessionStorage.getItem("activeExamAttempt") !== null,
  );

  useEffect(() => {
    const syncExamState = () => {
      setIsExamTaking(sessionStorage.getItem("activeExamAttempt") !== null);
    };

    window.addEventListener("exam-taking-state", syncExamState);
    window.addEventListener("storage", syncExamState);

    return () => {
      window.removeEventListener("exam-taking-state", syncExamState);
      window.removeEventListener("storage", syncExamState);
    };
  }, []);

  const role = user?.role ?? "STUDENT";
  const isStudent = role === "STUDENT";
  const isAdmin = role === "SUPER_ADMIN" || role === "ADMIN";

  if (isExamTaking && location.pathname !== "/exams") {
    return <Navigate to="/exams" replace />;
  }

  const menuItems = [
    {
      label: "Dashboard",
      icon: <LayoutDashboard size={18} />,
      path: "/dashboard",
    },
    {
      label: isStudent ? "My Courses" : "Course Management",
      icon: <BookOpen size={18} />,
      path: isStudent ? "/my-courses" : "/courses",
    },
    {
      label: "Explore Courses",
      icon: <Compass size={18} />,
      path: "/explore",
    },
    {
      label: "AI Assistant",
      icon: <BrainCircuit size={18} />,
      path: "/ai-assistant",
    },
    {
      label: "Documents",
      icon: <FileText size={18} />,
      path: "/documents",
    },
    {
      label: "Semantic Search",
      icon: <FileSearch size={18} />,
      path: "/document-search",
    },
    ...(isStudent
      ? [
          {
            label: "My Exams",
            icon: <ClipboardCheck size={18} />,
            path: "/exams",
          },
          {
            label: "Certificates",
            icon: <Award size={18} />,
            path: "/certificates",
          },
        ]
      : []),
    ...(role === "TEACHER" || isAdmin
      ? [
          {
            label: "Student Performance",
            icon: <Users size={18} />,
            path: "/teacher-analytics",
          },
        ]
      : []),
    ...(isAdmin
      ? [
          {
            label: "Exam Management",
            icon: <ClipboardCheck size={18} />,
            path: "/exam-management",
          },
          {
            label: "RAG Evaluation",
            icon: <Activity size={18} />,
            path: "/rag-evaluation",
          },
        ]
      : []),
    ...(role === "SUPER_ADMIN"
      ? [
          {
            label: "Manajemen Akun",
            icon: <UserRound size={18} />,
            path: "/account-management",
          },
        ]
      : []),
  ];

  const pageTitles: Record<string, string> = {
    "/dashboard": "Dashboard",
    "/courses": "Course Management",
    "/my-courses": "My Courses",
    "/explore": "Explore Courses",
    "/ai-assistant": "AI Assistant",
    "/documents": "Documents",
    "/document-search": "Semantic Search",
    "/certificates": "Certificates",
    "/rag-evaluation": "RAG Evaluation",
    "/exam-management": "Exam Management",
    "/exams": "My Exams",
    "/teacher-analytics": "Student Performance",
    "/account-management": "Manajemen Akun",
  };

  const currentTitle = pageTitles[location.pathname] ?? "EduMind AI";

  return (
    <div className={`dashboard-layout${isExamTaking ? " exam-taking-lock" : ""}`}>
      {/* SIDEBAR */}

      {!isExamTaking && (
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

              {item.label === "Semantic Search" && (
                <span className="nav-new-badge">NEW</span>
              )}

              {item.label === "RAG Evaluation" && (
                <span className="nav-new-badge">ADMIN</span>
              )}
            </NavLink>
          ))}
        </nav>

        {/* SIDEBAR BOTTOM */}

        <div className="sidebar-bottom">
          <div className="sidebar-help-card">
            <div className="help-icon">✦</div>
            <h4>Need learning help?</h4>
            <p>Your AI learning assistant is here to help you.</p>
          </div>

          <button className="dashboard-logout" onClick={logout}>
            <span>
              <LogOut size={17} />
            </span>
            Sign Out
          </button>
        </div>
      </aside>
      )}

      {/* MAIN CONTENT */}

      <main className={`dashboard-main${isExamTaking ? " exam-taking-main" : ""}`}>
        {!isExamTaking && (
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
        )}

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
