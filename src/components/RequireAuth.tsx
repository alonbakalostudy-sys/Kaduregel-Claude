import { ReactNode, useEffect } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  // Stash deep-link target so we can restore it after OAuth round-trip.
  useEffect(() => {
    if (!loading && !user && location.pathname !== "/" && location.pathname !== "/auth") {
      sessionStorage.setItem("postLoginRedirect", location.pathname + location.search);
    }
  }, [loading, user, location.pathname, location.search]);

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-background">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  return <>{children}</>;
}
