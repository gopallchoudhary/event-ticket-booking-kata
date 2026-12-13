import { expect, it } from "vitest";
import bcrypt from "bcrypt";
import { passwords } from "../../src/passwords";
it("salts each password independently", async () => {
  const first = await passwords.hash("abcdefgh");
  expect(await bcrypt.compare("abcdefgh", first)).toBe(true);
  expect(bcrypt.getRounds(first)).toBe(12);
  expect(await passwords.hash("abcdefgh")).not.toBe(first);
});
import jwt from "jsonwebtoken";
import { Tokens } from "../../src/tokens";
import { createHash, randomUUID } from "node:crypto";
const secret = "ab".repeat(32),
  sub = randomUUID(),
  sid = randomUUID(),
  now = 1800000000;
const tokens = new Tokens(secret);
it("signs distinct bounded credentials and stores only a digest", () => {
  const pair = tokens.issue(sub, sid, now, now + 604800);
  expect(pair.refresh).toMatch(/^[\w-]{43}$/);
  expect(pair.hash).toBe(
    createHash("sha256").update(pair.refresh).digest("hex"),
  );
  expect(
    jwt.verify(pair.access, Buffer.from(secret, "hex"), {
      algorithms: ["HS256"],
      clockTimestamp: now,
    }),
  ).toMatchObject({
    sub,
    sid,
    iat: now,
    exp: now + 900,
    iss: "ticket-api",
    aud: "ticket-web",
    purpose: "access",
  });
  const next = tokens.issue(sub, sid, now, now + 604800);
  expect(next.access).not.toBe(pair.access);
  expect(next.refresh).not.toBe(pair.refresh);
});
