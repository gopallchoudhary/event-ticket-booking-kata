import request from "supertest";
import { expect, it } from "vitest";
import { createClient, identitySql } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { createApp } from "../../src/app";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import { id, testUrl, transaction, verify } from "./fixtures";

async function cleanupEvents(ids: string[], userIds: string[] = []) {
  if (ids.length === 0 && userIds.length === 0) return;
  await transaction(async (c) => {
    await verify(c);
    if (ids.length > 0) {
      await c.query('DELETE FROM bookings WHERE "eventId" = ANY($1::uuid[])', [
        ids,
      ]);
      await c.query("DELETE FROM events WHERE id = ANY($1::uuid[])", [ids]);
    }
    if (userIds.length > 0) {
      await c.query('DELETE FROM sessions WHERE "userId" = ANY($1::uuid[])', [
        userIds,
      ]);
      await c.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);
    }
  }, true);
}

it("returns 503 EVENTS_UNAVAILABLE on catalog reads when storage is absent", async () => {
  const api = request(createApp());
  const listRes = await api.get("/api/events");
  expect(listRes.status).toBe(503);
  expect(listRes.body).toEqual({
    error: {
      code: "EVENTS_UNAVAILABLE",
      message: "Events service unavailable.",
    },
  });

  const detailRes = await api.get(`/api/events/${id()}`);
  expect(detailRes.status).toBe(503);
  expect(detailRes.body.error.code).toBe("EVENTS_UNAVAILABLE");
});

it("serves public active event catalog filtering and single-event lookup without requiring auth", async () => {
  const db = createClient(testUrl);
  const createdIds: string[] = [];
  const prefix = id().slice(0, 8);
  try {
    const store = new PrismaEvents(db, (work) =>
      db.$transaction(async (tx) => {
        checkIdentity(
          "test",
          (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
        );
        return work(tx);
      }),
    );

    const pastId = id();
    const deletedId = id();
    createdIds.push(pastId, deletedId);

    const upcoming = await store.create({
      eventCode: `PUB-UP-${prefix}`,
      name: `Summit ${prefix}`,
      venue: "Civic Hall",
      category: "CONFERENCE",
      dateTime: new Date("2031-05-01T10:00:00.000Z"),
      ticketPrice: "45.00",
      totalSeats: 100,
    });
    createdIds.push(upcoming.id);

    await db.$executeRaw`
      INSERT INTO events(id, "eventCode", name, venue, category, "dateTime", "ticketPrice", "totalSeats", "seatsAvailable", "deletedAt")
      VALUES
        (${pastId}::uuid, ${`PUB-PAST-${prefix}`}, ${`Retro ${prefix}`}, 'Civic Hall', 'CONFERENCE', clock_timestamp() - interval '2 hours', 20.00, 30, 30, NULL),
        (${deletedId}::uuid, ${`PUB-DEL-${prefix}`}, ${`Hidden ${prefix}`}, 'Civic Hall', 'CONFERENCE', '2031-05-02T10:00:00.000Z', 20.00, 30, 30, clock_timestamp())
    `;

    // Notice auth settings omitted cleanly -> public GET routes still serve stored events.
    const api = request(createApp(undefined, undefined, db));

    const catalog = await api.get(
      `/api/events?q=%20summit%20${prefix}%20&category=CONFERENCE`,
    );
    expect(catalog.status).toBe(200);
    expect(catalog.body).toEqual({ events: [upcoming] });

    const withPast = await api.get(
      `/api/events?q=${prefix}&category=CONFERENCE&includePast=true`,
    );
    expect(withPast.status).toBe(200);
    expect(withPast.body.events.map((e: { id: string }) => e.id)).toEqual([
      pastId,
      upcoming.id,
    ]);

    const badQuery = await api.get("/api/events?category=INVALID");
    expect(badQuery.status).toBe(400);
    expect(badQuery.body.error.code).toBe("VALIDATION_ERROR");

    const single = await api.get(`/api/events/${upcoming.id}`);
    expect(single.status).toBe(200);
    expect(single.body).toEqual(upcoming);

    for (const missingId of [deletedId, id()]) {
      const missing = await api.get(`/api/events/${missingId}`);
      expect(missing.status).toBe(404);
      expect(missing.body.error.code).toBe("EVENT_NOT_FOUND");
    }

    const malformed = await api.get("/api/events/not-a-uuid");
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe("VALIDATION_ERROR");
  } finally {
    await db.$disconnect();
    await cleanupEvents(createdIds);
  }
});
