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
import { checkIdentity, type Identity } from "../../src/database-target";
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
