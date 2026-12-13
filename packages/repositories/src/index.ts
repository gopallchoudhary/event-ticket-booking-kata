import type { DatabaseProbe } from "@repo/services";
import type { DatabaseClient } from "@repo/db";
export class PrismaDatabaseProbe implements DatabaseProbe {
  constructor(private readonly db: DatabaseClient) {}
  async check() {
    await this.db.$queryRaw`
      SELECT u.id, u.name,u.email,u."passwordHash",u.role,u."createdAt",u."updatedAt",
      s.id,s."userId",s."refreshTokenHash",s."expiresAt",s."revokedAt",s."createdAt",s."updatedAt",
      e.id,e."eventCode",e.name,e.venue,e.category,e."dateTime",e."ticketPrice",e."totalSeats",e."seatsAvailable",e."createdAt",e."updatedAt",e."deletedAt",
      b.id,b."userId",b."eventId",b.tickets,b."ticketUnitPrice",b."totalPrice",b.status,b."idempotencyKey",b."bookedAt",b."cancelledAt",b."updatedAt"
      FROM users u, sessions s, events e, bookings b LIMIT 0`;
  }
}
export * from "./auth";
export * from "./events";
export * from "./tx";

export * from "./bookings";

export * from "./management";

export * from "./cancellation";
