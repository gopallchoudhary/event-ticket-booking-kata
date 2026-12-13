export function totalPrice(unit: string, tickets: number) {
  const [whole, fraction = ""] = unit.split(".");
  const cents = BigInt(whole + fraction.padEnd(2, "0")) * BigInt(tickets);
  return String(cents / 100n) + "." + String(cents % 100n).padStart(2, "0");
}

export interface BookingCommand {
  userId: string;
  eventId: string;
  tickets: number;
  key: string;
}
export interface BookingRecord extends Omit<BookingCommand, "key"> {
  id: string;
  ticketUnitPrice: string;
  totalPrice: string;
  bookedAt: string;
  status: "CONFIRMED" | "CANCELLED";
  cancelledAt: string | null;
}
export type BookingResult = {
  kind: "created" | "existing";
  booking: BookingRecord;
};
export interface BookingRepository {
  allocate(input: BookingCommand): Promise<BookingResult>;
}
export interface BookingService {
  book(input: BookingCommand): Promise<BookingResult>;
}
export class Bookings implements BookingService {
  constructor(private readonly repo: BookingRepository) {}
  async book(input: BookingCommand): Promise<BookingResult> {
    const result = await this.repo.allocate(input);
    if (
      result.kind === "existing" &&
      (result.booking.eventId !== input.eventId ||
        result.booking.tickets !== input.tickets)
    )
      throw new BookingFailure("IDEMPOTENCY_CONFLICT");
    return result;
  }
}

export class BookingFailure extends Error {
  constructor(
    readonly code:
      | "IDEMPOTENCY_CONFLICT"
      | "BOOKING_ALREADY_CANCELLED"
      | "BOOKING_NOT_FOUND"
      | "INSUFFICIENT_SEATS"
      | "EVENT_NOT_FOUND"
      | "EVENT_ALREADY_STARTED"
      | "EVENTS_UNAVAILABLE",
  ) {
    super(code);
  }
}

export interface AllocationState {
  dateTime: Date;
  deletedAt: Date | null;
  seatsAvailable: number;
}
export function assertBookable(
  event: AllocationState | undefined,
  at: Date,
  tickets: number,
): void {
  if (!event || event.deletedAt) throw new BookingFailure("EVENT_NOT_FOUND");
  if (event.dateTime <= at) throw new BookingFailure("EVENT_ALREADY_STARTED");
  if (event.seatsAvailable < tickets)
    throw new BookingFailure("INSUFFICIENT_SEATS");
}
