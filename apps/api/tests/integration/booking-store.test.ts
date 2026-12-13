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

import { id, transaction } from "./fixtures";
it("rejects unavailable events without any mutation", () =>
  trial(async ({ db, input, book }) => {
    const where = { id: input.eventId };
    await expect(book({ eventId: id() })).rejects.toMatchObject({
      code: "EVENT_NOT_FOUND",
    });
    for (const [data, code] of [
      [{}, "INSUFFICIENT_SEATS"],
      [{ dateTime: new Date(0) }, "EVENT_ALREADY_STARTED"],
      [{ deletedAt: new Date() }, "EVENT_NOT_FOUND"],
    ] as const) {
      const before = await db.event.update({ where, data });
      await expect(book({ tickets: 5 })).rejects.toMatchObject({ code });
      expect(await db.event.findUnique({ where })).toEqual(before);
      await inventory(db, input.eventId, 4, 0);
    }
  }));

it("rolls back a failed insert and preserves inventory after sellout", () =>
  trial(async ({ db, input, book }) => {
    await expect(book({ userId: id() })).rejects.toMatchObject({
      code: "P2010",
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: "23503",
            constraint: { index: "bookings_userId_fkey" },
          },
        },
      },
    });
    await inventory(db, input.eventId, 4, 0);
    await book({ tickets: 4 });
    await expect(book({ key: id(), tickets: 1 })).rejects.toMatchObject({
      code: "INSUFFICIENT_SEATS",
    });
    await inventory(db, input.eventId, 0, 1);
  }));

it("binds only committed keys across owner and status changes", () =>
  trial(async ({ db, input, book, events, second }) => {
    await expect(book({ tickets: 5 })).rejects.toMatchObject({
      code: "INSUFFICIENT_SEATS",
    });
    await events.addSeats(input.eventId, 1);
    const first = await book({ tickets: 5 });
    await db.event.update({
      where: { id: input.eventId },
      data: { ticketPrice: 0, dateTime: new Date(0) },
    });
    expect(await book({ tickets: 5 })).toEqual({ ...first, kind: "existing" });
    await inventory(db, input.eventId, 0, 1);
    await transaction(async (c) => {
      await c.query(
        `UPDATE bookings SET status='CANCELLED',"cancelledAt"=now() WHERE id=$1`,
        [first.booking.id],
      );
      await c.query(
        'UPDATE events SET "seatsAvailable"=5,"deletedAt"=now() WHERE id=$1',
        [input.eventId],
      );
    }, true);
    expect((await book({ tickets: 5 })).booking.status).toBe("CANCELLED");
    await inventory(db, input.eventId, 5, 0);
    await expect(book()).rejects.toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
    });
    await expect(book({ userId: second })).rejects.toMatchObject({
      code: "EVENT_NOT_FOUND",
    });
  }));

import { waitForBlocked } from "./auth-fixture";
import { bookingSql } from "./fixtures";
it("rechecks the last seat key after blocking", () =>
  trial(async ({ db, input, book }) => {
    let attempts: Promise<unknown>[] = [];
    await transaction(async (c) => {
      await c.query('UPDATE events SET "seatsAvailable"=0 WHERE id=$1', [
        input.eventId,
      ]);
      await c.query(bookingSql, [
        id(),
        input.userId,
        input.eventId,
        4,
        "CONFIRMED",
        input.key,
        null,
      ]);
      attempts = [4, 2].map((tickets) => book({ tickets }).catch((e) => e));
      await waitForBlocked(c, 2);
    }, true);
    expect(await Promise.all(attempts)).toMatchObject([
      { kind: "existing" },
      { code: "IDEMPOTENCY_CONFLICT" },
    ]);
    await inventory(db, input.eventId, 0, 1);
  }));

it.each([true, false])(
  "arbitrates cross-event keys when rival commit is %s",
  (commit) =>
    trial(async ({ db, input, book, other }) => {
      let contender: Promise<unknown> | undefined;
      await transaction(async (c) => {
        await c.query('UPDATE events SET "seatsAvailable"=2 WHERE id=$1', [
          other,
        ]);
        await c.query(bookingSql, [
          id(),
          input.userId,
          other,
          2,
          "CONFIRMED",
          input.key,
          null,
        ]);
        contender = book().catch((e) => e);
        await waitForBlocked(c, 1);
      }, commit);
      expect(await contender).toMatchObject(
        commit ? { code: "IDEMPOTENCY_CONFLICT" } : { kind: "created" },
      );
      await inventory(db, input.eventId, commit ? 4 : 2, commit ? 0 : 1);
      await inventory(db, other, commit ? 2 : 4, commit ? 1 : 0);
    }),
);

it(
  "recovers after a bounded lock timeout",
  () =>
    trial(async ({ db, input, book }) => {
      await transaction(async (c) => {
        await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
          input.eventId,
        ]);
        const pending = book();
        await waitForBlocked(c, 1);
        await expect(pending).rejects.toMatchObject({
          code: "EVENTS_UNAVAILABLE",
        });
      });
      await inventory(db, input.eventId, 4, 0);
      await book();
      await inventory(db, input.eventId, 2, 1);
    }),
  10000,
);

import { createDbWrite } from "../../src/common/utils/db-write";
it("configures the booking writer with a transaction-local lock budget", () =>
  trial(async ({ db }) => {
    const writer = createDbWrite(db, "booking");
    const [settings] = await writer(
      (tx) =>
        tx.$queryRaw<
          { budget: string; isolation: string }[]
        >`SELECT current_setting('lock_timeout') AS budget, current_setting('transaction_isolation') AS isolation`,
    );
    expect(settings).toEqual({ budget: "1s", isolation: "read committed" });
  }));

async function capacity(quantity: number, demand: number, expected: number) {
  await trial(async ({ input, db, book, events }) => {
    if (demand === 20) await events.addSeats(input.eventId, 6);
    let results: Promise<PromiseSettledResult<unknown>[]> | undefined;
    await transaction(async (c) => {
      await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
        input.eventId,
      ]);
      results = Promise.allSettled(
        Array.from({ length: demand }, () =>
          book({ tickets: quantity, key: id() }),
        ),
      );
      await waitForBlocked(c, 2);
    });
    const outcomes = await results;
    expect(outcomes?.filter((x) => x.status === "fulfilled")).toHaveLength(
      expected,
    );
    for (const outcome of outcomes ?? [])
      if (outcome.status === "rejected")
        expect(outcome.reason).toMatchObject({ code: "INSUFFICIENT_SEATS" });
    await inventory(
      db,
      input.eventId,
      (demand === 20 ? 10 : 4) - expected * quantity,
      expected,
    );
  });
}
it("serializes competing groups of three", () => capacity(3, 2, 1));
it("fills capacity with groups of two", () => capacity(2, 2, 2));

it(
  "sells exactly ten of twenty competing requests",
  () => capacity(1, 20, 10),
  15000,
);

it("samples the revised cutoff after waiting for a locked event", () =>
  trial(async ({ db, input, book }) => {
    await db.event.findUniqueOrThrow({ where: { id: input.eventId } });
    let result: Promise<unknown> | undefined;
    await transaction(async (c) => {
      await c.query(
        `UPDATE events SET "dateTime"=clock_timestamp()+interval '500 milliseconds' WHERE id=$1`,
        [input.eventId],
      );
      result = book().catch((error) => error);
      await waitForBlocked(c, 1);
      const started = async () =>
        (
          await c.query(
            'SELECT "dateTime"<=clock_timestamp() AS started FROM events WHERE id=$1',
            [input.eventId],
          )
        ).rows[0].started;
      expect(await started()).toBe(false);
      const deadline = Date.now() + 900;
      while (!(await started())) {
        if (Date.now() > deadline)
          throw Error("Database clock did not reach cutoff");
      }
    }, true);
    expect(await result).toMatchObject({ code: "EVENT_ALREADY_STARTED" });
    await inventory(db, input.eventId, 4, 0);
  }));

import { PrismaBookings, PrismaEvents, type Write } from "@repo/repositories";
import { Bookings } from "@repo/services";
type AdminAction = (events: PrismaEvents, eventId: string) => Promise<unknown>;
async function raceAdmin(
  firstBooking: boolean,
  action: AdminAction,
  verify: (
    result: unknown,
    data: Parameters<Parameters<typeof trial>[0]>[0],
  ) => Promise<void>,
) {
  await trial(async (data) => {
    const { db, input, book, events } = data;
    let second: Promise<unknown> | undefined;
    const hold: Write = (work) =>
      createDbWrite(
        db,
        firstBooking ? "booking" : undefined,
      )(async (tx) => {
        const value = await work(tx);
        second = (firstBooking ? action(events, input.eventId) : book()).catch(
          (error) => error,
        );
        const deadline = Date.now() + 900;
        while (Date.now() < deadline) {
          const [row] = await tx.$queryRaw<
            { waiting: boolean }[]
          >`SELECT EXISTS (SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
          if (row?.waiting) return value;
        }
        throw Error("Concurrent operation did not block");
      });
    if (firstBooking) await new Bookings(new PrismaBookings(hold)).book(input);
    else await action(new PrismaEvents(db, hold), input.eventId);
    await verify(await second, data);
  });
}
it.each([true, false])("captures one price with booking first %s", (first) =>
  raceAdmin(
    first,
    (events, id) => events.update(id, { ticketPrice: "25.00" }),
    async (result, { db, input, events }) => {
      expect(result).not.toBeInstanceOf(Error);
      await events.update(input.eventId, { ticketPrice: "30.00" });
      const row = await db.booking.findFirstOrThrow({
        where: { eventId: input.eventId },
      });
      expect([
        row.ticketUnitPrice.toFixed(2),
        row.totalPrice.toFixed(2),
      ]).toEqual(first ? ["19.99", "39.98"] : ["25.00", "50.00"]);
      await inventory(db, input.eventId, 2, 1);
    },
  ),
);

it.each([true, false])("preserves added seats with booking first %s", (first) =>
  raceAdmin(
    first,
    (events, id) => events.addSeats(id, 3),
    async (result, { db, input }) => {
      expect(result).not.toBeInstanceOf(Error);
      await inventory(db, input.eventId, 5, 1);
    },
  ),
);
it.each([true, false])("coordinates deletion with booking first %s", (first) =>
  raceAdmin(
    first,
    (events, id) => events.softDelete(id),
    async (result, { db, input }) => {
      expect(result).toMatchObject({
        code: first ? "EVENT_HAS_CONFIRMED_BOOKINGS" : "EVENT_NOT_FOUND",
      });
      expect(
        (await db.event.findUniqueOrThrow({ where: { id: input.eventId } }))
          .deletedAt === null,
      ).toBe(first);
      await inventory(db, input.eventId, first ? 2 : 4, first ? 1 : 0);
    },
  ),
);
