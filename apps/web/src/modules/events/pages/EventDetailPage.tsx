import type { EventDto, Profile } from "@repo/contracts";
import { ArrowLeft, Calendar, MapPin, Ticket } from "lucide-react";
import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { buttonVariants } from "../../../components/ui/styles";
import { createApiClient } from "../../../lib/api-client";
import type { AuthApi } from "../../auth/auth.api";
import { useSessionQuery } from "../../auth/auth.queries";
import {
  type BookingsApi,
  createBookingsApi,
} from "../../bookings/bookings.api";
import { BookingCheckoutPanel } from "../../bookings/components/BookingCheckoutPanel";
import { CategoryBadge } from "../category-meta";
import {
  EVENT_CATEGORY_META,
  formatEventDateTime,
} from "../category-meta.data";
import {
  type EventsApi,
  getEventErrorMessage,
  isEventNotFoundError,
  isValidEventId,
} from "../events.api";
import { useEventDetailQuery } from "../events.queries";

export type EventDetailPageProps = {
  api: EventsApi;
  authApi?: AuthApi;
  bookingsApi?: BookingsApi;
};

function SignedInAwareBookingPanel({
  event,
  authApi,
  bookingsApi,
}: {
  event: EventDto;
  authApi: AuthApi;
  bookingsApi: BookingsApi;
}) {
  const { data: user, isPending } = useSessionQuery(authApi);
  return (
    <BookingGuidance
      event={event}
      user={user ?? null}
      checkingSession={isPending}
      bookingsApi={bookingsApi}
    />
  );
}

function BookingGuidance({
  event,
  user,
  checkingSession = false,
  bookingsApi,
}: {
  event: EventDto;
  user: Profile | null;
  checkingSession?: boolean;
  bookingsApi: BookingsApi;
}) {
  if (event.seatsAvailable === 0) {
    return (
      <Card surface="white" padding="compact" className="space-y-2">
        <Badge tone="error" showDot>
          Sold out
        </Badge>
        <p className="text-title-sm">All seats reserved</p>
        <p className="text-[14px] text-muted">
          No general-admission seats remain for this event. Check back for
          cancellations or added capacity.
        </p>
      </Card>
    );
  }

  if (checkingSession) {
    return (
      <Card surface="white" padding="compact">
        <p role="status" className="text-[14px] text-muted">
          Checking session status...
        </p>
      </Card>
    );
  }

  if (!user) {
    return (
      <Card surface="white" padding="compact" className="space-y-4">
        <div className="space-y-1">
          <p className="text-title-sm">Ready to reserve seats</p>
          <p className="text-[14px] text-muted">
            Sign in to reserve general-admission tickets at the locked booking
            price of{" "}
            <span className="text-code text-ink">${event.ticketPrice}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            to="/login"
            state={{ from: `/events/${event.id}` }}
            className={buttonVariants("primary")}
          >
            Sign in to reserve tickets
          </Link>
          <Link to="/register" className={buttonVariants("secondary")}>
            Create account
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <BookingCheckoutPanel event={event} user={user} bookingsApi={bookingsApi} />
  );
}

/** Public single-event detail page with local UUID validation, 404/503 recovery, and booking entry. */
export function EventDetailPage({
  api,
  authApi,
  bookingsApi,
}: EventDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const validId = isValidEventId(id);
  const detailQuery = useEventDetailQuery(api, id);
  const resolvedBookingsApi = useMemo(
    () => bookingsApi ?? createBookingsApi(createApiClient()),
    [bookingsApi],
  );

  if (!validId) {
    return (
      <section aria-label="Event details" className="mx-auto max-w-3xl py-8">
        <Card surface="default" padding="featured" className="space-y-4">
          <p
            role="alert"
            className="rounded-md border border-error/40 bg-error/10 px-4 py-3 text-[14px] font-medium text-ink"
          >
            Invalid event link. The event identifier must be a valid UUID.
          </p>
          <Link to="/events" className={buttonVariants("secondary")}>
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to events</span>
          </Link>
        </Card>
      </section>
    );
  }

  if (detailQuery.isPending) {
    return (
      <section aria-label="Event details" className="mx-auto max-w-3xl py-8">
        <Card surface="default" padding="featured">
          <p role="status" className="text-[14px] font-medium text-muted">
            Loading event details...
          </p>
        </Card>
      </section>
    );
  }

  if (detailQuery.isError) {
    if (isEventNotFoundError(detailQuery.error)) {
      return (
        <section aria-label="Event details" className="mx-auto max-w-3xl py-8">
          <Card surface="default" padding="featured" className="space-y-4">
            <h1 className="text-display-sm">Event not found</h1>
            <p className="text-[15px] text-body">
              {getEventErrorMessage(
                detailQuery.error,
                "This event is no longer active or does not exist.",
              )}
            </p>
            <Link to="/events" className={buttonVariants("primary")}>
              Browse all events
            </Link>
          </Card>
        </section>
      );
    }

    return (
      <section aria-label="Event details" className="mx-auto max-w-3xl py-8">
        <Card surface="default" padding="featured" className="space-y-4">
          <div
            role="alert"
            className="rounded-md border border-error/40 bg-error/10 px-4 py-3 text-[14px] text-ink"
          >
            {getEventErrorMessage(
              detailQuery.error,
              "Unable to load event details right now.",
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              onClick={() => {
                void detailQuery.refetch();
              }}
            >
              Retry
            </Button>
            <Link to="/events" className={buttonVariants("secondary")}>
              Back to events
            </Link>
          </div>
        </Card>
      </section>
    );
  }

  const event = detailQuery.data;
  const meta = EVENT_CATEGORY_META[event.category];

  return (
    <section
      aria-label="Event details"
      className="mx-auto max-w-4xl space-y-6 py-6"
    >
      <div>
        <Link
          to="/events"
          className="inline-flex min-h-[40px] items-center gap-2 text-[14px] font-medium text-ink hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to events</span>
        </Link>
      </div>

      <Card surface="default" padding="featured" className="space-y-6">
        <div
          className={`h-1.5 w-full rounded-full ${meta.accentBarClass}`}
          aria-hidden="true"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <CategoryBadge category={event.category} />
          <span className="text-code text-muted">{event.eventCode}</span>
        </div>

        <h1 className="text-display-md">{event.name}</h1>

        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-md border border-hairline bg-canvas p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
              <Calendar className="h-4 w-4" aria-hidden="true" />
              <span>Schedule</span>
            </p>
            <p className="mt-1 text-[14px] font-medium text-ink">
              {formatEventDateTime(event.dateTime)}
            </p>
          </div>

          <div className="rounded-md border border-hairline bg-canvas p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              <span>Venue</span>
            </p>
            <p className="mt-1 text-[14px] font-medium text-ink">
              {event.venue}
            </p>
          </div>

          <div className="rounded-md border border-hairline bg-canvas p-4">
            <p className="flex items-center gap-1.5 text-[13px] font-medium text-muted">
              <Ticket className="h-4 w-4" aria-hidden="true" />
              <span>Ticket price &amp; seats</span>
            </p>
            <p className="text-code mt-1 font-medium text-ink">
              ${event.ticketPrice}
            </p>
            <p className="mt-1 text-[13px] text-muted">
              {event.seatsAvailable} / {event.totalSeats} seats left
            </p>
          </div>
        </div>

        {authApi ? (
          <SignedInAwareBookingPanel
            event={event}
            authApi={authApi}
            bookingsApi={resolvedBookingsApi}
          />
        ) : (
          <BookingGuidance
            event={event}
            user={null}
            bookingsApi={resolvedBookingsApi}
          />
        )}
      </Card>
    </section>
  );
}
