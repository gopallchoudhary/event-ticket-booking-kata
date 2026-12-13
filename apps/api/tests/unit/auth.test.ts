import { expect, it } from "vitest";
import bcrypt from "bcrypt";
import { passwords } from "../../src/modules/auth/auth.passwords";
it("salts each password independently", async () => {
  const first = await passwords.hash("abcdefgh");
  expect(await bcrypt.compare("abcdefgh", first)).toBe(true);
  expect(bcrypt.getRounds(first)).toBe(12);
  expect(await passwords.hash("abcdefgh")).not.toBe(first);
});
import jwt from "jsonwebtoken";
import { Tokens } from "../../src/modules/auth/auth.tokens";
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
it("pins JWT context and rejects exact expiry", () => {
  const pair = tokens.issue(sub, sid, now, now + 604800);
  expect(tokens.read(pair.access, now)).toEqual({ sub, sid });
  const claims = {
    sub,
    sid,
    iat: now,
    exp: now + 900,
    iss: "ticket-api",
    aud: "ticket-web",
    purpose: "access",
    jti: randomUUID(),
  };
  const key = Buffer.from(secret, "hex");
  for (const bad of [
    "",
    pair.access + "x",
    jwt.sign(claims, key, { algorithm: "HS384" }),
    jwt.sign(claims, "wrong"),
    ...[
      { sub: "bad" },
      { sid: 1 },
      { exp: undefined },
      { iss: "other" },
      { aud: "bad" },
      { purpose: "x" },
    ].map((p) =>
      jwt.sign(
        Object.fromEntries(
          Object.entries({ ...claims, ...p }).filter(
            ([, v]) => v !== undefined,
          ),
        ),
        key,
      ),
    ),
  ])
    expect(tokens.read(bad, now)).toBeNull();
  expect(tokens.read(pair.access, now + 900)).toBeUndefined();
});
import { Sessions } from "@repo/services";
import { vi } from "vitest";
it("does not reach storage without verified access", async () => {
  const active = vi.fn();
  const svc = new Sessions(
    { start: vi.fn(), active, rotate: vi.fn(), revoke: vi.fn() },
    tokens,
  );
  expect(await svc.identify("malformed")).toBeNull();
  expect(active).not.toHaveBeenCalled();
});
it("caps access at the original session deadline", () => {
  const pair = tokens.issue(sub, sid, now, now + 60);
  expect(tokens.read(pair.access, now + 59)).toEqual({ sub, sid });
  expect(tokens.read(pair.access, now + 60)).toBeUndefined();
});
