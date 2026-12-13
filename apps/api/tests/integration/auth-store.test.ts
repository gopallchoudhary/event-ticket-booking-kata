import { expect, it } from "vitest";
import { createClient, identitySql } from "@repo/db";
import { PrismaUsers } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../src/database-target";
import { id, testUrl } from "./fixtures";
it("maps only normalized email conflicts and preserves the first profile", async () => {
  const db = createClient(testUrl);
  const marker = Error("rollback");
  try {
    await expect(
      db.$transaction(async (tx) => {
        checkIdentity(
          "test",
          (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
        );
        const users = new PrismaUsers(tx);
        const data = {
          name: "Alice",
          email: id() + "@example.com",
          role: "USER" as const,
          passwordHash: "marker",
        };
        const result = await users.create(data);
        expect(
          await users.find(" " + data.email.toUpperCase() + " "),
        ).toMatchObject(data);
        expect(result).toMatchObject({
          name: data.name,
          email: data.email,
          role: data.role,
        });
        await expect(
          users.create({
            ...data,
            email: " " + data.email.toUpperCase() + " ",
          }),
        ).rejects.toMatchObject({ code: "EMAIL_TAKEN" });
        throw marker;
      }),
    ).rejects.toBe(marker);
  } finally {
    await db.$disconnect();
  }
});
import { account, withAccount } from "./auth-fixture";
import { transaction, addUser } from "./fixtures";
it("removes only generated users and sessions after failed checks", async () => {
  const sentinel = id();
  await transaction((c) => addUser(c, sentinel), true);
  const data = account();
  try {
    await expect(
      withAccount(data, async (db) => {
        await db.$transaction(async (tx) => {
          checkIdentity(
            "test",
            (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
          );
          await tx.user.create({
            data: {
              email: data.email,
              name: data.name,
              passwordHash: "marker",
              sessions: {
                create: { refreshTokenHash: id(), expiresAt: new Date() },
              },
            },
          });
        });
        throw Error("simulated failure");
      }),
    ).rejects.toThrow("simulated failure");
    await transaction(async (c) => {
      expect(
        (
          await c.query("SELECT id FROM users WHERE email=ANY($1)", [
            [sentinel, data.email],
          ])
        ).rows,
      ).toEqual([{ id: sentinel }]);
    });
  } finally {
    await transaction(async (c) => {
      await c.query(
        'DELETE FROM sessions WHERE "userId" IN (SELECT id FROM users WHERE email=$1)',
        [data.email],
      );
      await c.query("DELETE FROM users WHERE email=ANY($1)", [
        [data.email, sentinel],
      ]);
    }, true);
  }
});
