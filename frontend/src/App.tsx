import { Navigate, Route, Routes } from "react-router-dom";

import VerifyCertificate from "./pages/VerifyCertificate";
import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";

import ProtectedRoute from "./components/ProtectedRoute";
import { useAuth } from "./hooks/useAuth";

function App() {
  const { isLoading, user, logout } = useAuth();

  // Menunggu pemeriksaan sesi pengguna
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
      {/* Halaman verifikasi sertifikat - publik */}
      <Route
        path="/verify-certificate/:certificateNumber"
        element={<VerifyCertificate />}
      />

      {/* Halaman Login */}
      <Route
        path="/login"
        element={user ? <Navigate to="/dashboard" replace /> : <Login />}
      />

      {/* Halaman Register */}
      <Route
        path="/register"
        element={user ? <Navigate to="/dashboard" replace /> : <Register />}
      />

      {/* Halaman yang hanya bisa diakses setelah login */}
      <Route path="/dashboard" element={<Dashboard />} />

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

      {/* Halaman utama */}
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
