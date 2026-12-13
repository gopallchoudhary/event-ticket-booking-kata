import { Ticket } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import type { AuthApi } from "../../auth/auth.api";
import { useSessionQuery } from "../../auth/auth.queries";
import { parseSearchParamsToFilter } from "../catalog-filter-state";
import { CatalogFilters } from "../components/CatalogFilters";
import { EventCard } from "../components/EventCard";
import {
  type EventFilterInput,
  type EventsApi,
  getEventErrorMessage,
  serializeEventFilterParams,
} from "../events.api";
import { useEventsQuery } from "../events.queries";

export type EventsPageProps = {
  api: EventsApi;
  authApi?: AuthApi;
};

function HeroSecondaryAction({ authApi }: { authApi: AuthApi }) {
  const { data: user } = useSessionQuery(authApi);
  return user ? (
    <Link to="/dashboard" className={buttonVariants("secondary")}>
      Go to dashboard
    </Link>
  ) : (
    <Link to="/register" className={buttonVariants("secondary")}>
      Create account
    </Link>
  );
}

/** Public Event Tickets landing hero, contract-validated catalog filters, and event grid. */
export function EventsPage({ api, authApi }: EventsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const filter = parseSearchParamsToFilter(searchParams);
  const eventsQuery = useEventsQuery(api, filter);

  const events = eventsQuery.data ?? [];
  const openEventsCount = events.filter((e) => e.seatsAvailable > 0).length;
  const totalSeatsLeft = events.reduce((sum, e) => sum + e.seatsAvailable, 0);

  function handleApplyFilter(nextFilter: EventFilterInput) {
    setSearchParams(
      new URLSearchParams(serializeEventFilterParams(nextFilter)),
    );
  }

  function handleResetFilters() {
    setSearchParams(new URLSearchParams());
  }

  return (
    <div className="space-y-12 md:space-y-16">
      <section
        aria-label="Event discovery hero"
        className="grid gap-8 py-4 md:py-10 lg:grid-cols-12 lg:items-center"
      >
        <div className="space-y-6 lg:col-span-7">
          <Badge tone="neutral">General-admission ticketing</Badge>
          <h1 className="text-display-xl">
            Discover live events, booked cleanly.
          </h1>
          <p className="max-w-xl text-[16px] text-body">
            Browse upcoming concerts, conferences, sports, and theatre shows
            with real-time seat inventory and transparent booking-time pricing.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <a href="#catalog" className={buttonVariants("primary")}>
              Browse events
            </a>
            {authApi ? (
              <HeroSecondaryAction authApi={authApi} />
            ) : (
              <Link to="/register" className={buttonVariants("secondary")}>
                Create account
              </Link>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <Card surface="featured" padding="compact" className="space-y-5">
            <div className="flex items-center justify-between gap-3 border-b border-hairline pb-4">
              <div className="inline-flex items-center gap-2 text-[14px] font-semibold text-ink">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-canvas text-ink">
                  <Ticket className="h-4 w-4" aria-hidden="true" />
                </span>
                <span>Live catalog snapshot</span>
              </div>
              <Badge tone="dark">Real-time inventory</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-hairline bg-canvas p-4">
                <p className="text-[13px] font-medium text-muted">
                  Active listings
                </p>
                <p className="text-display-sm mt-1">
                  {eventsQuery.isPending ? "--" : events.length}
                </p>
              </div>
              <div className="rounded-md border border-hairline bg-canvas p-4">
                <p className="text-[13px] font-medium text-muted">
                  Open seats left
                </p>
                <p className="text-display-sm mt-1">
                  {eventsQuery.isPending ? "--" : totalSeatsLeft}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-md border border-hairline bg-surface-soft px-4 py-3 text-[13px] text-body">
              <span>
                {eventsQuery.isPending
                  ? "Checking availability..."
                  : `${openEventsCount} open for booking`}
              </span>
              <span className="text-code text-muted">Atomic hold-free</span>
            </div>
          </Card>
        </div>
      </section>

      <section
        id="catalog"
        aria-label="Event catalog"
        className="space-y-8 border-t border-hairline pt-10"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-display-sm">Upcoming &amp; active events</h2>
            <p className="mt-1 text-[14px] text-muted">
              Filter by category, title, venue, price band, or schedule.
            </p>
          </div>
          {!eventsQuery.isPending && !eventsQuery.isError ? (
            <p className="text-[13px] font-medium text-muted">
              Showing {events.length} {events.length === 1 ? "event" : "events"}
            </p>
          ) : null}
        </div>

        <CatalogFilters
          filter={filter}
          onApplyFilter={handleApplyFilter}
          onResetFilters={handleResetFilters}
        />

        {eventsQuery.isPending ? (
          <div role="status" className="space-y-4">
            <p className="text-[14px] font-medium text-muted">
              Loading events...
            </p>
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  aria-hidden="true"
                  className="h-64 animate-pulse rounded-lg border border-hairline bg-surface-card p-6"
                />
              ))}
            </div>
          </div>
        ) : eventsQuery.isError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-error/40 bg-error/10 p-6 text-ink"
          >
            <div className="space-y-1">
              <p className="text-title-sm">Could not load events</p>
              <p className="text-[14px] text-body">
                {getEventErrorMessage(
                  eventsQuery.error,
                  "Unable to load events right now.",
                )}
              </p>
            </div>
            <Button
              variant="primary"
              onClick={() => {
                void eventsQuery.refetch();
              }}
            >
              Retry
            </Button>
          </div>
        ) : events.length === 0 ? (
          <Card surface="default" padding="featured" className="text-center">
            <div className="mx-auto max-w-md space-y-4">
              <h3 className="text-title-md">
                No events match your current filters
              </h3>
              <p className="text-[14px] text-muted">
                Adjust your search keywords, price bounds, or date range to view
                more active events.
              </p>
              <div className="pt-2">
                <Button variant="primary" onClick={handleResetFilters}>
                  Reset filters
                </Button>
              </div>
            </div>
          </Card>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
