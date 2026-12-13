import { ShieldCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import type { AuthApi } from "../auth.api";
import { useSessionQuery } from "../auth.queries";
import type { EventsApi } from "../../events/events.api";

export type AdminPageProps = {
  api: AuthApi;
  eventsApi?: EventsApi;
};

/** Administrator boundary workspace styled with DESIGN.md card and typography tokens. */
export function AdminPage({ api }: AdminPageProps) {
  const { data: user } = useSessionQuery(api);

  return (
    <div className="mx-auto max-w-2xl py-6">
      <Card surface="default" padding="featured" className="space-y-4">
        <div className="flex items-center gap-2.5 text-ink">
          <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-display-sm">Admin workspace</h1>
        </div>
        <p className="text-[14px] text-body">
          Signed in as administrator {user?.email}.
        </p>
        <div className="pt-2">
          <Link to="/dashboard" className={buttonVariants("secondary")}>
            Back to dashboard
          </Link>
        </div>
      </Card>
    </div>
  );
}
