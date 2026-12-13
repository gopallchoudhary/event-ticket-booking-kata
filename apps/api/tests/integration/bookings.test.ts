import { expect, it } from "vitest";
import { columns } from "./catalog";
import {
  transaction,
  addUser,
  addEvent,
  booking,
  bookingSql,
  id,
  rejects,
} from "./fixtures";
it("restricts booking references, status, quantity and cancellation time", async () => {
  await columns("bookings", {
    userId: "uuid",
    eventId: "uuid",
    tickets: "int4",
    ticketUnitPrice: "numeric",
    totalPrice: "numeric",
    status: "BookingStatus",
    idempotencyKey: "text",
    bookedAt: "timestamptz",
    cancelledAt: "timestamptz?",
  });
  await transaction(async (c) => {
    const user = await addUser(c),
      event = await addEvent(c);
    for (const [field, value, code] of [
      [1, id(), "23503"],
      [2, id(), "23503"],
      [3, 0, "23514"],
      [3, -1, "23514"],
      [3, "1.5", "22P02"],
      [4, "INVALID", "22P02"],
      [4, "CANCELLED", "23514"],
      [5, null, "23502"],
      [6, "2027-01-01Z", "23514"],
    ] as const) {
      const args = booking(user, event);
      args[field] = value;
      await rejects(c, bookingSql, args, code);
    }
    const row = booking(user, event);
    await c.query(bookingSql, row);
    await rejects(c, "DELETE FROM users WHERE id=$1", [user], "23503");
    await rejects(c, "DELETE FROM events WHERE id=$1", [event], "23503");
    expect(
      (
        await c.query(
          'SELECT "userId","eventId",status,tickets FROM bookings WHERE id=$1',
          [row[0]],
        )
      ).rows,
    ).toEqual([
      { userId: user, eventId: event, status: "CONFIRMED", tickets: 3 },
    ]);
    await c.query(
      `UPDATE bookings SET status='CANCELLED',"cancelledAt"=now() WHERE id=$1`,
      [row[0]],
    );
    const indexes = (
      await c.query(
        "SELECT indexdef FROM pg_indexes WHERE tablename='bookings'",
      )
    ).rows;
    for (const index of ['("userId", "bookedAt", id)', '("eventId", status)'])
      expect(indexes).toContainEqual({
        indexdef: expect.stringContaining(index),
      });
  });
});
import { invalidPrices } from "./fixtures";
it("enforces exact snapshot amounts and preserves history", () =>
  transaction(async (c) => {
    const user = await addUser(c),
      event = await addEvent(c),
      row = booking(user, event);
    await c.query(bookingSql, row);
    for (const field of ["ticketUnitPrice", "totalPrice"])
      for (const price of invalidPrices) {
        await rejects(
          c,
          `UPDATE bookings SET "${field}"=$1 WHERE id=$2`,
          [price, row[0]],
          "23514",
        );
      }
    await rejects(
      c,
      'UPDATE bookings SET "totalPrice"=59.98 WHERE id=$1',
      [row[0]],
      "23514",
    );
    await c.query(
      `UPDATE bookings SET status='CANCELLED',"cancelledAt"=now() WHERE id=$1`,
      [row[0]],
    );
    await c.query(
      'UPDATE events SET "ticketPrice"=25,"deletedAt"=now() WHERE id=$1',
      [event],
    );
    expect(
      (
        await c.query(
          'SELECT "ticketUnitPrice","totalPrice",tickets,status FROM bookings WHERE "userId"=$1 AND "eventId"=$2',
          [user, event],
        )
      ).rows,
    ).toEqual([
      {
        ticketUnitPrice: "19.99",
        totalPrice: "59.97",
        tickets: 3,
        status: "CANCELLED",
      },
    ]);
  }));
