import { expect, it } from "vitest";
import { createClient, identitySql, openPool } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import {
  addUser,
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
      await c.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);
    }
  }, true);
}

async function waitForLockWait(pool: ReturnType<typeof openPool>) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    const res = await pool.query<{ count: string }>(
      "SELECT count(*) FROM pg_stat_activity WHERE datname = 'tickets_test' AND wait_event_type = 'Lock'",
    );
    if (Number(res.rows[0]?.count) > 0) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error("Timed out waiting for PostgreSQL row lock contention");
}

function makeStore(db: ReturnType<typeof createClient>) {
  return new PrismaEvents(db, (work) =>
    db.$transaction(async (tx) => {
      checkIdentity(
        "test",
        (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
      );
      return work(tx);
    }),
  );
}

it("creates events with canonical decimals, seatsAvailable = totalSeats, and rejects normalized code duplicates across deleted rows", async () => {
  const db = createClient(testUrl);
  const createdIds: string[] = [];
  const code = `EVT-${id().slice(0, 8)}`;
  try {
    const store = makeStore(db);
    const created = await store.create({
      eventCode: code,
      name: "Launch Night",
      venue: "Hall A",
      category: "CONCERT",
      dateTime: new Date("2030-06-15T18:00:00.000Z"),
      ticketPrice: "24.50",
      totalSeats: 40,
    });
    createdIds.push(created.id);

    expect(created).toMatchObject({
      eventCode: code,
      name: "Launch Night",
      venue: "Hall A",
      category: "CONCERT",
      dateTime: "2030-06-15T18:00:00.000Z",
      ticketPrice: "24.50",
      totalSeats: 40,
      seatsAvailable: 40,
    });

    const free = await store.create({
      eventCode: `FREE-${id().slice(0, 8)}`,
      name: "Open Meetup",
      venue: "Lobby",
      category: "OTHER",
      dateTime: new Date("2030-07-01T10:00:00.000Z"),
      ticketPrice: "0.00",
      totalSeats: 10,
    });
    createdIds.push(free.id);
    expect(free.ticketPrice).toBe("0.00");

    await expect(
      store.create({
        eventCode: ` ${code.toLowerCase()} `,
        name: "Duplicate",
        venue: "Hall B",
        category: "CONCERT",
        dateTime: new Date("2030-06-16T18:00:00.000Z"),
        ticketPrice: "10.00",
        totalSeats: 5,
      }),
    ).rejects.toMatchObject({ code: "EVENT_CODE_TAKEN" });

    await db.$executeRaw`UPDATE events SET "deletedAt" = clock_timestamp() WHERE id = ${created.id}::uuid`;

    await expect(
      store.create({
        eventCode: code.toUpperCase(),
        name: "Reuse Deleted Code",
        venue: "Hall B",
        category: "CONCERT",
        dateTime: new Date("2030-06-16T18:00:00.000Z"),
        ticketPrice: "10.00",
        totalSeats: 5,
      }),
    ).rejects.toMatchObject({ code: "EVENT_CODE_TAKEN" });

    expect(await store.findById(created.id)).toBeNull();
    expect(await store.findById(free.id)).toEqual(free);
  } finally {
    await db.$disconnect();
    await cleanupEvents(createdIds);
  }
});

async function withSearchEvents(
  work: (store: PrismaEvents, prefix: string, ids: string[]) => Promise<void>,
) {
  const db = createClient(testUrl),
    prefix = id();
  const ids = [id(), id(), id(), id()];
  try {
    await transaction(async (c) => {
      await c.query(
        `INSERT INTO events(id,"eventCode",name,venue,category,"dateTime","ticketPrice","totalSeats","seatsAvailable")
 VALUES
 ($1,$5||'-A','100% Live','A_B!','CONCERT',now()+interval '1 day',0,3,3),
 ($2,$5||'-B','100X Live','A1B!','CONCERT',now()+interval '2 days',9.99,3,3),
 ($3,$5||'-C','Other','100% Live','THEATRE',now()+interval '3 days',10,3,3),
 ($4,$5||'-100% Live','Other','A_B!','THEATRE',now()+interval '4 days',10.01,3,3)`,
        [...ids, prefix],
      );
    }, true);
    await work(makeStore(db), prefix, ids);
  } finally {
    await db.$disconnect();
    await cleanupEvents(ids);
  }
}

it("limits literal name searches to the name field", async () => {
  await withSearchEvents(async (store, q, ids) => {
    const rows = await store.list({ q, name: "100% lI" });
    expect(rows.map((row) => row.id)).toEqual([ids[0]]);
  });
});

it("intersects literal venue with name, category and general search", async () => {
  await withSearchEvents(async (store, q, ids) => {
    const rows = await store.list({
      q,
      venue: "a_b!",
      name: "live",
      category: "CONCERT",
    });
    expect(rows.map((row) => row.id)).toEqual([ids[0]]);
    expect(
      (await store.list({ q, venue: "100% LIVE" })).map((row) => row.id),
    ).toEqual([ids[2]]);
    expect(
      await store.list({ q, venue: "a_b!", name: "live", category: "THEATRE" }),
    ).toEqual([]);
  });
});

it("includes the exact minimum ticket price", async () => {
  await withSearchEvents(async (store, q, ids) => {
    const rows = await store.list({ q, minPrice: "10.00" });
    expect(rows.map((row) => row.id)).toEqual(ids.slice(2));
  });
});

it("includes the maximum ticket price and supports exact ranges", async () => {
  await withSearchEvents(async (store, q, ids) => {
    const free = await store.list({ q, maxPrice: "0.00" });
    expect(free.map((row) => row.id)).toEqual([ids[0]]);
    const rows = await store.list({ q, minPrice: "10.00", maxPrice: "10.00" });
    expect(rows.map((row) => row.id)).toEqual([ids[2]]);
  });
});

it("reads committed prices without waiting for a locked event", async () => {
  await withSearchEvents(async (store, q, ids) => {
    const query = { q, minPrice: "9.99", maxPrice: "9.99" };
    const before = await store.list(query);
    expect(before.map((row) => row.id)).toEqual([ids[1]]);
    await transaction(async (writer) => {
      const update = await writer.query(
        'UPDATE events SET "ticketPrice" = 99 WHERE id = $1',
        [ids[1]],
      );
      expect(update.rowCount).toBe(1);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const deadline = new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("Search blocked by price update")),
            2000,
          );
        });
        expect(await Promise.race([store.list(query), deadline])).toEqual(
          before,
        );
      } finally {
        clearTimeout(timer);
      }
    });
    expect(await store.list(query)).toEqual(before);
  });
});

it("lists only active upcoming events unless includePast=true, escapes search wildcards, and sorts deterministically", async () => {
  const db = createClient(testUrl);
  const createdIds: string[] = [];
  const prefix = id().slice(0, 8);
  try {
    const store = makeStore(db);
    const pastId = id();
    const deletedId = id();
    const upcomingEarlyId = id();
    const upcomingLateId = id();
    createdIds.push(pastId, deletedId, upcomingEarlyId, upcomingLateId);

    await db.$executeRaw`
      INSERT INTO events(id, "eventCode", name, venue, category, "dateTime", "ticketPrice", "totalSeats", "seatsAvailable", "deletedAt")
      VALUES
        (${pastId}::uuid, ${`PAST-${prefix}`}, ${`100% Jazz ${prefix}`}, 'Club', 'CONCERT', clock_timestamp() - interval '1 hour', 15.00, 20, 20, NULL),
        (${deletedId}::uuid, ${`DEL-${prefix}`}, ${`100% Hidden ${prefix}`}, 'Club', 'CONCERT', clock_timestamp() + interval '2 days', 15.00, 20, 20, clock_timestamp()),
        (${upcomingLateId}::uuid, ${`LATE-${prefix}`}, ${`Evening_Set ${prefix}`}, 'Arena', 'CONCERT', '2031-02-01T18:00:00.000Z', 30.00, 50, 50, NULL),
        (${upcomingEarlyId}::uuid, ${`EARLY-${prefix}`}, ${`100% Acoustic ${prefix}`}, 'Studio', 'THEATRE', '2031-01-01T18:00:00.000Z', 20.00, 30, 30, NULL)
    `;

    const defaultList = await store.list({ q: prefix });
    expect(defaultList.map((e) => e.id)).toEqual([
      upcomingEarlyId,
      upcomingLateId,
    ]);

    const wildcardMatch = await store.list({
      q: `100% Acoustic ${prefix}`,
      includePast: false,
    });
    expect(wildcardMatch.map((e) => e.id)).toEqual([upcomingEarlyId]);

    const underscoreNoWildcard = await store.list({
      q: `EveningXSet ${prefix}`,
    });
    expect(underscoreNoWildcard).toEqual([]);

    const withPast = await store.list({
      q: prefix,
      category: "CONCERT",
      includePast: true,
    });
    expect(withPast.map((e) => e.id)).toEqual([pastId, upcomingLateId]);

    const bounded = await store.list({
      q: prefix,
      from: new Date("2031-01-01T00:00:00.000Z"),
      to: new Date("2031-01-15T00:00:00.000Z"),
    });
    expect(bounded.map((e) => e.id)).toEqual([upcomingEarlyId]);
  } finally {
    await db.$disconnect();
    await cleanupEvents(createdIds);
  }
});

it("updates metadata without modifying inventory and maps normalized code collisions", async () => {
  const db = createClient(testUrl);
  const createdIds: string[] = [];
  const codeA = `UPD-A-${id().slice(0, 8)}`;
  const codeB = `UPD-B-${id().slice(0, 8)}`;
  try {
    const store = makeStore(db);
    const eventA = await store.create({
      eventCode: codeA,
      name: "Original Name",
      venue: "Room 1",
      category: "CONFERENCE",
      dateTime: new Date("2030-08-01T10:00:00.000Z"),
      ticketPrice: "20.00",
      totalSeats: 20,
    });
    const eventB = await store.create({
      eventCode: codeB,
      name: "Other Event",
      venue: "Room 2",
      category: "SPORTS",
      dateTime: new Date("2030-08-02T10:00:00.000Z"),
      ticketPrice: "30.00",
      totalSeats: 15,
    });
    createdIds.push(eventA.id, eventB.id);

    // Simulate sold seats before update to prove inventory stays preserved.
    await db.$executeRaw`UPDATE events SET "seatsAvailable" = 12 WHERE id = ${eventA.id}::uuid`;

    const updated = await store.update(eventA.id, {
      eventCode: codeA.toLowerCase(),
      name: "Updated Name",
      ticketPrice: "25.50",
    });
    expect(updated).toMatchObject({
      id: eventA.id,
      eventCode: codeA.toLowerCase(),
      name: "Updated Name",
      venue: "Room 1",
      ticketPrice: "25.50",
      totalSeats: 20,
      seatsAvailable: 12,
    });

    await expect(
      store.update(eventA.id, { eventCode: ` ${codeB.toLowerCase()} ` }),
    ).rejects.toMatchObject({ code: "EVENT_CODE_TAKEN" });

    await expect(store.update(id(), { name: "Missing" })).rejects.toMatchObject(
      { code: "EVENT_NOT_FOUND" },
    );

    await db.$executeRaw`UPDATE events SET "deletedAt" = clock_timestamp() WHERE id = ${eventB.id}::uuid`;
    await expect(
      store.update(eventB.id, { name: "Deleted Event" }),
    ).rejects.toMatchObject({ code: "EVENT_NOT_FOUND" });
  } finally {
    await db.$disconnect();
    await cleanupEvents(createdIds);
  }
});

it("adds seats atomically on upcoming active events, rejects started/deleted/overflow, and serializes concurrent additions", async () => {
  const dbA = createClient(testUrl);
  const dbB = createClient(testUrl);
  const pool = openPool(testUrl);
  const createdIds: string[] = [];
  try {
    const storeA = makeStore(dbA);
    const storeB = makeStore(dbB);
    const active = await storeA.create({
      eventCode: `SEATS-${id().slice(0, 8)}`,
      name: "Capacity Test",
      venue: "Arena",
      category: "SPORTS",
      dateTime: new Date("2030-09-01T12:00:00.000Z"),
      ticketPrice: "15.00",
      totalSeats: 10,
    });
    const pastId = id();
    const deletedId = id();
    createdIds.push(active.id, pastId, deletedId);

    await dbA.$executeRaw`UPDATE events SET "seatsAvailable" = 4 WHERE id = ${active.id}::uuid`;
    await dbA.$executeRaw`
      INSERT INTO events(id, "eventCode", name, venue, category, "dateTime", "ticketPrice", "totalSeats", "seatsAvailable", "deletedAt")
      VALUES
        (${pastId}::uuid, ${`STARTED-${id().slice(0, 8)}`}, 'Started', 'Arena', 'OTHER', clock_timestamp(), 10.00, 10, 10, NULL),
        (${deletedId}::uuid, ${`GONE-${id().slice(0, 8)}`}, 'Gone', 'Arena', 'OTHER', '2030-09-01T12:00:00.000Z', 10.00, 10, 10, clock_timestamp())
    `;

    await expect(storeA.addSeats(pastId, 3)).rejects.toMatchObject({
      code: "EVENT_ALREADY_STARTED",
    });
    await expect(storeA.addSeats(deletedId, 3)).rejects.toMatchObject({
      code: "EVENT_NOT_FOUND",
    });
    await expect(storeA.addSeats(id(), 3)).rejects.toMatchObject({
      code: "EVENT_NOT_FOUND",
    });
    await expect(
      storeA.addSeats(active.id, 2_147_483_647),
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });

    const lockClient = await pool.connect();
    let pendingB: Promise<unknown> | undefined;
    try {
      await lockClient.query("BEGIN");
      await lockClient.query(
        'UPDATE events SET "totalSeats" = "totalSeats" + 3, "seatsAvailable" = "seatsAvailable" + 3 WHERE id = $1::uuid',
        [active.id],
      );
      pendingB = storeB.addSeats(active.id, 5);
      await waitForLockWait(pool);
      await lockClient.query("COMMIT");
    } catch (error) {
      await lockClient.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      lockClient.release();
    }

    await expect(pendingB).resolves.toMatchObject({
      id: active.id,
      totalSeats: 18,
      seatsAvailable: 12,
    });
  } finally {
    await Promise.all([dbA.$disconnect(), dbB.$disconnect(), pool.end()]);
    await cleanupEvents(createdIds);
  }
});

it("enforces restricted soft deletion with CANCELLED vs CONFIRMED bookings and serializes against concurrent confirmed writes", async () => {
  const db = createClient(testUrl);
  const pool = openPool(testUrl);
  const createdIds: string[] = [];
  const userIds: string[] = [];
  try {
    const store = makeStore(db);
    const cancelledEvent = await store.create({
      eventCode: `DEL-OK-${id().slice(0, 8)}`,
      name: "Deletable",
      venue: "Stage",
      category: "THEATRE",
      dateTime: new Date("2030-10-01T18:00:00.000Z"),
      ticketPrice: "40.00",
      totalSeats: 20,
    });
    const confirmedEvent = await store.create({
      eventCode: `DEL-NO-${id().slice(0, 8)}`,
      name: "Protected",
      venue: "Stage",
      category: "THEATRE",
      dateTime: new Date("2030-10-02T18:00:00.000Z"),
      ticketPrice: "40.00",
      totalSeats: 20,
    });
    const racingEvent = await store.create({
      eventCode: `DEL-RACE-${id().slice(0, 8)}`,
      name: "Racing",
      venue: "Stage",
      category: "THEATRE",
      dateTime: new Date("2030-10-03T18:00:00.000Z"),
      ticketPrice: "40.00",
      totalSeats: 20,
    });
    createdIds.push(cancelledEvent.id, confirmedEvent.id, racingEvent.id);

    await transaction(async (c) => {
      const userId = await addUser(c);
      userIds.push(userId);
      const cancelledRow = booking(userId, cancelledEvent.id);
      cancelledRow[4] = "CANCELLED";
      cancelledRow[6] = new Date("2026-12-13T00:00:00.000Z").toISOString();
      await c.query(bookingSql, cancelledRow);
      await c.query(bookingSql, booking(userId, confirmedEvent.id));
    }, true);

    await store.softDelete(cancelledEvent.id);
    expect(await store.findById(cancelledEvent.id)).toBeNull();
    await expect(store.softDelete(cancelledEvent.id)).rejects.toMatchObject({
      code: "EVENT_NOT_FOUND",
    });

    await expect(store.softDelete(confirmedEvent.id)).rejects.toMatchObject({
      code: "EVENT_HAS_CONFIRMED_BOOKINGS",
    });
    expect(await store.findById(confirmedEvent.id)).not.toBeNull();

    // Simulate a concurrent booking locking the event row before softDelete sees CONFIRMED.
    const lockClient = await pool.connect();
    let pendingDelete: Promise<void> | undefined;
    try {
      await lockClient.query("BEGIN");
      await lockClient.query(
        "SELECT id FROM events WHERE id = $1::uuid FOR UPDATE",
        [racingEvent.id],
      );
      pendingDelete = store.softDelete(racingEvent.id);
      await waitForLockWait(pool);
      await lockClient.query(bookingSql, booking(userIds[0]!, racingEvent.id));
      await lockClient.query("COMMIT");
    } catch (error) {
      await lockClient.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      lockClient.release();
    }

    await expect(pendingDelete).rejects.toMatchObject({
      code: "EVENT_HAS_CONFIRMED_BOOKINGS",
    });
    expect(await store.findById(racingEvent.id)).not.toBeNull();
  } finally {
    await Promise.all([db.$disconnect(), pool.end()]);
    await cleanupEvents(createdIds, userIds);
  }
});
