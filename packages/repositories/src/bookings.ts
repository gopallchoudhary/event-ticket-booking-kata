import {
  assertBookable,
  totalPrice,
  type AllocationState,
  type BookingCommand,
  type BookingRecord,
  type BookingRepository,
  type BookingResult,
} from "@repo/services";
import type { Write, Tx } from "./tx";

type Decision = AllocationState & { at: Date; price: string | null };
type Stored = Omit<BookingRecord, "bookedAt" | "cancelledAt"> & {
  bookedAt: Date;
  cancelledAt: Date | null;
};
function snapshot(row: Stored): BookingRecord {
  return {
    ...row,
    ticketUnitPrice: totalPrice(row.ticketUnitPrice, 1),
    totalPrice: totalPrice(row.totalPrice, 1),
    bookedAt: row.bookedAt.toISOString(),
    cancelledAt: row.cancelledAt?.toISOString() ?? null,
  };
}

async function existing(
  tx: Tx,
  { userId, key }: BookingCommand,
): Promise<BookingResult | undefined> {
  const [row] = await tx.$queryRaw<
    Stored[]
  >`SELECT id,"userId","eventId",tickets,"ticketUnitPrice"::text,"totalPrice"::text,status::text,"bookedAt","cancelledAt" FROM bookings WHERE "userId"=${userId}::uuid AND "idempotencyKey"=${key}`;
  if (row) return { kind: "existing", booking: snapshot(row) };
}

export class PrismaBookings implements BookingRepository {
  constructor(private readonly write: Write) {}
  allocate(input: BookingCommand): Promise<BookingResult> {
    return this.write((tx) => this.reserve(tx, input));
  }
  private async reserve(tx: Tx, input: BookingCommand): Promise<BookingResult> {
    const { eventId, userId, tickets, key } = input;
    const prior = await existing(tx, input);
    if (prior) return prior;
    // Sample time in a new statement only after the event lock is held.
    await tx.$queryRaw`SELECT id FROM events WHERE id=${eventId}::uuid FOR UPDATE`;
    // A same-event winner may have consumed the last seat while we waited.
    const winner = await existing(tx, input);
    if (winner) return winner;
    const [decision] = await tx.$queryRaw<Decision[]>`
WITH instant AS MATERIALIZED (SELECT date_trunc('milliseconds',clock_timestamp()) AS at),
allocated AS (
 UPDATE events SET "seatsAvailable"="seatsAvailable"-${tickets}::integer
 FROM instant WHERE id=${eventId}::uuid AND "deletedAt" IS NULL
 AND "dateTime">instant.at AND "seatsAvailable">=${tickets}::integer
 RETURNING "ticketPrice"::text AS price
)
SELECT e."dateTime",e."deletedAt",e."seatsAvailable",instant.at,allocated.price
FROM instant LEFT JOIN events e ON e.id=${eventId}::uuid LEFT JOIN allocated ON true`;
    if (!decision) throw Error("Missing allocation decision");
    if (decision.price === null) {
      assertBookable(
        decision.dateTime ? decision : undefined,
        decision.at,
        tickets,
      );
      throw Error("Unexpected allocation rejection");
    }
    const total = totalPrice(decision.price, tickets);
    const [row] = await tx.$queryRaw<Stored[]>`
INSERT INTO bookings ("userId","eventId",tickets,"ticketUnitPrice","totalPrice",status,"idempotencyKey","bookedAt")
VALUES (${userId}::uuid,${eventId}::uuid,${tickets}::integer,${decision.price}::numeric,${total}::numeric,'CONFIRMED',${key},${decision.at}::timestamptz)
RETURNING id,"userId","eventId",tickets,"ticketUnitPrice"::text,"totalPrice"::text,status::text,"bookedAt","cancelledAt"`;
    if (!row) throw Error("Missing booking");
    return { kind: "created", booking: snapshot(row) };
  }
}
