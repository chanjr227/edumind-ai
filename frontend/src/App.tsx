import { Navigate, Route, Routes } from "react-router-dom";

import VerifyCertificate from "./pages/VerifyCertificate";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import CourseManagement from "./pages/CourseManagement";
import ExploreCourses from "./pages/ExploreCourses";
import CourseDetail from "./pages/CourseDetail";
import MyCourses from "./pages/MyCourses";
import LearningPlayer from "./pages/LearningPlayer";
import Certificates from "./pages/Certificates";

import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./components/DashboardLayout";

import { useAuth } from "./hooks/useAuth";

function App() {
  const { isLoading, user } = useAuth();

  // ========================================
  // AUTH LOADING
  // ========================================

  if (isLoading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Loading EduMind AI...</p>
      </div>
    );
  }

  // ========================================
  // APPLICATION ROUTES
  // ========================================

  return (
    <Routes>
      {/* ================================== */}
      {/* PUBLIC ROUTES */}
      {/* ================================== */}

      <Route
        path="/verify-certificate/:certificateNumber"
        element={<VerifyCertificate />}
      />

      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <Login />}
      />

      <Route
        path="/register"
        element={user ? <Navigate to="/dashboard" replace /> : <Register />}
      />

      {/* ================================== */}
      {/* PROTECTED APPLICATION ROUTES */}
      {/* ================================== */}

      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          {/* Dashboard */}
          <Route path="/dashboard" element={<Dashboard />} />

          {/* Explore Courses */}
          <Route path="/explore" element={<ExploreCourses />} />
          <Route path="/explore/:id" element={<CourseDetail />} />

          {/* ================================== */}
          {/* STUDENT ROUTES */}
          {/* ================================== */}

          <Route element={<ProtectedRoute allowedRoles={["STUDENT"]} />}>
            {/* My Courses */}
            <Route path="/my-courses" element={<MyCourses />} />
          </Route>

          {/* ================================== */}
          {/* STUDENT LEARNING PLAYER */}
          {/* ================================== */}

          <Route element={<ProtectedRoute allowedRoles={["STUDENT"]} />}>
            <Route path="/learn/:courseId" element={<LearningPlayer />} />
          </Route>
          {/* ================================== */}
          {/* COURSE MANAGEMENT */}
          {/* ================================== */}

          <Route element={<ProtectedRoute allowedRoles={["STUDENT"]} />}>
            <Route path="/my-courses" element={<MyCourses />} />
            <Route path="/learn/:courseId" element={<LearningPlayer />} />
            <Route path="/certificates" element={<Certificates />} />
          </Route>

          <Route
            element={
              <ProtectedRoute
                allowedRoles={["SUPER_ADMIN", "ADMIN", "TEACHER"]}
              />
            }
          >
            <Route path="/courses" element={<CourseManagement />} />
          </Route>
        </Route>
      </Route>

      {/* ================================== */}
      {/* ADMIN ROUTE */}
      {/* ================================== */}

      <Route
        element={<ProtectedRoute allowedRoles={["SUPER_ADMIN", "ADMIN"]} />}
      >
        <Route
          path="/admin"
          element={
            <div className="dashboard-placeholder">
              <h1>Admin Dashboard</h1>
              <p>Welcome, {user?.name}!</p>
              <p>You have administrator access.</p>
            </div>
          }
        />
      </Route>

      {/* ================================== */}
      {/* TEACHER ROUTE */}
      {/* ================================== */}

      <Route
        element={<ProtectedRoute allowedRoles={["SUPER_ADMIN", "TEACHER"]} />}
      >
        <Route
          path="/teacher"
          element={
            <div className="dashboard-placeholder">
              <h1>Teacher Dashboard</h1>
              <p>Welcome, {user?.name}!</p>
              <p>You have teacher access.</p>
            </div>
          }
        />
      </Route>

      {/* ================================== */}
      {/* STUDENT DASHBOARD */}
      {/* ================================== */}

      <Route
        element={<ProtectedRoute allowedRoles={["SUPER_ADMIN", "STUDENT"]} />}
      >
        <Route
          path="/student"
          element={
            <div className="dashboard-placeholder">
              <h1>Student Dashboard</h1>
              <p>Welcome, {user?.name}!</p>
              <p>You have student access.</p>
            </div>
          }
        />
      </Route>

      {/* ================================== */}
      {/* DEFAULT ROUTES */}
      {/* ================================== */}

      <Route
        path="/"
        element={<Navigate to={user ? "/dashboard" : "/login"} replace />}
      />

      {/* 404 */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
