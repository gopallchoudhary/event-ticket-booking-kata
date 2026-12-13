import { withBookingRetry, snapshot, type Stored } from "./bookings";
import { BookingFailure } from "@repo/services";
import type { CancellationRepository, BookingRecord } from "@repo/services";
import type { Write } from "./tx";
export class PrismaCancellations implements CancellationRepository {
  constructor(private readonly write: Write) {}
  async cancelOwned(owner: string, id: string): Promise<BookingRecord> {
    return withBookingRetry(() =>
      this.write(async (tx) => {
        const [link] = await tx.$queryRaw<
          { eventId: string }[]
        >`SELECT "eventId" FROM bookings WHERE id=${id}::uuid AND "userId"=${owner}::uuid`;
        if (!link) throw new BookingFailure("BOOKING_NOT_FOUND");
        const { eventId } = link;
        // All inventory writers serialize on the event before touching a booking.
        const [event] = await tx.$queryRaw<
          { deletedAt: Date | null }[]
        >`SELECT "deletedAt" FROM events WHERE id=${eventId}::uuid FOR UPDATE`;
        const [locked] = await tx.$queryRaw<{ status: string }[]>`
 SELECT status::text FROM bookings
 WHERE id=${id}::uuid AND "eventId"=${eventId}::uuid AND "userId"=${owner}::uuid FOR UPDATE`;
        if (!locked) throw new BookingFailure("BOOKING_NOT_FOUND");
        if (locked.status === "CANCELLED")
          throw new BookingFailure("BOOKING_ALREADY_CANCELLED");
        if (!event || event.deletedAt)
          throw Error("Inconsistent booking event");
        // The decision clock must be sampled after BOTH waits.
        const [changed] = await tx.$queryRaw<Stored[]>`
 WITH instant AS MATERIALIZED (SELECT date_trunc('milliseconds',clock_timestamp()) AS at)
 UPDATE bookings b SET status='CANCELLED',"cancelledAt"=instant.at
 FROM events e,instant
 WHERE b.id=${id}::uuid AND b."userId"=${owner}::uuid
 AND b."eventId"=${eventId}::uuid AND b.status='CONFIRMED'
 AND e.id=b."eventId" AND e."deletedAt" IS NULL AND e."dateTime">instant.at
 RETURNING b.id,b."userId",b."eventId",b.tickets,b."ticketUnitPrice"::text,
 b."totalPrice"::text,b.status::text,b."bookedAt",b."cancelledAt"`;
        if (!changed) throw new BookingFailure("EVENT_ALREADY_STARTED");
        const restored = await tx.$queryRaw<{ id: string }[]>`
 UPDATE events SET "seatsAvailable"="seatsAvailable"+${changed.tickets}::integer
 WHERE id=${eventId}::uuid RETURNING id`;
        if (restored.length !== 1) throw Error("Inventory restoration failed");
        return snapshot(changed);
      }),
    );
  }
}
