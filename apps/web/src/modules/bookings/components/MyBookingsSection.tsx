import { useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { ConfirmActionPanel } from "../../../components/ui/ConfirmActionPanel";
import { buttonVariants } from "../../../components/ui/styles";
import { getApiErrorMessage } from "../../../lib/api-error";
import { CategoryBadge } from "../../events/category-meta";
import { formatEventDateTime } from "../../events/category-meta.data";
import type { BookingsApi } from "../bookings.api";
import {
  useCancelBookingMutation,
  useMyBookingsQuery,
} from "../bookings.queries";

export type MyBookingsSectionProps = {
  bookingsApi: BookingsApi;
};

/** Displays customer booking history snapshots and Escape-dismissible two-step cancellation. */
export function MyBookingsSection({ bookingsApi }: MyBookingsSectionProps) {
  const bookingsQuery = useMyBookingsQuery(bookingsApi);
  const cancelMutation = useCancelBookingMutation(bookingsApi);
  const [pendingCancelId, setPendingCancelId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<{
    bookingId: string;
    message: string;
  } | null>(null);

  async function handleConfirmCancel(bookingId: string) {
    setActionError(null);
    try {
      await cancelMutation.mutateAsync(bookingId);
      setPendingCancelId(null);
    } catch (error) {
      setPendingCancelId(null);
      setActionError({
        bookingId,
        message: getApiErrorMessage(
          error,
          "Unable to cancel this booking right now.",
        ),
      });
      void bookingsQuery.refetch();
    }
  }

  const bookings = bookingsQuery.data ?? [];

  return (
    <section aria-label="Booking history" className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-display-sm">My Bookings</h2>
        <p className="text-[14px] text-muted">
          Booking-time unit and total prices stay locked per reservation,
          including cancelled and archived events.
        </p>
      </div>

      {bookingsQuery.isPending ? (
        <Card surface="default" padding="featured">
          <p role="status" className="text-[14px] font-medium text-muted">
            Loading your bookings...
          </p>
        </Card>
      ) : bookingsQuery.isError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-error/40 bg-error/10 p-6 text-ink"
        >
          <div className="space-y-1">
            <p className="text-title-sm">Could not load your bookings</p>
            <p className="text-[14px] text-body">
              {getApiErrorMessage(
                bookingsQuery.error,
                "Unable to load booking history right now.",
              )}
            </p>
          </div>
          <Button
            variant="primary"
            onClick={() => {
              void bookingsQuery.refetch();
            }}
          >
            Retry
          </Button>
        </div>
      ) : bookings.length === 0 ? (
        <Card surface="default" padding="featured" className="text-center">
          <div className="mx-auto max-w-md space-y-4">
            <h3 className="text-title-md">No bookings yet</h3>
            <p className="text-[14px] text-muted">
              Explore upcoming events and reserve general-admission seats when
              ready.
            </p>
            <div>
              <Link to="/events" className={buttonVariants("primary")}>
                Browse events
              </Link>
            </div>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {bookings.map((item) => {
            const isConfirming = pendingCancelId === item.id;
            const itemError =
              actionError?.bookingId === item.id ? actionError.message : null;

            return (
              <Card
                key={item.id}
                surface="default"
                padding="featured"
                className="space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CategoryBadge category={item.event.category} />
                      <span className="text-code text-muted">
                        {item.event.eventCode}
                      </span>
                    </div>
                    <h3 className="text-title-md">{item.event.name}</h3>
                    <p className="text-[14px] text-body">
                      {item.event.venue} &bull;{" "}
                      {formatEventDateTime(item.event.dateTime)}
                    </p>
                  </div>

                  <Badge
                    tone={item.status === "CONFIRMED" ? "success" : "neutral"}
                    showDot
                  >
                    {item.status}
                  </Badge>
                </div>

                <Card surface="white" padding="compact">
                  <div className="grid gap-3 text-[14px] sm:grid-cols-4">
                    <div>
                      <p className="text-[12px] text-muted">Tickets</p>
                      <p className="text-code text-ink">{item.tickets}</p>
                    </div>
                    <div>
                      <p className="text-[12px] text-muted">Unit price</p>
                      <p className="text-code text-ink">
                        ${item.ticketUnitPrice}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-muted">Total snapshot</p>
                      <p className="text-code font-medium text-ink">
                        ${item.totalPrice}
                      </p>
                    </div>
                    <div>
                      <p className="text-[12px] text-muted">Booked at</p>
                      <p className="text-code text-ink">
                        {formatEventDateTime(item.bookedAt)}
                      </p>
                    </div>
                  </div>
                  {item.cancelledAt ? (
                    <p className="mt-3 border-t border-hairline pt-2 text-[13px] text-muted">
                      Cancelled on{" "}
                      <span className="text-code text-ink">
                        {formatEventDateTime(item.cancelledAt)}
                      </span>
                    </p>
                  ) : null}
                </Card>

                {itemError ? (
                  <p
                    role="alert"
                    className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
                  >
                    {itemError}
                  </p>
                ) : null}

                {item.canCancel ? (
                  isConfirming ? (
                    <ConfirmActionPanel
                      title="Cancel booking"
                      description={`Release all ${item.tickets} ticket(s) for ${item.event.name}? Whole-booking cancellation cannot be undone.`}
                      confirmLabel="Confirm cancellation"
                      cancelLabel="Keep booking"
                      pendingLabel="Cancelling..."
                      isPending={cancelMutation.isPending}
                      onCancel={() => {
                        setPendingCancelId(null);
                      }}
                      onConfirm={() => {
                        void handleConfirmCancel(item.id);
                      }}
                    />
                  ) : (
                    <div className="flex justify-end">
                      <Button
                        variant="secondary"
                        onClick={() => {
                          setActionError(null);
                          setPendingCancelId(item.id);
                        }}
                      >
                        Cancel booking
                      </Button>
                    </div>
                  )
                ) : null}
              </Card>
            );
          })}
        </div>
      )}
    </section>
  );
}
