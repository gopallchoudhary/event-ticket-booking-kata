import { createClient, type DatabaseClient } from "@repo/db";
import { PrismaBookings, PrismaEvents } from "@repo/repositories";
import { Bookings, type BookingCommand } from "@repo/services";
import { createDbWrite } from "../../src/common/utils/db-write";
import { addUser, id, testUrl, transaction } from "./fixtures";
import { expect } from "vitest";

export async function trial(
  work: (data: {
    db: DatabaseClient;
    input: BookingCommand;
    other: string;
    second: string;
    book: (change?: Partial<BookingCommand>) => ReturnType<Bookings["book"]>;
    events: PrismaEvents;
  }) => Promise<void>,
) {
  const db = createClient(testUrl);
  const userId = id(),
    second = id(),
    eventId = id(),
    other = id();
  const input = { userId, eventId, tickets: 2, key: id() };
  const writer = createDbWrite(db);
  const service = new Bookings(
    new PrismaBookings(createDbWrite(db, "booking")),
  );
  try {
    await transaction(async (c) => {
      await addUser(c, userId);
      await addUser(c, second);
      for (const event of [eventId, other])
        await c.query(
          `INSERT INTO events(id,"eventCode",name,venue,category,"dateTime","ticketPrice","totalSeats","seatsAvailable") VALUES($1,$2,'Concert','Hall','CONCERT',now()+interval '1 day',19.99,4,4)`,
          [event, event],
        );
    }, true);
    await work({
      db,
      input,
      other,
      second,
      book: (change) => service.book({ ...input, ...change }),
      events: new PrismaEvents(db, writer),
    });
  } finally {
    await db.$disconnect();
    await transaction(async (c) => {
      await c.query('DELETE FROM bookings WHERE "eventId" IN ($1,$2)', [
        eventId,
        other,
      ]);
      await c.query("DELETE FROM events WHERE id IN ($1,$2)", [eventId, other]);
      await c.query('DELETE FROM sessions WHERE "userId" IN ($1,$2)', [
        userId,
        second,
      ]);
      await c.query("DELETE FROM users WHERE id IN ($1,$2)", [userId, second]);
    }, true);
  }
}
export async function inventory(
  db: DatabaseClient,
  id: string,
  available: number,
  count: number,
) {
  const event = await db.event.findUniqueOrThrow({
    where: { id },
    include: { bookings: { where: { status: "CONFIRMED" } } },
  });
  expect(event.bookings).toHaveLength(count);
  expect(event.seatsAvailable).toBe(available);
  expect(
    event.totalSeats - event.bookings.reduce((sum, b) => sum + b.tickets, 0),
  ).toBe(available);
}
