import type { AuthApi } from "../../auth/auth.api";
import type { EventsApi } from "../events.api";

export type EventsPageProps = {
  api: EventsApi;
  authApi?: AuthApi;
};

export function EventsPage(_props: EventsPageProps) {
  return (
    <section aria-label="Event catalog">
      <h1>Events pending</h1>
    </section>
  );
}
