import type { Profile } from "@repo/contracts";
import { Loader2, ShieldAlert } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { Card } from "../../../components/ui/Card";
import type { AuthApi } from "../auth.api";
import { useSessionQuery } from "../auth.queries";

export type ProtectedRouteProps = {
  api: AuthApi;
  requiredRole?: Profile["role"];
};

/** Route guard enforcing authenticated and role-gated access using DESIGN.md status tokens. */
export function ProtectedRoute({ api, requiredRole }: ProtectedRouteProps) {
  const location = useLocation();
  const { data: user, isLoading } = useSessionQuery(api);

  if (isLoading) {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-2 py-12 text-[14px] text-muted"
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
      <div className="mx-auto max-w-md py-6">
        <Card
          surface="default"
          padding="featured"
          role="alert"
          className="border-warning/50 bg-warning/10 text-ink"
        >
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-ink" aria-hidden="true" />
            <h1 className="text-title-md">Access denied</h1>
          </div>
          <p className="mt-2 text-[14px] text-body">
            Administrator privileges are required to view this page.
          </p>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
