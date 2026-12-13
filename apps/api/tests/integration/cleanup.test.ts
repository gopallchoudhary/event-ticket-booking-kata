import { it, expect } from "vitest";
import {
  addEvent,
  booking,
  bookingSql,
  transaction,
  addUser,
  id,
  cleanup,
  withFixture,
} from "./fixtures";
async function seed(run: string) {
  await transaction(async (c) => {
    await addUser(c, run);
    await addEvent(c, run);
    await c.query(bookingSql, booking(run, run, run, run));
    await c.query(
      'INSERT INTO sessions(id,"userId","refreshTokenHash","expiresAt") VALUES ($1,$1,$2,now())',
      [run, run],
    );
  }, true);
}
it("tears down only the selected run even after assertion failure", async () => {
  const a = id(),
    b = id(),
    sentinel = id();
  await seed(sentinel);
  try {
    await expect(withFixture(a, () => seed(a))).resolves.toBeUndefined();
    await expect(
      withFixture(b, async () => {
        await seed(b);
        throw Error("assertion");
      }),
    ).rejects.toThrow("assertion");
    await transaction(async (c) => {
      await c.query("SET LOCAL search_path TO pg_catalog");
      await expect(cleanup(c, sentinel)).rejects.toThrow(
        "Unsafe database target",
      );
      await c.query("SET LOCAL search_path TO public");
    });
    await transaction(async (c) => {
      for (const table of ["users", "sessions", "events", "bookings"])
        expect(
          (
            await c.query(`SELECT id FROM ${table} WHERE id=ANY($1)`, [
              [a, b, sentinel],
            ])
          ).rows,
        ).toEqual([{ id: sentinel }]);
    });
  } finally {
    for (const run of [a, b, sentinel])
      await transaction(async (c) => {
        await c.query("DELETE FROM bookings WHERE id=$1", [run]);
        await c.query("DELETE FROM events WHERE id=$1", [run]);
        await c.query("DELETE FROM sessions WHERE id=$1", [run]);
        await c.query("DELETE FROM users WHERE id=$1", [run]);
      }, true);
  }
});
