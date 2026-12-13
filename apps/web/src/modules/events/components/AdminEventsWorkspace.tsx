import type { EventsApi } from "../events.api";

export type AdminEventsWorkspaceProps = {
  eventsApi: EventsApi;
};

export function AdminEventsWorkspace(_props: AdminEventsWorkspaceProps) {
  return (
    <section aria-label="Event administration">
      <p>Admin workspace pending</p>
    </section>
  );
}
