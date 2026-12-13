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
    const pattern = filter.q ? escapeLike(filter.q) : null;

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
        AND (${from}::timestamptz IS NULL OR "dateTime" >= ${from}::timestamptz)
        AND (${to}::timestamptz IS NULL OR "dateTime" <= ${to}::timestamptz)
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

  async update(_id: string, _data: UpdateEventData): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async addSeats(_id: string, _quantity: number): Promise<EventRecord> {
    throw new Error("Not implemented");
  }

  async softDelete(_id: string): Promise<void> {
    throw new Error("Not implemented");
  }
}
