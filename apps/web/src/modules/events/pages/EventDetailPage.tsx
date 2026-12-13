import type { AuthApi } from "../../auth/auth.api";
import type { EventsApi } from "../events.api";

export type EventDetailPageProps = {
  api: EventsApi;
  authApi?: AuthApi;
};

export function EventDetailPage(_props: EventDetailPageProps) {
  return (
    <section aria-label="Event details">
      <h1>Event detail pending</h1>
    </section>
  );
}
