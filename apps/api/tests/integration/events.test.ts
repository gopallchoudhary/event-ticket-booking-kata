import { expect, it } from "vitest";
import { columns } from "./catalog";
import { transaction, addEvent, eventSql, id, rejects } from "./fixtures";
it("limits categories and reserves normalized codes after deletion", async () => {
  await columns("events", {
    eventCode: "text",
    name: "text",
    venue: "text",
    category: "Category",
    dateTime: "timestamptz",
    ticketPrice: "numeric",
    totalSeats: "int4",
    seatsAvailable: "int4",
    createdAt: "timestamptz",
    deletedAt: "timestamptz?",
  });
  await transaction(async (c) => {
    const categories = ["CONCERT", "CONFERENCE", "SPORTS", "THEATRE", "OTHER"],
      ids: string[] = [];
    for (const category of categories)
      ids.push(await addEvent(c, id(), category));
    const [event, other] = ids,
      variant = " " + event!.toUpperCase() + " ";
    await rejects(c, eventSql, [id(), id(), "UNKNOWN"], "22P02");
    for (const deleted of [false, true]) {
      if (deleted)
        await c.query('UPDATE events SET "deletedAt"=now() WHERE id=$1', [
          event,
        ]);
      await rejects(c, eventSql, [id(), variant, "OTHER"], "23505");
      await rejects(
        c,
        'UPDATE events SET "eventCode"=$1 WHERE id=$2',
        [variant, other],
        "23505",
      );
    }
    expect(
      (
        await c.query(
          'SELECT category,"eventCode" FROM events WHERE id=ANY($1) ORDER BY category',
          [ids],
        )
      ).rows,
    ).toEqual(
      categories.map((category, i) => ({ category, eventCode: ids[i] })),
    );
  });
});
it("enforces inventory bounds and indexes upcoming active events", () =>
  transaction(async (c) => {
    const event = await addEvent(c);
    const update =
      'UPDATE events SET "totalSeats"=$1,"seatsAvailable"=$2 WHERE id=$3 RETURNING "totalSeats","seatsAvailable"';
    for (const n of [0, 3])
      expect((await c.query(update, [3, n, event])).rows).toEqual([
        { totalSeats: 3, seatsAvailable: n },
      ]);
    for (const pair of [
      [3, -1],
      [3, 4],
      [-1, 0],
    ])
      await rejects(c, update, [...pair, event], "23514");
    expect(
      (
        await c.query(
          'SELECT "totalSeats","seatsAvailable" FROM events WHERE id=$1',
          [event],
        )
      ).rows,
    ).toEqual([{ totalSeats: 3, seatsAvailable: 3 }]);
    expect(
      (
        await c.query(
          "SELECT indexdef FROM pg_indexes WHERE tablename='events'",
        )
      ).rows,
    ).toContainEqual({
      indexdef: expect.stringContaining(
        '("dateTime", id) WHERE ("deletedAt" IS NULL)',
      ),
    });
  }));
import { invalidPrices } from "./fixtures";
it("stores exact prices and rejects excess precision before rounding", () =>
  transaction(async (c) => {
    const event = await addEvent(c);
    const update =
      'UPDATE events SET "ticketPrice"=$1 WHERE id=$2 RETURNING "ticketPrice"';
    for (const price of ["0", "19.99"])
      expect((await c.query(update, [price, event])).rows).toEqual([
        { ticketPrice: price },
      ]);
    for (const price of invalidPrices)
      await rejects(c, update, [price, event], "23514");
    expect(
      (await c.query('SELECT "ticketPrice" FROM events WHERE id=$1', [event]))
        .rows,
    ).toEqual([{ ticketPrice: "19.99" }]);
  }));
