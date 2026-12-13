import { snapshot, type Stored } from "./bookings";
type HistoryRow = Stored &
  Omit<HistoryEntry["event"], "dateTime" | "id"> & {
    dateTime: Date;
    deleted: boolean;
    at: Date;
  };
import type { DatabaseClient } from "@repo/db";
import type { HistoryRepository, HistoryEntry } from "@repo/services";
export class PrismaManagement implements HistoryRepository {
  constructor(private readonly db: DatabaseClient) {}
  async history(owner: string): Promise<HistoryEntry[]> {
    const rows = await this.db.$queryRaw<HistoryRow[]>`
SELECT b.id,b."userId",b."eventId",b.tickets,b."ticketUnitPrice"::text,
 b."totalPrice"::text,b.status::text,b."bookedAt",b."cancelledAt",
 e."eventCode",e.name,e.venue,e.category::text,e."dateTime",
 e."deletedAt" IS NOT NULL AS deleted, statement_timestamp() AS at
FROM bookings b JOIN events e ON e.id=b."eventId"
WHERE b."userId"=${owner}::uuid ORDER BY b."bookedAt" DESC,b.id DESC`;
    return rows.map(
      ({
        at,
        deleted,
        eventCode,
        name,
        venue,
        category,
        dateTime,
        ...row
      }) => ({
        booking: snapshot(row),
        at,
        deleted,
        event: {
          id: row.eventId,
          eventCode,
          name,
          venue,
          category,
          dateTime: dateTime.toISOString(),
        },
      }),
    );
  }
}
