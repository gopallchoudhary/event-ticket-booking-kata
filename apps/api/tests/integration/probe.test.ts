import { it, expect } from "vitest";
import { createClient, inspectDatabase } from "@repo/db";
import { PrismaDatabaseProbe } from "@repo/repositories";
import { testUrl, transaction } from "./fixtures";
it("checks migrated relations read-only and releases blocked queries", async () => {
  const db = createClient(testUrl);
  const probe = new PrismaDatabaseProbe(db);
  const snapshot = () =>
    transaction(
      async (c) =>
        (
          await c.query(
            `SELECT (SELECT count(*) FROM users) AS users,(SELECT count(*) FROM sessions) AS sessions,(SELECT count(*) FROM events) AS events,(SELECT count(*) FROM bookings) AS bookings`,
          )
        ).rows,
    );
  try {
    const before = await snapshot();
    await probe.check();
    expect(await snapshot()).toEqual(before);
    await transaction(async (c) => {
      await c.query("LOCK TABLE bookings IN ACCESS EXCLUSIVE MODE");
      await expect(probe.check()).rejects.toThrow();
      expect(
        (
          await c.query(
            "SELECT count(*) FROM pg_locks WHERE relation='bookings'::regclass AND NOT granted",
          )
        ).rows[0].count,
      ).toBe("0");
    });
    await probe.check();
  } finally {
    await db.$disconnect();
  }
}, 10000);
it("rejects a connection with no application schema", async () => {
  const db = createClient(testUrl + "?options=-csearch_path%3Dpg_catalog");
  try {
    await expect(new PrismaDatabaseProbe(db).check()).rejects.toThrow();
  } finally {
    await db.$disconnect();
  }
});
it("uses the authenticated migration connection for preflight", async () => {
  expect(await inspectDatabase(testUrl)).toEqual({
    db: "tickets_test",
    role: "tickets_test",
    schema: "public",
  });
});
