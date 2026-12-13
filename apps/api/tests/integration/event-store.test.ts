import { expect, it } from "vitest";
import { createClient, identitySql } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import { id, testUrl, transaction, verify } from "./fixtures";

async function cleanupEvents(ids: string[]) {
  if (ids.length === 0) return;
  await transaction(async (c) => {
    await verify(c);
    await c.query('DELETE FROM bookings WHERE "eventId" = ANY($1::uuid[])', [
      ids,
    ]);
    await c.query("DELETE FROM events WHERE id = ANY($1::uuid[])", [ids]);
  }, true);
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
