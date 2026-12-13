import {
  type BookingDto,
  bookingBody,
  type EventDto,
  type Profile,
} from "@repo/contracts";
import { CheckCircle2, Ticket } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { InputField } from "../../../components/ui/InputField";
import { buttonVariants } from "../../../components/ui/styles";
import { getApiErrorMessage } from "../../../lib/api-error";
import { formatEventDateTime } from "../../events/category-meta.data";
import type { BookingsApi } from "../bookings.api";
import { useBookTicketsMutation } from "../bookings.queries";

export type BookingCheckoutPanelProps = {
  event: EventDto;
  user: Profile;
  bookingsApi: BookingsApi;
};

function createIdempotencyKey(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `book-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Nested DESIGN.md booking checkout card with contract validation and per-attempt Idempotency-Key safety. */
export function BookingCheckoutPanel({
  event,
  user,
  bookingsApi,
}: BookingCheckoutPanelProps) {
  const [ticketsInput, setTicketsInput] = useState("1");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<BookingDto | null>(
    null,
  );
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey(),
  );
  const [prevEventId, setPrevEventId] = useState(event.id);
  const mutation = useBookTicketsMutation(bookingsApi);

  if (prevEventId !== event.id) {
    setPrevEventId(event.id);
    setTicketsInput("1");
    setValidationError(null);
    setConfirmedBooking(null);
    setIdempotencyKey(createIdempotencyKey());
  }

  function handleTicketsChange(nextValue: string) {
    setTicketsInput(nextValue);
    setValidationError(null);
    setConfirmedBooking(null);
    mutation.reset();
    setIdempotencyKey(createIdempotencyKey());
  }

  async function handleSubmit(formEvent: FormEvent) {
    formEvent.preventDefault();
    setValidationError(null);
    setConfirmedBooking(null);

    const trimmed = ticketsInput.trim();
    if (!/^\d+$/.test(trimmed)) {
      setValidationError("Enter a positive whole number of tickets.");
      return;
    }

    const parsed = bookingBody.safeParse({ tickets: Number(trimmed) });
    if (!parsed.success) {
      setValidationError("Ticket count must be a positive whole number.");
      return;
    }

    try {
      const booking = await mutation.mutateAsync({
        eventId: event.id,
        tickets: parsed.data.tickets,
        idempotencyKey,
      });
      setConfirmedBooking(booking);
      setIdempotencyKey(createIdempotencyKey());
    } catch {
      // Preserve idempotencyKey so transient 503 retries stay safe.
    }
  }

  const serverError = mutation.isError
    ? getApiErrorMessage(
        mutation.error,
        "Unable to reserve tickets right now. Please retry.",
      )
    : null;
  const activeAlert = validationError ?? serverError;

  return (
    <Card surface="white" padding="compact" className="space-y-5">
      <div className="space-y-1.5">
        <Badge tone="success" showDot>
          Eligible for booking
        </Badge>
        <p className="text-[14px] text-body">
          Signed in as{" "}
          <span className="font-medium text-ink">{user.email}</span>. Reserve
          tickets at the locked unit price of{" "}
          <span className="text-code text-ink">${event.ticketPrice}</span>.
        </p>
      </div>

      <form
        aria-label="Booking checkout"
        noValidate
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <InputField
            id="booking-tickets"
            label="Tickets"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            value={ticketsInput}
            onChange={(e) => handleTicketsChange(e.target.value)}
            disabled={mutation.isPending}
          />
          <Button
            type="submit"
            variant="primary"
            disabled={mutation.isPending}
            className="w-full sm:w-auto"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            <span>
              {mutation.isPending ? "Reserving..." : "Reserve tickets"}
            </span>
          </Button>
        </div>

        {activeAlert ? (
          <p
            role="alert"
            className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
          >
            {activeAlert}
          </p>
        ) : null}
      </form>

      {confirmedBooking ? (
        <div
          role="status"
          className="space-y-3 rounded-lg border border-success/40 bg-success/10 p-4 text-ink"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 text-title-sm">
              <CheckCircle2 className="h-4 w-4 text-ink" aria-hidden="true" />
              <span>Booking confirmed</span>
            </div>
            <Badge tone="success" showDot>
              {confirmedBooking.status}
            </Badge>
          </div>

          <div className="grid gap-2 text-[14px] sm:grid-cols-3">
            <div>
              <p className="text-[12px] text-muted">Tickets reserved</p>
              <p className="text-code text-ink">
                {confirmedBooking.tickets} &times; $
                {confirmedBooking.ticketUnitPrice}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-muted">Total paid snapshot</p>
              <p className="text-code font-medium text-ink">
                ${confirmedBooking.totalPrice}
              </p>
            </div>
            <div>
              <p className="text-[12px] text-muted">Booked at</p>
              <p className="text-code text-ink">
                {formatEventDateTime(confirmedBooking.bookedAt)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
            <span className="text-code text-muted">{confirmedBooking.id}</span>
            <Link to="/dashboard" className={buttonVariants("secondary")}>
              View my bookings
            </Link>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
