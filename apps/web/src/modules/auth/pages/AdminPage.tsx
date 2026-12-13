import { ShieldCheck } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import { createApiClient } from "../../../lib/api-client";
import type { AuthApi } from "../auth.api";
import { useSessionQuery } from "../auth.queries";
import { AdminEventsWorkspace } from "../../events/components/AdminEventsWorkspace";
import { createEventsApi, type EventsApi } from "../../events/events.api";

export type AdminPageProps = {
  api: AuthApi;
  eventsApi?: EventsApi;
};

/** Administrator boundary workspace preserving access controls and event management console. */
export function AdminPage({ api, eventsApi }: AdminPageProps) {
  const { data: user } = useSessionQuery(api);
  const resolvedEventsApi = useMemo(
    () => eventsApi ?? createEventsApi(createApiClient()),
    [eventsApi],
  );

  return (
    <div className="mx-auto max-w-5xl space-y-8 py-6">
      <Card surface="default" padding="featured" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 text-ink">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              <h1 className="text-display-sm">Admin workspace</h1>
            </div>
            <p className="text-[14px] text-body">
              Signed in as administrator {user?.email}.
            </p>
          </div>

          <Link to="/dashboard" className={buttonVariants("secondary")}>
            Back to dashboard
          </Link>
        </div>
      </Card>

      <AdminEventsWorkspace eventsApi={resolvedEventsApi} />
    </div>
  );
}
