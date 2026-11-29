import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

interface ProtectedRouteProps {
  allowedRoles?: string[];
}

function ProtectedRoute({ allowedRoles }: ProtectedRouteProps) {
  const { user, isLoading } = useAuth();

  // Menunggu pemeriksaan autentikasi
  if (isLoading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-spinner" />
        <p>Checking authentication...</p>
      </div>
    );
  }

  // Pengguna belum login
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  // Memeriksa hak akses berdasarkan role
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  // Pengguna memiliki akses
  return <Outlet />;
}

export default ProtectedRoute;
