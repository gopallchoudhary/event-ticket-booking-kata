import {
  BookingFailure,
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
export type Stored = Omit<BookingRecord, "bookedAt" | "cancelledAt"> & {
  bookedAt: Date;
  cancelledAt: Date | null;
};
export function snapshot(row: Stored): BookingRecord {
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

function field(value: unknown, key: string): unknown {
  return value && typeof value === "object"
    ? Object.getOwnPropertyDescriptor(value, key)?.value
    : undefined;
}
function failureCode(error: unknown): string {
  const meta = field(error, "meta");
  const cause = field(field(meta, "driverAdapterError"), "cause");
  return String(
    field(cause, "originalCode") ?? field(meta, "code") ?? field(error, "code"),
  );
}
class DuplicateKey extends Error {}

export class PrismaBookings implements BookingRepository {
  constructor(private readonly write: Write) {}
  async allocate(input: BookingCommand): Promise<BookingResult> {
    return withBookingRetry(() => this.attempt(input));
  }
  private async attempt(input: BookingCommand): Promise<BookingResult> {
    try {
      return await this.write((tx) => this.reserve(tx, input));
    } catch (error) {
      if (!(error instanceof DuplicateKey)) throw error;
      // The losing transaction must roll back its deduction before reading the winner.
      const winner = await this.write((tx) => existing(tx, input));
      if (!winner) throw Error("Missing key owner", { cause: error });
      return winner;
    }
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
ON CONFLICT ("userId","idempotencyKey") DO NOTHING
RETURNING id,"userId","eventId",tickets,"ticketUnitPrice"::text,"totalPrice"::text,status::text,"bookedAt","cancelledAt"`;
    if (!row) throw new DuplicateKey();
    return { kind: "created", booking: snapshot(row) };
  }
}
export async function withBookingRetry<T>(work: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      const code = failureCode(error);
      const aborted = ["40P01", "40001", "P2034"].includes(code);
      if (aborted && attempt === 0) continue;
      if (
        aborted ||
        [
          "55P03",
          "57014",
          "P2028",
          "P1001",
          "P1002",
          "P1017",
          "P2024",
          "ECONNRESET",
          "ETIMEDOUT",
          "ECONNREFUSED",
        ].includes(code)
      )
        throw new BookingFailure("EVENTS_UNAVAILABLE");
      throw error;
    }
  }
}
