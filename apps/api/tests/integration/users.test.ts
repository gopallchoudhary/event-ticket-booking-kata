import { it, expect } from "vitest";
import { columns } from "./catalog";
it("stores user identity and hash fields", () =>
  columns("users", {
    name: "text",
    email: "text",
    passwordHash: "text",
    role: "Role",
    createdAt: "timestamptz",
  }));
import { createClient, identitySql } from "@repo/db";
import { checkIdentity, type Identity } from "../../src/config/database-target";
import { id, testUrl, transaction } from "./fixtures";
it("reads a Prisma user through a separate connection at the same instant", async () => {
  const client = createClient(testUrl),
    user = id(),
    createdAt = new Date("2026-12-01T09:30:00+05:30");
  try {
    await client.$transaction(async (tx) => {
      const [identity] = await tx.$queryRawUnsafe<Identity[]>(identitySql);
      checkIdentity("test", identity!);
      await tx.user.create({
        data: {
          id: user,
          email: user,
          name: "fixture",
          passwordHash: "marker",
          role: "USER",
          createdAt,
        },
      });
    });
    await transaction(async (c) => {
      expect(
        (await c.query('SELECT id,"createdAt" FROM users WHERE id=$1', [user]))
          .rows,
      ).toEqual([{ id: user, createdAt: new Date("2026-12-01T04:00:00Z") }]);
    });
  } finally {
    await client.$disconnect();
    await transaction(async (c) => {
      await c.query("DELETE FROM users WHERE id=$1", [user]);
    }, true);
  }
});
import { addUser, rejects } from "./fixtures";
it("defaults to USER and enforces roles and normalized emails", () =>
  transaction(async (c) => {
    expect(
      (
        await c.query(
          "SELECT column_default FROM information_schema.columns WHERE table_name='users' AND column_name='role'",
        )
      ).rows[0].column_default,
    ).toContain("USER");
    const user = await addUser(c),
      other = await addUser(c);
    await c.query("UPDATE users SET role='ADMIN' WHERE id=$1", [other]);
    await rejects(
      c,
      "UPDATE users SET role='OWNER' WHERE id=$1",
      [user],
      "22P02",
    );
    const variant = " " + user.toUpperCase() + " ";
    await rejects(
      c,
      'INSERT INTO users(name,email,"passwordHash") VALUES ($1,$1,$1)',
      [variant],
      "23505",
    );
    await rejects(
      c,
      "UPDATE users SET email=$1 WHERE id=$2",
      [variant, other],
      "23505",
    );
    expect(
      (
        await c.query(
          "SELECT role,email FROM users WHERE id=ANY($1) ORDER BY role",
          [[user, other]],
        )
      ).rows,
    ).toEqual([
      { role: "USER", email: user },
      { role: "ADMIN", email: other },
    ]);
  }));
