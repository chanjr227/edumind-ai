import { Navigate, Route, Routes } from "react-router-dom";

import VerifyCertificate from "./pages/VerifyCertificate";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import CourseManagement from "./pages/CourseManagement";
import ExploreCourses from "./pages/ExploreCourses";
import CourseDetail from "./pages/CourseDetail";

import ProtectedRoute from "./components/ProtectedRoute";
import DashboardLayout from "./components/DashboardLayout";

import { useAuth } from "./hooks/useAuth";

function App() {
  const { isLoading, user } = useAuth();

  if (isLoading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Loading EduMind AI...</p>
      </div>
    );
  }

  return (
    <Routes>
      {/* Halaman publik */}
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

      {/* Halaman yang menggunakan sidebar dan topbar */}
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          {/* Dashboard */}
          <Route path="/dashboard" element={<Dashboard />} />

          {/* Explore Courses - semua role yang sudah login */}
          <Route path="/explore" element={<ExploreCourses />} />
          <Route path="/explore/:id" element={<CourseDetail />} />

          {/* Course Management - Admin dan Teacher */}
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

      {/* Halaman khusus Admin */}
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

      {/* Halaman khusus Teacher */}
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

      {/* Halaman khusus Student */}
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

      {/* Redirect */}
      <Route
        path="/"
        element={<Navigate to={user ? "/dashboard" : "/login"} replace />}
      />

      {/* Halaman tidak ditemukan */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
