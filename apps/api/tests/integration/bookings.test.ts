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
it("reserves exact keys across events and statuses per user", () =>
  transaction(async (c) => {
    const user = await addUser(c),
      event = await addEvent(c),
      key = "Key";
    await c.query(bookingSql, booking(user, event, key));
    await c.query(
      `UPDATE bookings SET status='CANCELLED',"cancelledAt"=now() WHERE "userId"=$1`,
      [user],
    );
    await rejects(
      c,
      bookingSql,
      booking(user, await addEvent(c), key),
      "23505",
    );
    await c.query(bookingSql, booking(user, event, "key"));
    await c.query(bookingSql, booking(await addUser(c), event, key));
  }));
it("observes a duplicate insert blocked until the winner commits", async () => {
  const run = id(),
    other = id(),
    key = id();
  let duplicate: Promise<unknown> | undefined;
  try {
    await transaction(async (c) => {
      await addUser(c, run);
      await addEvent(c, run);
    }, true);
    await transaction(async (first) => {
      const { pid } = (await first.query("SELECT pg_backend_pid() AS pid"))
        .rows[0];
      await first.query(bookingSql, booking(run, run, key, run));
      duplicate = transaction(async (second) => {
        await second.query(bookingSql, booking(run, run, key, other));
      }, true).catch((error) => error);
      await transaction(async (observer) => {
        const deadline = Date.now() + 2000;
        while (Date.now() < deadline) {
          await observer.query("SELECT pg_stat_clear_snapshot()");
          const blocked = await observer.query(
            "SELECT pid FROM pg_stat_get_activity(NULL) WHERE $1=ANY(pg_blocking_pids(pid))",
            [pid],
          );
          if (blocked.rowCount === 1) return;
        }
        expect.fail("No conflicting insert waited for the winner");
      });
    }, true);
    expect(await duplicate).toMatchObject({ code: "23505" });
    await transaction(async (c) => {
      expect(
        (await c.query('SELECT id FROM bookings WHERE "userId"=$1', [run]))
          .rows,
      ).toEqual([{ id: run }]);
    });
  } finally {
    await duplicate;
    await transaction(async (c) => {
      await c.query("DELETE FROM bookings WHERE id=ANY($1)", [[run, other]]);
      await c.query("DELETE FROM events WHERE id=$1", [run]);
      await c.query("DELETE FROM users WHERE id=$1", [run]);
    }, true);
  }
}, 12000);
