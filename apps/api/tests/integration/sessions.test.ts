import { expect, it } from "vitest";
import { columns } from "./catalog";
import { transaction, addUser, id, rejects } from "./fixtures";
it("keeps independent hash-only sessions with restricted ownership", async () => {
  await columns("sessions", {
    userId: "uuid",
    refreshTokenHash: "text",
    retiredRefreshTokenHashes: "_text",
    expiresAt: "timestamptz",
    revokedAt: "timestamptz?",
    createdAt: "timestamptz",
  });
  await transaction(async (c) => {
    const user = await addUser(c),
      hash = id();
    const insert =
      'INSERT INTO sessions("userId","refreshTokenHash","expiresAt") VALUES ($1,$2,$3)';
    const expiry = new Date("2030-01-01Z");
    await c.query(insert, [user, hash, expiry]);
    await c.query(insert, [user, id(), expiry]);
    await rejects(c, insert, [user, hash, expiry], "23505");
    await rejects(
      c,
      'INSERT INTO sessions("userId","refreshTokenHash","retiredRefreshTokenHashes","expiresAt") VALUES ($1,$2,$3,$4)',
      [user, "dup-active", ["dup-active"], expiry],
      "23514",
    );
    await rejects(
      c,
      'UPDATE sessions SET "retiredRefreshTokenHashes"=array_append("retiredRefreshTokenHashes",$1) WHERE "refreshTokenHash"=$1',
      [hash],
      "23514",
    );
    await rejects(c, insert, [id(), id(), expiry], "23503");
    await rejects(c, insert, [user, id(), null], "23502");
    await rejects(c, "DELETE FROM users WHERE id=$1", [user], "23503");
    expect(
      (
        await c.query(
          'SELECT "expiresAt","revokedAt","retiredRefreshTokenHashes" FROM sessions WHERE "userId"=$1',
          [user],
        )
      ).rows,
    ).toEqual(
      Array(2).fill({
        expiresAt: expiry,
        revokedAt: null,
        retiredRefreshTokenHashes: [],
      }),
    );
    const indexes = (
      await c.query(
        "SELECT indexdef FROM pg_indexes WHERE tablename='sessions'",
      )
    ).rows;
    expect(indexes).toContainEqual({
      indexdef: expect.stringContaining('("userId")'),
    });
    expect(indexes).toContainEqual({
      indexdef: expect.stringContaining(
        'USING gin ("retiredRefreshTokenHashes")',
      ),
    });
  });
});
