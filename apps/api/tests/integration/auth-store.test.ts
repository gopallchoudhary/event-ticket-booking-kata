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
