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

it("retains historical amounts and deleted event summaries", () =>
  trial(async ({ input, db, book, events }) => {
    const service = new BookingManagement(new PrismaManagement(db));
    const { booking } = await book({ tickets: 4 });
    const dateTime = new Date(Date.now() + 3600000);
    await events.update(input.eventId, {
      name: "Revised",
      venue: "New",
      dateTime,
      ticketPrice: "55.00",
    });
    const event = {
      name: "Revised",
      venue: "New",
      dateTime: dateTime.toISOString(),
    };
    expect(await service.history(input.userId)).toMatchObject([
      { ...booking, event, canCancel: true },
    ]);
    await transaction(async (c) => {
      await c.query(
        `UPDATE bookings SET status='CANCELLED',"cancelledAt"=now() WHERE id=$1`,
        [booking.id],
      );
      await c.query('UPDATE events SET "seatsAvailable"=4 WHERE id=$1', [
        input.eventId,
      ]);
    }, true);
    await events.softDelete(input.eventId);
    expect(await service.history(input.userId)).toMatchObject([
      {
        ...booking,
        event,
        status: "CANCELLED",
        cancelledAt: expect.any(String),
        canCancel: false,
      },
    ]);
  }));

import { PrismaCancellations } from "@repo/repositories";
import { createDbWrite } from "../../src/common/utils/db-write";
import type { DatabaseClient } from "@repo/db";
function cancellations(db: DatabaseClient) {
  return new PrismaCancellations(createDbWrite(db, "booking"));
}
it("conceals foreign and missing bookings without writes", () =>
  trial(async ({ input, db, book, second }) => {
    const { booking } = await book();
    const repo = cancellations(db);
    for (const role of ["USER", "ADMIN"] as const) {
      await db.user.update({ where: { id: second }, data: { role } });
      for (const target of [booking.id, id()])
        await expect(repo.cancelOwned(second, target)).rejects.toMatchObject({
          code: "BOOKING_NOT_FOUND",
        });
    }
    await inventory(db, input.eventId, 2, 1);
  }));

it("releases the exact quantity once and preserves history", () =>
  trial(async ({ db, book, input, second, events }) => {
    await events.addSeats(input.eventId, 2);
    const { booking } = await book({ tickets: 3 });
    const other = await book({ userId: second });
    await inventory(db, input.eventId, 1, 2);
    const result = await cancellations(db).cancelOwned(
      input.userId,
      booking.id,
    );
    expect(result).toEqual({
      ...booking,
      status: "CANCELLED",
      cancelledAt: expect.any(String),
    });
    const row = await db.booking.findUniqueOrThrow({
      where: { id: booking.id },
    });
    expect(row.cancelledAt?.toISOString()).toBe(result.cancelledAt);
    expect(row.idempotencyKey).toBe(input.key);
    expect((await book({ userId: second })).booking).toEqual(other.booking);
    await inventory(db, input.eventId, 4, 1);
  }));

it("prioritizes repeats over deletion and rejects late first attempts", () =>
  trial(async ({ input, db, book, other, events }) => {
    const repo = cancellations(db);
    const { booking } = await book();
    const cancel = () => repo.cancelOwned(input.userId, booking.id);
    const original = await cancel();
    for (const deleted of [false, true]) {
      if (deleted) await events.softDelete(input.eventId);
      await expect(cancel()).rejects.toMatchObject({
        code: "BOOKING_ALREADY_CANCELLED",
      });
      expect((await book()).booking).toEqual(original);
      await inventory(db, input.eventId, 4, 0);
    }
    const late = await book({ eventId: other, key: id() });
    await db.event.update({
      where: { id: other },
      data: { dateTime: new Date(0) },
    });
    await expect(
      repo.cancelOwned(input.userId, late.booking.id),
    ).rejects.toMatchObject({ code: "EVENT_ALREADY_STARTED" });
    await inventory(db, other, 2, 1);
  }));

it("rolls back status when inventory restoration violates the real constraint", () =>
  trial(async ({ input, db, book }) => {
    const { booking } = await book();
    const repo = new PrismaCancellations((work) =>
      createDbWrite(
        db,
        "booking",
      )(async (tx) => {
        await tx.$queryRaw`UPDATE events SET "seatsAvailable"="totalSeats" WHERE id=${input.eventId}::uuid RETURNING id`;
        return work(tx);
      }),
    );
    await expect(
      repo.cancelOwned(input.userId, booking.id),
    ).rejects.toMatchObject({
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: "23514",
            originalMessage: expect.stringContaining("valid_inventory"),
          },
        },
      },
    });
    expect((await book()).booking).toEqual(booking);
    await inventory(db, input.eventId, 2, 1);
    await cancellations(db).cancelOwned(input.userId, booking.id);
    await inventory(db, input.eventId, 4, 0);
  }));

import { waitForBlocked } from "./auth-fixture";
it(
  "recovers from cancellation lock timeout",
  () =>
    trial(async ({ db, input, book }) => {
      const { booking } = await book();
      const cancel = () =>
        cancellations(db).cancelOwned(input.userId, booking.id);
      await transaction(async (c) => {
        await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
          input.eventId,
        ]);
        const result = cancel().catch((e) => e);
        await waitForBlocked(c, 1);
        expect(await result).toMatchObject({ code: "EVENTS_UNAVAILABLE" });
      });
      await inventory(db, input.eventId, 2, 1);
      await cancel();
      await inventory(db, input.eventId, 4, 0);
    }),
  10000,
);

it.each(["event", "booking"])(
  "rejects cancellation crossing start during %s lock wait",
  (kind) =>
    trial(async ({ db, input, book, events }) => {
      const { booking } = await book();
      const service = new BookingManagement(new PrismaManagement(db));
      const hint = async () =>
        (await service.history(input.userId))[0]?.canCancel;
      expect(await hint()).toBe(true);
      const cancel = () =>
        cancellations(db).cancelOwned(input.userId, booking.id);
      if (kind === "booking")
        await transaction(async (c) => {
          await c.query(
            `UPDATE events SET "dateTime"=clock_timestamp()+interval '550 milliseconds' WHERE id=$1`,
            [input.eventId],
          );
        }, true);
      let result: Promise<unknown> | undefined;
      await transaction(async (c) => {
        if (kind === "booking")
          await c.query("SELECT id FROM bookings WHERE id=$1 FOR UPDATE", [
            booking.id,
          ]);
        else
          await c.query(
            `UPDATE events SET "dateTime"=clock_timestamp()+interval '550 milliseconds' WHERE id=$1`,
            [input.eventId],
          );
        result = cancel().catch((e) => e);
        await waitForBlocked(c, 1);
        const started = async () =>
          (
            await c.query(
              'SELECT clock_timestamp()>="dateTime" AS started FROM events WHERE id=$1',
              [input.eventId],
            )
          ).rows[0].started;
        expect(await started()).toBe(false);
        const deadline = Date.now() + 900;
        while (!(await started()))
          if (Date.now() > deadline) throw Error("Cutoff wait exceeded");
      }, true);
      expect(await result).toMatchObject({ code: "EVENT_ALREADY_STARTED" });
      expect(await hint()).toBe(false);
      await inventory(db, input.eventId, 2, 1);
      await events.update(input.eventId, {
        dateTime: new Date(Date.now() + 3600000),
      });
      expect(await hint()).toBe(true);
      await cancel();
      await inventory(db, input.eventId, 4, 0);
    }),
  10000,
);

import { PrismaEvents, type Write } from "@repo/repositories";
async function overlap(
  db: DatabaseClient,
  first: (write: Write) => Promise<unknown>,
  second: () => Promise<unknown>,
) {
  let pending: Promise<unknown> | undefined;
  const hold: Write = (work) =>
    createDbWrite(
      db,
      "booking",
    )(async (tx) => {
      const value = await work(tx);
      pending = second().catch((e) => e);
      const deadline = Date.now() + 900;
      while (Date.now() < deadline) {
        const [row] = await tx.$queryRaw<
          { waiting: boolean }[]
        >`SELECT EXISTS(SELECT FROM pg_locks WHERE NOT granted AND pg_backend_pid()=ANY(pg_blocking_pids(pid))) AS waiting`;
        if (row?.waiting) return value;
      }
      throw Error("Missing contention");
    });
  try {
    await first(hold);
    return await pending;
  } finally {
    await pending;
  }
}
it.each([true, false])(
  "serializes cancellations targeting same booking %s",
  (same) =>
    trial(async ({ db, input, book }) => {
      const a = await book();
      const b = await book({ key: id() });
      const result = await overlap(
        db,
        (w) =>
          new PrismaCancellations(w).cancelOwned(input.userId, a.booking.id),
        () =>
          cancellations(db).cancelOwned(
            input.userId,
            same ? a.booking.id : b.booking.id,
          ),
      );
      expect(result).toMatchObject(
        same ? { code: "BOOKING_ALREADY_CANCELLED" } : { status: "CANCELLED" },
      );
      await inventory(db, input.eventId, same ? 2 : 4, same ? 1 : 0);
    }),
);

it.each([true, false])(
  "races a sellout purchase with cancellation first %s",
  (first) =>
    trial(async ({ db, input, book }) => {
      const a = await book();
      await book({ key: id() });
      const cancel = () =>
        cancellations(db).cancelOwned(input.userId, a.booking.id);
      if (first) {
        const result = await overlap(
          db,
          (w) =>
            new PrismaCancellations(w).cancelOwned(input.userId, a.booking.id),
          () => book({ key: id() }),
        );
        expect(result).toMatchObject({ kind: "created" });
      } else {
        let pending: Promise<unknown> | undefined;
        await transaction(async (c) => {
          await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
            input.eventId,
          ]);
          pending = book({ key: id() }).catch((e) => e);
          await waitForBlocked(c, 1);
          const attempt = cancel().catch((error) => error);
          await waitForBlocked(c, 2);

          pending = Promise.all([pending, attempt]);
        });
        expect(await pending).toMatchObject([
          { code: "INSUFFICIENT_SEATS" },
          { status: "CANCELLED" },
        ]);
      }
      await inventory(db, input.eventId, first ? 0 : 2, first ? 2 : 1);
    }),
);

it.each([true, false])(
  "combines additions with cancellation first %s",
  (first) =>
    trial(async ({ db, input, book, events }) => {
      const a = await book();
      await book({ key: id() });
      const result = first
        ? await overlap(
            db,
            (w) =>
              new PrismaCancellations(w).cancelOwned(
                input.userId,
                a.booking.id,
              ),
            () => events.addSeats(input.eventId, 3),
          )
        : await overlap(
            db,
            (w) => new PrismaEvents(db, w).addSeats(input.eventId, 3),
            () => cancellations(db).cancelOwned(input.userId, a.booking.id),
          );
      expect(result).not.toBeInstanceOf(Error);
      await inventory(db, input.eventId, 5, 1);
    }),
);
it.each([true, false])(
  "coordinates deletion with cancellation first %s",
  (first) =>
    trial(async ({ db, input, book, events }) => {
      const { booking } = await book();
      const cancel = () =>
        cancellations(db).cancelOwned(input.userId, booking.id);
      if (first) {
        expect(
          await overlap(
            db,
            (w) =>
              new PrismaCancellations(w).cancelOwned(input.userId, booking.id),
            () => events.softDelete(input.eventId),
          ),
        ).toBeUndefined();
      } else {
        let results: Promise<unknown> | undefined;
        await transaction(async (c) => {
          await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
            input.eventId,
          ]);
          const deletion = events.softDelete(input.eventId).catch((e) => e);
          await waitForBlocked(c, 1);
          results = Promise.all([deletion, cancel().catch((e) => e)]);
          await waitForBlocked(c, 2);
        });
        expect(await results).toMatchObject([
          { code: "EVENT_HAS_CONFIRMED_BOOKINGS" },
          { status: "CANCELLED" },
        ]);
      }
      expect(
        (await db.event.findUniqueOrThrow({ where: { id: input.eventId } }))
          .deletedAt !== null,
      ).toBe(first);
      expect(
        await new BookingManagement(new PrismaManagement(db)).history(
          input.userId,
        ),
      ).toMatchObject([{ status: "CANCELLED", canCancel: false }]);
      await inventory(db, input.eventId, 4, 0);
    }),
);

it("keeps the creation key bound through actual cancellation and deletion", () =>
  trial(async ({ input, db, events, book }) => {
    const { booking } = await book();
    const cancelled = await cancellations(db).cancelOwned(
      input.userId,
      booking.id,
    );
    for (const remove of [false, true]) {
      if (remove) await events.softDelete(input.eventId);
      expect(await book()).toEqual({ kind: "existing", booking: cancelled });
      await expect(book({ tickets: 1 })).rejects.toMatchObject({
        code: "IDEMPOTENCY_CONFLICT",
      });
      await inventory(db, input.eventId, 4, 0);
    }
  }));
