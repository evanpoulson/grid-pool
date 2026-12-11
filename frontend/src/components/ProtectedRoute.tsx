import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

interface ProtectedRouteProps {
  role?: "owner" | "operator";
}

export function ProtectedRoute({ role }: ProtectedRouteProps) {
  const { user, loading, expiredRole } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center gap-3 text-muted" role="status">
        <span
          aria-hidden="true"
          className="h-5 w-5 animate-spin rounded-full border-2 border-accent border-r-transparent"
        />
        Loading your account...
      </div>
    );
  }

  if (!user) {
    if (expiredRole) {
      return <Navigate to={`/login/${expiredRole}`} replace state={{ expired: true }} />;
    }
    return <Navigate to="/" replace />;
  }

  if (role && user.role !== role) {
    return <Navigate to={user.role === "owner" ? "/owner" : "/operator"} replace />;
  }

  return <Outlet />;
}
