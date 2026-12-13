import type { Profile } from "@repo/contracts";
import { Loader2, ShieldAlert } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import type { AuthApi } from "../auth.api";
import { useSessionQuery } from "../auth.queries";

export type ProtectedRouteProps = {
  api: AuthApi;
  requiredRole?: Profile["role"];
};

export function ProtectedRoute({ api, requiredRole }: ProtectedRouteProps) {
  const location = useLocation();
  const { data: user, isLoading } = useSessionQuery(api);

  if (isLoading) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 py-12 text-sm text-slate-600"
      >
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        <span>Checking your session...</span>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (requiredRole && user.role !== requiredRole) {
    return (
      <section
        role="alert"
        className="mx-auto max-w-md rounded-xl border border-amber-300 bg-amber-50 p-6 text-amber-950"
      >
        <div className="flex items-center gap-2 font-semibold">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          <h1>Access denied</h1>
        </div>
        <p className="mt-2 text-sm">
          Administrator privileges are required to view this page.
        </p>
      </section>
    );
  }

  return <Outlet />;
}
