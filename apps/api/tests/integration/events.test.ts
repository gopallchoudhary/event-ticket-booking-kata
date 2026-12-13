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
