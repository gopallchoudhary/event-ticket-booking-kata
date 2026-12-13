import { expect, it } from "vitest";
import { createClient, identitySql } from "@repo/db";
import { PrismaUsers } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../src/config/database-target";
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
        const users = new PrismaUsers(tx, (work) => work(tx));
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
import { PrismaSessions, type Write } from "@repo/repositories";
import { Tokens } from "../../src/modules/auth/auth.tokens";
it("creates independent fixed sessions and rolls back interrupted writes", async () => {
  const data = account();
  await withAccount(data, async (db) => {
    let interrupt = false;
    const write: Write = (work) =>
      db.$transaction(async (tx) => {
        checkIdentity(
          "test",
          (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
        );
        const value = await work(tx);
        if (interrupt) throw Error("interrupted");
        return value;
      });
    const user = await write((tx) =>
      new PrismaUsers(tx, (work) => work(tx)).create({
        name: data.name,
        email: data.email,
        role: "USER",
        passwordHash: "marker",
      }),
    );
    const sessions = new PrismaSessions(write);
    const tokens = new Tokens("ab".repeat(32));
    const first = await sessions.start(user, tokens);
    const second = await sessions.start(user, tokens);
    expect(first.end - first.now).toBe(604800);
    expect(second.hash).not.toBe(first.hash);
    interrupt = true;
    await expect(sessions.start(user, tokens)).rejects.toThrow("interrupted");
    const rows = await db.session.findMany({ where: { userId: user.id } });
    expect(rows).toHaveLength(2);
    expect(rows).toContainEqual(
      expect.objectContaining({
        refreshTokenHash: first.hash,
        expiresAt: new Date(first.end * 1000),
        revokedAt: null,
      }),
    );
  });
});
