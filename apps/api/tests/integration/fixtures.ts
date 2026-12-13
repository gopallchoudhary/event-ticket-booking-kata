import { expect } from "vitest";
import { randomUUID } from "node:crypto";
import { openPool, identitySql, type PoolClient } from "@repo/db";
import {
  checkEndpoint,
  checkIdentity,
  type Identity,
} from "../../src/config/database-target";
import { loadRuntime } from "../../src/config/env";
export const testUrl = checkEndpoint(
  "test",
  loadRuntime({ NODE_ENV: "test" }).url,
);
export const id = randomUUID;
export type Connection = PoolClient;
export async function verify(client: Connection) {
  const result = await client.query<Identity>(identitySql);
  checkIdentity("test", result.rows[0]!);
}
export async function transaction<T>(
  work: (client: Connection) => Promise<T>,
  commit = false,
) {
  const pool = openPool(testUrl);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await verify(client);
      const result = await work(client);
      if (commit) await client.query("COMMIT");
      return result;
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}
export async function rejects(
  c: Connection,
  sql: string,
  args: unknown[],
  code: string,
) {
  await c.query("SAVEPOINT rejected");
  try {
    await expect(c.query(sql, args)).rejects.toMatchObject({ code });
  } finally {
    await c.query("ROLLBACK TO SAVEPOINT rejected");
  }
}
export async function addUser(c: Connection, user: string = id()) {
  await c.query(
    'INSERT INTO users(id,name,email,"passwordHash") VALUES ($1,$2,$3,$4)',
    [user, "fixture", user, "marker"],
  );
  return user;
}
export async function cleanup(c: Connection, run: string) {
  await verify(c);
  await c.query("DELETE FROM bookings WHERE id=$1", [run]);
  await c.query("DELETE FROM events WHERE id=$1", [run]);
  await c.query("DELETE FROM sessions WHERE id=$1", [run]);
  await c.query("DELETE FROM users WHERE id=$1", [run]);
}
export async function withFixture(run: string, work: () => Promise<void>) {
  try {
    await work();
  } finally {
    await transaction((c) => cleanup(c, run), true);
  }
}
export const eventSql =
  'INSERT INTO events(id,"eventCode",name,venue,category,"dateTime","ticketPrice","totalSeats","seatsAvailable") VALUES($1,$2,$2,$2,$3,now(),19.99,3,3)';
export async function addEvent(
  c: Connection,
  event: string = id(),
  category = "OTHER",
) {
  await c.query(eventSql, [event, event, category]);
  return event;
}
export const invalidPrices = [
  "1.005",
  "-1",
  "NaN",
  "Infinity",
  "-Infinity",
  "1.000",
];
export const bookingSql =
  'INSERT INTO bookings(id,"userId","eventId",tickets,"ticketUnitPrice","totalPrice",status,"idempotencyKey","cancelledAt") VALUES ($1,$2,$3,$4,19.99,$4::integer*19.99,$5,$6,$7)';
export function booking(
  user: string,
  event: string,
  key: string = id(),
  bookingId: string = id(),
) {
  return [bookingId, user, event, 3, "CONFIRMED", key, null];
}
