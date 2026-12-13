import { LogOut, RefreshCw, ShieldCheck, UserCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import { createApiClient } from "../../../lib/api-client";
import {
  type BookingsApi,
  createBookingsApi,
} from "../../bookings/bookings.api";
import { MyBookingsSection } from "../../bookings/components/MyBookingsSection";
import type { AuthApi } from "../auth.api";
import { useLogoutMutation, useSessionQuery } from "../auth.queries";
import type { SessionCoordinator } from "../session-coordinator";

export type DashboardPageProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
  bookingsApi?: BookingsApi;
};

/** Authenticated dashboard preserving session controls and customer booking history. */
export function DashboardPage({
  api,
  coordinator,
  bookingsApi,
}: DashboardPageProps) {
  const { data: user } = useSessionQuery(api);
  const logoutMutation = useLogoutMutation(api, coordinator);
  const [refreshing, setRefreshing] = useState(false);
  const resolvedBookingsApi = useMemo(
    () => bookingsApi ?? createBookingsApi(createApiClient()),
    [bookingsApi],
  );

  if (!user) return null;

  return (
    <div className="mx-auto max-w-4xl space-y-10 py-6">
      <Card surface="default" padding="featured">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Badge tone="neutral">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Authenticated session ({user.role})</span>
            </Badge>
            <h1 className="text-display-sm">Welcome, {user.name}</h1>
            <p className="text-[14px] text-muted">{user.email}</p>
          </div>

          <Button
            variant="secondary"
            disabled={logoutMutation.isPending}
            onClick={() => {
              logoutMutation.mutate();
            }}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {logoutMutation.isPending ? "Signing out..." : "Sign out"}
          </Button>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-hairline pt-5">
          <Button
            variant="secondary"
            disabled={refreshing}
            onClick={() => {
              setRefreshing(true);
              void coordinator.refresh().finally(() => {
                setRefreshing(false);
              });
            }}
          >
            <RefreshCw
              className={`h-4 w-4${refreshing ? " animate-spin" : ""}`}
              aria-hidden="true"
            />
            {refreshing ? "Refreshing session..." : "Refresh session"}
          </Button>
          <Link to="/admin" className={buttonVariants("secondary")}>
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Admin area
          </Link>
        </div>
      </Card>

      <MyBookingsSection bookingsApi={resolvedBookingsApi} />
    </div>
  );
}
