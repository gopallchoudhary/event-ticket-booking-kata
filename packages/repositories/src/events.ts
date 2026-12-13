import type { DatabaseClient } from "@repo/db";
import {
  type CreateEventData,
  type EventCategory,
  EventFailure,
  type EventFilter,
  type EventRecord,
  type EventRepository,
  type UpdateEventData,
} from "@repo/services";
import type { Write } from "./tx";

type EventRow = {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: Date;
  ticketPrice: string;
  totalSeats: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
};

function toRecord(row: EventRow): EventRecord {
  return {
    id: row.id,
    eventCode: row.eventCode,
    name: row.name,
    venue: row.venue,
    category: row.category,
    dateTime: row.dateTime.toISOString(),
    ticketPrice: row.ticketPrice,
    totalSeats: row.totalSeats,
    seatsAvailable: row.seatsAvailable,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function escapeLike(value: string): string {
  return `%${value.replace(/[!%_]/g, "!$&")}%`;
}

function hasPgErrorCode(error: unknown, sqlState: string): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as {
    code?: unknown;
    cause?: unknown;
    meta?: {
      code?: unknown;
      driverAdapterError?: {
        cause?: {
          originalCode?: unknown;
        };
      };
    };
  };
  if (sqlState === "23505" && err.code === "P2002") return true;
  if (err.meta?.code === sqlState) return true;
  if (err.meta?.driverAdapterError?.cause?.originalCode === sqlState) {
    return true;
  }
  return err.cause ? hasPgErrorCode(err.cause, sqlState) : false;
}

export class PrismaEvents implements EventRepository {
  constructor(
    private readonly db: Pick<DatabaseClient, "$queryRaw">,
    private readonly write: Write,
  ) {}

  async list(filter: EventFilter): Promise<EventRecord[]> {
    const includePast = Boolean(filter.includePast);
    const category = filter.category ?? null;
    const from = filter.from ?? null;
    const to = filter.to ?? null;
    const maxPrice = filter.maxPrice ?? null;
    const minPrice = filter.minPrice ?? null;
    const pattern = filter.q ? escapeLike(filter.q) : null;
    const venue = filter.venue ? escapeLike(filter.venue) : null;
    const name = filter.name ? escapeLike(filter.name) : null;

    const rows = await this.db.$queryRaw<EventRow[]>`
      SELECT
        id,
        "eventCode",
        name,
        venue,
        category::text AS category,
        "dateTime",
        to_char(round("ticketPrice", 2), 'FM999999999990.00') AS "ticketPrice",
        "totalSeats",
        "seatsAvailable",
        "createdAt",
        "updatedAt"
      FROM events
      WHERE "deletedAt" IS NULL
        AND (${includePast}::boolean OR "dateTime" > clock_timestamp())
        AND (${category}::text IS NULL OR category = ${category}::"Category")
        AND (${name}::text IS NULL OR name ILIKE ${name} ESCAPE '!')
        AND (${venue}::text IS NULL OR venue ILIKE ${venue} ESCAPE '!')
        AND (${from}::timestamptz IS NULL OR "dateTime" >= ${from}::timestamptz)
        AND (${to}::timestamptz IS NULL OR "dateTime" <= ${to}::timestamptz)
        AND (${maxPrice}::numeric IS NULL OR "ticketPrice" <= ${maxPrice}::numeric)
        AND (${minPrice}::numeric IS NULL OR "ticketPrice" >= ${minPrice}::numeric)
        AND (
          ${pattern}::text IS NULL
          OR name ILIKE ${pattern} ESCAPE '!'
          OR venue ILIKE ${pattern} ESCAPE '!'
          OR "eventCode" ILIKE ${pattern} ESCAPE '!'
        )
      ORDER BY "dateTime" ASC, id ASC
    `;
    return rows.map(toRecord);
  }

  async findById(id: string): Promise<EventRecord | null> {
    const [row] = await this.db.$queryRaw<EventRow[]>`
      SELECT
        id,
        "eventCode",
        name,
        venue,
        category::text AS category,
        "dateTime",
        to_char(round("ticketPrice", 2), 'FM999999999990.00') AS "ticketPrice",
        "totalSeats",
        "seatsAvailable",
        "createdAt",
        "updatedAt"
      FROM events
      WHERE id = ${id}::uuid AND "deletedAt" IS NULL
    `;
    return row ? toRecord(row) : null;
  }

  async create(data: CreateEventData): Promise<EventRecord> {
    const [row] = await this.write(
      (tx) => tx.$queryRaw<EventRow[]>`
      INSERT INTO events(
        "eventCode",
        name,
        venue,
        category,
        "dateTime",
        "ticketPrice",
        "totalSeats",
        "seatsAvailable"
      )
      VALUES (
        ${data.eventCode},
        ${data.name},
        ${data.venue},
        ${data.category}::"Category",
        ${data.dateTime},
        ${data.ticketPrice}::numeric,
        ${data.totalSeats},
        ${data.totalSeats}
      )
      ON CONFLICT (lower(btrim("eventCode"))) DO NOTHING
      RETURNING
        id,
        "eventCode",
        name,
        venue,
        category::text AS category,
        "dateTime",
        to_char(round("ticketPrice", 2), 'FM999999999990.00') AS "ticketPrice",
        "totalSeats",
        "seatsAvailable",
        "createdAt",
        "updatedAt"
    `,
    );
    if (!row) {
      throw new EventFailure("EVENT_CODE_TAKEN", "Event code already exists.");
    }
    return toRecord(row);
  }

  async update(id: string, data: UpdateEventData): Promise<EventRecord> {
    try {
      const row = await this.write(async (tx) => {
        const [locked] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM events WHERE id = ${id}::uuid AND "deletedAt" IS NULL FOR UPDATE
        `;
        if (!locked) return null;

        const eventCode = data.eventCode ?? null;
        const name = data.name ?? null;
        const venue = data.venue ?? null;
        const category = data.category ?? null;
        const dateTime = data.dateTime ?? null;
        const ticketPrice = data.ticketPrice ?? null;

        const [updated] = await tx.$queryRaw<EventRow[]>`
          UPDATE events
          SET
            "eventCode" = COALESCE(${eventCode}::text, "eventCode"),
            name = COALESCE(${name}::text, name),
            venue = COALESCE(${venue}::text, venue),
            category = COALESCE(${category}::"Category", category),
            "dateTime" = COALESCE(${dateTime}::timestamptz, "dateTime"),
            "ticketPrice" = COALESCE(${ticketPrice}::numeric, "ticketPrice")
          WHERE id = ${id}::uuid AND "deletedAt" IS NULL
          RETURNING
            id,
            "eventCode",
            name,
            venue,
            category::text AS category,
            "dateTime",
            to_char(round("ticketPrice", 2), 'FM999999999990.00') AS "ticketPrice",
            "totalSeats",
            "seatsAvailable",
            "createdAt",
            "updatedAt"
        `;
        return updated ?? null;
      });
      if (!row) {
        throw new EventFailure("EVENT_NOT_FOUND", "Event not found.");
      }
      return toRecord(row);
    } catch (error) {
      if (hasPgErrorCode(error, "23505")) {
        throw new EventFailure(
          "EVENT_CODE_TAKEN",
          "Event code already exists.",
        );
      }
      throw error;
    }
  }

  async addSeats(id: string, quantity: number): Promise<EventRecord> {
    try {
      const row = await this.write(async (tx) => {
        const [locked] = await tx.$queryRaw<
          { id: string; upcoming: boolean }[]
        >`
          SELECT id, ("dateTime" > clock_timestamp()) AS upcoming
          FROM events
          WHERE id = ${id}::uuid AND "deletedAt" IS NULL
          FOR UPDATE
        `;
        if (!locked) {
          throw new EventFailure("EVENT_NOT_FOUND", "Event not found.");
        }
        if (!locked.upcoming) {
          throw new EventFailure(
            "EVENT_ALREADY_STARTED",
            "Cannot add seats after an event has started.",
          );
        }
        const [updated] = await tx.$queryRaw<EventRow[]>`
          UPDATE events
          SET
            "totalSeats" = "totalSeats" + ${quantity}::integer,
            "seatsAvailable" = "seatsAvailable" + ${quantity}::integer
          WHERE id = ${id}::uuid AND "deletedAt" IS NULL
          RETURNING
            id,
            "eventCode",
            name,
            venue,
            category::text AS category,
            "dateTime",
            to_char(round("ticketPrice", 2), 'FM999999999990.00') AS "ticketPrice",
            "totalSeats",
            "seatsAvailable",
            "createdAt",
            "updatedAt"
        `;
        if (!updated) {
          throw new EventFailure("EVENT_NOT_FOUND", "Event not found.");
        }
        return updated;
      });
      return toRecord(row);
    } catch (error) {
      if (hasPgErrorCode(error, "22003")) {
        throw new EventFailure(
          "VALIDATION_ERROR",
          "Seat capacity exceeds supported limit.",
        );
      }
      throw error;
    }
  }

  async softDelete(id: string): Promise<void> {
    await this.write(async (tx) => {
      const [locked] = await tx.$queryRaw<
        { id: string; deletedAt: Date | null }[]
      >`
        SELECT id, "deletedAt" FROM events WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (!locked || locked.deletedAt !== null) {
        throw new EventFailure("EVENT_NOT_FOUND", "Event not found.");
      }
      const confirmed = await tx.$queryRaw<{ present: number }[]>`
        SELECT 1 AS present
        FROM bookings
        WHERE "eventId" = ${id}::uuid AND status = 'CONFIRMED'
        LIMIT 1
      `;
      if (confirmed.length > 0) {
        throw new EventFailure(
          "EVENT_HAS_CONFIRMED_BOOKINGS",
          "Cannot delete an event with confirmed bookings.",
        );
      }
      await tx.$queryRaw`
        UPDATE events
        SET "deletedAt" = clock_timestamp()
        WHERE id = ${id}::uuid AND "deletedAt" IS NULL
      `;
    });
  }
}
