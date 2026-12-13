import { it, expect } from "vitest";
import { trial, inventory } from "./booking-fixture";
import { id, transaction } from "./fixtures";
import { BookingManagement } from "@repo/services";
import { PrismaManagement } from "@repo/repositories";
it("reads only owner rows in descending time and UUID order without inventory locks", () =>
  trial(async ({ input, db, second, book }) => {
    const service = new BookingManagement(new PrismaManagement(db));
    expect(await service.history(input.userId)).toEqual([]);
    const a = await book({ tickets: 1 });
    await book({ userId: second, tickets: 1 });
    const b = await book({ key: id(), tickets: 1 });
    const latest = await book({ key: id(), tickets: 1 });
    await db.booking.updateMany({
      where: { id: { in: [a.booking.id, b.booking.id] } },
      data: { bookedAt: new Date(0) },
    });
    const before = await db.event.update({
      where: { id: input.eventId },
      data: { dateTime: new Date(0) },
    });
    await transaction(async (c) => {
      await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
        input.eventId,
      ]);
      const rows = await service.history(input.userId);
      expect(rows.map((r) => r.id)).toEqual([
        latest.booking.id,
        ...[a.booking.id, b.booking.id].sort().reverse(),
      ]);
      expect(rows.every((r) => !r.canCancel)).toBe(true);
    });
    expect(await db.event.findUnique({ where: { id: input.eventId } })).toEqual(
      before,
    );
    await inventory(db, input.eventId, 0, 4);
  }));
