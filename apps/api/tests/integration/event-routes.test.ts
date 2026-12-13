import request from "supertest";
import { expect, it } from "vitest";
import { createClient, identitySql } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { createApp } from "../../src/app";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import { passwords } from "../../src/modules/auth/auth.passwords";
import { account, withAccount } from "./auth-fixture";
import {
  booking,
  bookingSql,
  id,
  testUrl,
  transaction,
  verify,
} from "./fixtures";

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

  const search = await api.get("/api/events/search");
  expect(search.status).toBe(503);
  expect(search.body).toEqual(listRes.body);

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
    const search = await api.get(
      `/api/events/search?q=%20summit%20${prefix}%20&category=CONFERENCE`,
    );
    expect(search.status).toBe(200);
    expect(search.body).toEqual(catalog.body);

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

const catalogPaths = ["/api/events", "/api/events/search"];

it("keeps sold-out events, tie order and visibility consistent across catalog paths", async () => {
  const db = createClient(testUrl);
  const prefix = id();
  const first = id(),
    second = id(),
    past = id(),
    hidden = id();
  const ids = [first, second, past, hidden];
  try {
    await transaction(async (c) => {
      await verify(c);
      await c.query(
        `INSERT INTO events(id,"eventCode",name,venue,category,"dateTime","ticketPrice","totalSeats","seatsAvailable","deletedAt")
 SELECT item, item::text,$2 || ' Jazz 100%','Civic_Hall!','CONCERT',
 CASE WHEN item=$3 THEN now() ELSE now()+interval '1 day' END,
 10,1,CASE WHEN item=$4 THEN 0 ELSE 1 END,
 CASE WHEN item=$5 THEN now() END
 FROM unnest($1::uuid[]) AS item`,
        [ids, prefix, past, first, hidden],
      );
    }, true);
    const api = request(createApp(undefined, undefined, db));
    const before = await db.event.findMany({
      where: { id: { in: ids } },
      orderBy: { id: "asc" },
    });
    for (const path of catalogPaths) {
      const literal = await api
        .get(path + "?q=" + prefix + "&name=jazz%20100%25&venue=civic_hall%21")
        .expect(200);
      expect(literal.body.events).toHaveLength(2);
      for (const invalid of [
        "name=%20",
        "venue=%00",
        "venue=a&venue=b",
        "name=a&name=b",
      ]) {
        const bad = await api.get(path + "?" + invalid).expect(400);
        expect(bad.body.error.code).toBe("VALIDATION_ERROR");
      }
      const empty = await api
        .get(path)
        .query({ q: prefix + "-absent" })
        .expect(200);
      expect(empty.body).toEqual({ events: [] });
      for (const includePast of [false, true]) {
        const res = await api
          .get(path)
          .query({ q: prefix, includePast })
          .expect(200);
        const ordered = [first, second].sort();
        expect(res.body.events.map((e: { id: string }) => e.id)).toEqual(
          includePast ? [past, ...ordered] : ordered,
        );
        expect(res.body.events).toContainEqual(
          expect.objectContaining({ id: first, seatsAvailable: 0 }),
        );
      }
    }
    expect(
      await db.event.findMany({
        where: { id: { in: ids } },
        orderBy: { id: "asc" },
      }),
    ).toEqual(before);
  } finally {
    await db.$disconnect();
    await cleanupEvents(ids);
  }
});

it("combines all filters on both public paths with inclusive offsets", async () => {
  const db = createClient(testUrl);
  const prefix = id();
  const start = "2040-06-01T18:00:00Z";
  const base = {
    name: "Jazz Night",
    venue: "Civic Hall",
    category: "CONCERT",
    dateTime: new Date(start),
    ticketPrice: "20.00",
  };
  const rows = [
    {},
    { name: "Blues" },
    { venue: "Arena" },
    { category: "OTHER" },
    { dateTime: new Date("2040-06-01T18:00:00.001Z") },
    { ticketPrice: "20.01" },
    { ticketPrice: "14.99" },
    {},
  ].map((change, i) => ({
    ...base,
    ...change,
    id: id(),
    eventCode: prefix + (i === 7 ? "-other" : "-JN-" + i),
  }));
  const ids = rows.map((row) => row.id);
  try {
    await transaction(async (c) => {
      for (const row of rows)
        await c.query(
          `INSERT INTO events(id,"eventCode",name,venue,category,"dateTime","ticketPrice","totalSeats","seatsAvailable") VALUES($1,$2,$3,$4,$5,$6,$7,1,1)`,
          [
            row.id,
            row.eventCode,
            row.name,
            row.venue,
            row.category,
            row.dateTime,
            row.ticketPrice,
          ],
        );
    }, true);
    const snapshot = () =>
      db.event.findMany({ where: { id: { in: ids } }, orderBy: { id: "asc" } });
    const before = await snapshot();
    const api = request(createApp(undefined, undefined, db));
    const filters = {
      q: prefix + "-jn",
      name: "jazz",
      venue: "hall",
      category: "CONCERT",
      from: start,
      to: "2040-06-01T19:00:00+01:00",
      minPrice: "15",
      maxPrice: "20",
    };
    for (const path of catalogPaths) {
      const response = await api.get(path).query(filters).expect(200);
      expect(response.body.events).toEqual([
        expect.objectContaining({ id: ids[0], ticketPrice: "20.00" }),
      ]);
      await api
        .get(path)
        .query({ ...filters, venue: "missing" })
        .expect(200, { events: [] });
      for (const invalid of [
        "minPrice=1.001",
        "category=concert",
        "from=2040-01-01T10:00:00",
        "from=2040-01-02T00:00:00Z&to=2040-01-01T00:00:00Z",
        "minPrice=10&maxPrice=9.99",
        "minPrice=1&minPrice=2",
        "unknown=1",
        "includePast=yes",
      ]) {
        const bad = await api.get(path + "?" + invalid).expect(400);
        expect(bad.body.error.code).toBe("VALIDATION_ERROR");
      }
    }
    expect(await snapshot()).toEqual(before);
  } finally {
    await db.$disconnect();
    await cleanupEvents(ids);
  }
});

const origin = "http://localhost:5173";
const authSettings = { origin, secret: "e".repeat(64) };
const csrfHeaders = { Origin: origin, "X-CSRF-Protection": "1" };

it("enforces CSRF/origin, JSON content-type, authentication, ADMIN role, and fail-closed 503 on mutations", async () => {
  const userAcct = account();
  const adminAcct = account();
  const createdIds: string[] = [];

  await withAccount(userAcct, async () => {
    await withAccount(adminAcct, async (db) => {
      const app = createApp(undefined, authSettings, db);
      const api = request(app);
      const noAuthApi = request(createApp(undefined, undefined, db));
      const downStorage = createClient(
        "postgresql://tickets_test:bad@127.0.0.1:59999/tickets_test",
      );
      try {
        // When auth is disabled cleanly, admin write routes fail closed with 503 AUTH_UNAVAILABLE.
        for (const call of [
          noAuthApi.post("/api/events").set(csrfHeaders).send({}),
          noAuthApi.patch(`/api/events/${id()}`).set(csrfHeaders).send({}),
          noAuthApi.post(`/api/events/${id()}/seats`).set(csrfHeaders).send({}),
          noAuthApi.delete(`/api/events/${id()}`).set(csrfHeaders),
        ]) {
          const disabledRes = await call;
          expect(disabledRes.status).toBe(503);
          expect(disabledRes.body.error.code).toBe("AUTH_UNAVAILABLE");
        }

        // Seed USER via API register + ADMIN via DB with hashed password.
        await api
          .post("/api/auth/register")
          .set(csrfHeaders)
          .send(userAcct)
          .expect(201);

        const adminHash = await passwords.hash(adminAcct.password);
        await db.$executeRaw`
          INSERT INTO users(name, email, "passwordHash", role)
          VALUES (${adminAcct.name}, ${adminAcct.email}, ${adminHash}, 'ADMIN'::"Role")
        `;

        const userAgent = request.agent(app);
        const adminAgent = request.agent(app);
        await userAgent
          .post("/api/auth/login")
          .set(csrfHeaders)
          .send({ email: userAcct.email, password: userAcct.password })
          .expect(200);
        await adminAgent
          .post("/api/auth/login")
          .set(csrfHeaders)
          .send({ email: adminAcct.email, password: adminAcct.password })
          .expect(200);

        const missingId = id();
        // CSRF rejection BEFORE auth/dispatch.
        for (const reqCall of [
          adminAgent.post("/api/events").send({}),
          adminAgent
            .patch(`/api/events/${missingId}`)
            .set({ Origin: "https://evil.test", "X-CSRF-Protection": "1" })
            .send({}),
          adminAgent
            .post(`/api/events/${missingId}/seats`)
            .set({ Origin: origin, "X-CSRF-Protection": "0" })
            .send({}),
          adminAgent
            .delete(`/api/events/${missingId}`)
            .set({ "X-CSRF-Protection": "1" }),
        ]) {
          const csrfRes = await reqCall;
          expect(csrfRes.status).toBe(403);
          expect(csrfRes.body.error.code).toBe("CSRF_REJECTED");
          expect(csrfRes.headers["cache-control"]).toBe("no-store");
        }

        // Non-JSON rejection on body mutations.
        const mediaRes = await adminAgent
          .post("/api/events")
          .set(csrfHeaders)
          .set("Content-Type", "text/plain")
          .send("invalid");
        expect(mediaRes.status).toBe(415);
        expect(mediaRes.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");

        // Anonymous callers -> 401 UNAUTHENTICATED; USER role -> 403 FORBIDDEN.
        for (const call of [
          api.post("/api/events").set(csrfHeaders).send({}),
          api.patch(`/api/events/${missingId}`).set(csrfHeaders).send({}),
          api.post(`/api/events/${missingId}/seats`).set(csrfHeaders).send({}),
          api.delete(`/api/events/${missingId}`).set(csrfHeaders),
        ]) {
          const anonRes = await call;
          expect(anonRes.status).toBe(401);
          expect(anonRes.body.error.code).toBe("UNAUTHENTICATED");
        }

        for (const call of [
          userAgent.post("/api/events").set(csrfHeaders).send({}),
          userAgent.patch(`/api/events/${missingId}`).set(csrfHeaders).send({}),
          userAgent
            .post(`/api/events/${missingId}/seats`)
            .set(csrfHeaders)
            .send({}),
          userAgent.delete(`/api/events/${missingId}`).set(csrfHeaders),
        ]) {
          const forbiddenRes = await call;
          expect(forbiddenRes.status).toBe(403);
          expect(forbiddenRes.body.error.code).toBe("FORBIDDEN");
        }

        // Database outage -> 503 EVENTS_UNAVAILABLE without leaking internals.
        const downApi = request(
          createApp(undefined, authSettings, downStorage),
        );
        const downRes = await downApi.get("/api/events");
        expect(downRes.status).toBe(503);
        expect(downRes.body.error.code).toBe("EVENTS_UNAVAILABLE");
        expect(JSON.stringify(downRes.body)).not.toContain("59999");
      } finally {
        await downStorage.$disconnect();
        await cleanupEvents(createdIds);
      }
    });
  });
});

it("executes ADMIN create, update, add-seats, soft-delete, and concurrent HTTP contention against real PostgreSQL", async () => {
  const adminAcct = account();
  const createdIds: string[] = [];
  const prefix = id().slice(0, 8);

  await withAccount(adminAcct, async (db) => {
    const app = createApp(undefined, authSettings, db);
    const adminAgent = request.agent(app);
    try {
      const adminHash = await passwords.hash(adminAcct.password);
      await db.$executeRaw`
        INSERT INTO users(name, email, "passwordHash", role)
        VALUES (${adminAcct.name}, ${adminAcct.email}, ${adminHash}, 'ADMIN'::"Role")
      `;

      await adminAgent
        .post("/api/auth/login")
        .set(csrfHeaders)
        .send({ email: adminAcct.email, password: adminAcct.password })
        .expect(200);

      const payload = {
        eventCode: `HTTP-${prefix}`,
        name: "Annual Gala",
        venue: "Grand Hall",
        category: "THEATRE",
        dateTime: "2031-07-01T19:00:00.000Z",
        ticketPrice: 75.5,
        totalSeats: 20,
      };

      const badDate = await adminAgent
        .post("/api/events")
        .set(csrfHeaders)
        .send({ ...payload, dateTime: "2020-01-01T00:00:00.000Z" });
      expect(badDate.status).toBe(400);
      expect(badDate.body.error.code).toBe("VALIDATION_ERROR");

      const created = await adminAgent
        .post("/api/events")
        .set(csrfHeaders)
        .send(payload);
      expect(created.status).toBe(201);
      expect(created.headers["cache-control"]).toBe("no-store");
      expect(created.body).toMatchObject({
        eventCode: `HTTP-${prefix}`,
        name: "Annual Gala",
        ticketPrice: "75.50",
        totalSeats: 20,
        seatsAvailable: 20,
      });
      createdIds.push(created.body.id);

      // Concurrent duplicate eventCode registration -> [201, 409].
      const raceCode = `RACE-${prefix}`;
      const [r1, r2] = await Promise.all([
        adminAgent
          .post("/api/events")
          .set(csrfHeaders)
          .send({ ...payload, eventCode: raceCode }),
        adminAgent
          .post("/api/events")
          .set(csrfHeaders)
          .send({ ...payload, eventCode: ` ${raceCode.toLowerCase()} ` }),
      ]);
      for (const r of [r1, r2]) {
        if (r.status === 201) createdIds.push(r.body.id);
      }
      expect([r1.status, r2.status].sort()).toEqual([201, 409]);

      // Reject generic PATCH attempting to change inventory.
      const badPatch = await adminAgent
        .patch(`/api/events/${created.body.id}`)
        .set(csrfHeaders)
        .send({ seatsAvailable: 99 });
      expect(badPatch.status).toBe(400);
      expect(badPatch.body.error.code).toBe("VALIDATION_ERROR");

      const patched = await adminAgent
        .patch(`/api/events/${created.body.id}`)
        .set(csrfHeaders)
        .send({ name: "Updated Gala", ticketPrice: "80" });
      expect(patched.status).toBe(200);
      expect(patched.body).toMatchObject({
        id: created.body.id,
        name: "Updated Gala",
        ticketPrice: "80.00",
        totalSeats: 20,
        seatsAvailable: 20,
      });

      // Concurrent add-seats via HTTP -> [200, 200] with exact sum +8.
      const [s1, s2] = await Promise.all([
        adminAgent
          .post(`/api/events/${created.body.id}/seats`)
          .set(csrfHeaders)
          .send({ quantity: 3 }),
        adminAgent
          .post(`/api/events/${created.body.id}/seats`)
          .set(csrfHeaders)
          .send({ quantity: 5 }),
      ]);
      expect([s1.status, s2.status]).toEqual([200, 200]);

      const afterSeats = await request(app).get(
        `/api/events/${created.body.id}`,
      );
      expect(afterSeats.status).toBe(200);
      expect(afterSeats.body).toMatchObject({
        totalSeats: 28,
        seatsAvailable: 28,
      });

      // Past event seat addition -> 409 EVENT_ALREADY_STARTED.
      const pastId = id();
      createdIds.push(pastId);
      await db.$executeRaw`
        INSERT INTO events(id, "eventCode", name, venue, category, "dateTime", "ticketPrice", "totalSeats", "seatsAvailable")
        VALUES (${pastId}::uuid, ${`PAST-HTTP-${prefix}`}, 'Past', 'Room', 'OTHER', clock_timestamp() - interval '1 minute', 10.00, 10, 10)
      `;
      const startedRes = await adminAgent
        .post(`/api/events/${pastId}/seats`)
        .set(csrfHeaders)
        .send({ quantity: 2 });
      expect(startedRes.status).toBe(409);
      expect(startedRes.body.error.code).toBe("EVENT_ALREADY_STARTED");

      // Soft delete blocked when CONFIRMED booking exists, allowed without confirmed booking.
      const adminRow = await db.user.findFirstOrThrow({
        where: { email: adminAcct.email },
      });
      await db.$executeRawUnsafe(
        bookingSql,
        ...booking(adminRow.id, created.body.id),
      );
      const blockedDel = await adminAgent
        .delete(`/api/events/${created.body.id}`)
        .set(csrfHeaders);
      expect(blockedDel.status).toBe(409);
      expect(blockedDel.body.error.code).toBe("EVENT_HAS_CONFIRMED_BOOKINGS");

      const okDel = await adminAgent
        .delete(`/api/events/${pastId}`)
        .set(csrfHeaders);
      expect(okDel.status).toBe(204);
      expect(okDel.text).toBe("");

      await request(app).get(`/api/events/${pastId}`).expect(404);
      const reuseDeleted = await adminAgent
        .post("/api/events")
        .set(csrfHeaders)
        .send({ ...payload, eventCode: `past-http-${prefix}` });
      expect(reuseDeleted.status).toBe(409);
      expect(reuseDeleted.body.error.code).toBe("EVENT_CODE_TAKEN");
    } finally {
      await cleanupEvents(createdIds);
    }
  });
});
