import { it, expect } from "vitest";
import { trial, inventory } from "./booking-fixture";
it("commits an exact sellout and free booking", () =>
  trial(async ({ db, input, book, other }) => {
    const { booking, kind } = await book({ tickets: 4 });
    expect(kind).toBe("created");
    expect(booking).toMatchObject({
      userId: input.userId,
      eventId: input.eventId,
      tickets: 4,
      status: "CONFIRMED",
      ticketUnitPrice: "19.99",
      totalPrice: "79.96",
      cancelledAt: null,
    });
    const row = await db.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(row.bookedAt.toISOString()).toBe(booking.bookedAt);
    expect(row.totalPrice.toFixed(2)).toBe("79.96");
    await inventory(db, input.eventId, 0, 1);
    await db.event.update({ where: { id: other }, data: { ticketPrice: 0 } });
    expect(
      (await book({ eventId: other, key: "free", tickets: 1 })).booking,
    ).toMatchObject({ totalPrice: "0.00", ticketUnitPrice: "0.00" });
    await inventory(db, other, 3, 1);
  }));
