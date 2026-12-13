import { it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../../src/app";
it("disables all known operations without affecting probes or unknown paths", async () => {
  const api = request(createApp());
  for (const path of ["register", "login", "logout", "refresh", "me"]) {
    const url = "/api/auth/" + path;
    const r = await (path === "me" ? api.get(url) : api.post(url));
    expect(r.status).toBe(503);
    expect(r.body.error.code).toBe("AUTH_UNAVAILABLE");
    expect(r.headers["set-cookie"]).toBeUndefined();
  }
  await api.get("/api/auth/unknown").expect(404);
  await api.get("/api/health").expect(200);
  await api.get("/api/ready").expect(503);
});
const origin = "http://localhost:5173";
const settings = { origin, secret: "a".repeat(64) };
const headers = { Origin: origin, "X-CSRF-Protection": "1" };
it("allows credentialed preflight only from the exact origin", async () => {
  const api = request(createApp(undefined, settings));
  for (const source of [origin, origin + ".other"]) {
    const r = await api.options("/api/auth/login").set({
      Origin: source,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type,X-CSRF-Protection",
    });
    if (source === origin) {
      expect(r.status).toBe(204);
      expect(r.headers["access-control-allow-origin"]).toBe(origin);
      expect(r.headers["access-control-allow-credentials"]).toBe("true");
      expect(r.headers.vary).toContain("Origin");
      expect(r.headers["access-control-allow-methods"]).toContain("POST");
      expect(r.headers["access-control-allow-headers"]).toMatch(
        /Content-Type.*X-CSRF-Protection/i,
      );
    } else
      expect(r.headers["access-control-allow-credentials"]).toBeUndefined();
  }
});
it("rejects missing or incorrect browser proof before dispatch", async () => {
  const api = request(createApp(undefined, settings));
  for (const path of ["register", "login", "refresh", "logout"])
    for (const proof of [
      { Origin: origin },
      { "X-CSRF-Protection": "1" },
      { ...headers, Origin: "null" },
      { ...headers, Origin: "https://other.test" },
      { ...headers, "X-CSRF-Protection": "0" },
    ]) {
      const r = await api
        .post("/api/auth/" + path)
        .set(proof)
        .send({});
      expect(r.status).toBe(403);
      expect(r.body).toEqual({
        error: { code: "CSRF_REJECTED", message: expect.stringMatching(/\S/) },
      });
      expect(r.headers["cache-control"]).toBe("no-store");
      expect(r.headers["set-cookie"]).toBeUndefined();
      if (proof.Origin !== origin)
        expect(r.headers["access-control-allow-origin"]).toBeUndefined();
    }
});
it("requires JSON credentials and protects parser errors", async () => {
  const api = request(createApp(undefined, settings));
  for (const path of ["register", "login"]) {
    const url = "/api/auth/" + path;
    const form = await api
      .post(url)
      .set(headers)
      .type("form")
      .send({ password: "marker" });
    expect(form.status).toBe(415);
    expect(form.body.error.code).toBe("UNSUPPORTED_MEDIA_TYPE");
    const broken = await api.post(url).set(headers).type("json").send("{");
    expect(broken.status).toBe(400);
    expect(broken.headers["cache-control"]).toBe("no-store");
    expect(broken.body.error.code).toBe("INVALID_JSON");
  }
});
import { account, withAccount } from "./auth-fixture";
import { type DatabaseClient } from "@repo/db";
const appFor = (db: DatabaseClient) => createApp(undefined, settings, db);
const registration = account();
it("registers without login and rejects duplicate or privileged submissions", () =>
  withAccount(registration, async (db) => {
    const api = request(appFor(db));
    const submit = (input: object) =>
      api.post("/api/auth/register").set(headers).send(input);
    const bad = await submit({ ...registration, role: "ADMIN" });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    const r = await submit(registration);
    expect(r.status).toBe(201);
    const user = await db.user.findUniqueOrThrow({
      where: { id: r.body.id },
      include: { sessions: true },
    });
    expect(r.body).toEqual({
      id: user.id,
      name: "Alice",
      email: registration.email,
      role: "USER",
    });
    expect(user.sessions).toEqual([]);
    expect(user.passwordHash).toMatch(/^\$2/);
    expect(r.headers["set-cookie"]).toBeUndefined();
    const dup = await submit({
      ...registration,
      email: " " + user.email.toUpperCase() + " ",
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("EMAIL_TAKEN");
    expect(
      (await db.user.findUniqueOrThrow({ where: { id: user.id } }))
        .passwordHash,
    ).toBe(user.passwordHash);
  }));
import { transaction } from "./fixtures";
import { waitForBlocked } from "./auth-fixture";
it("serializes concurrent normalized registrations", async () => {
  const data = account();
  await withAccount(data, async (db) => {
    const api = request(appFor(db));
    const pending: Promise<request.Response>[] = [];
    try {
      await transaction(async (c) => {
        await c.query("LOCK TABLE users IN SHARE MODE");
        for (const email of [data.email, " " + data.email.toUpperCase() + " "])
          pending.push(
            api
              .post("/api/auth/register")
              .set(headers)
              .send({ ...data, email })
              .then((r) => r),
          );
        await waitForBlocked(c, 2);
      });
      expect((await Promise.all(pending)).map((r) => r.status).sort()).toEqual([
        201, 409,
      ]);
      expect(await db.user.count({ where: { email: data.email } })).toBe(1);
    } finally {
      await Promise.allSettled(pending);
    }
  });
}, 10000);
import express from "express";
import { cookies } from "../../src/config/cookie";
it.each([
  [false, 604800, 900],
  [true, 604800, 900],
  [false, 60, 60],
  [true, 60, 60],
] as const)(
  "scopes http-only cookies with secure=%s",
  async (secure, end, lifetime) => {
    const app = express();
    app.get("/", (_, res) => {
      cookies(res, secure, {
        access: "a",
        refresh: "b",
        hash: "private",
        now: 0,
        end,
      });
      res.end();
    });
    const r = await request(app).get("/");
    const values = r.headers["set-cookie"];
    expect(values).toHaveLength(2);
    for (const [i, prefix] of [
      `access_token=a; Max-Age=${lifetime}; Path=/api;`,
      `refresh_token=b; Max-Age=${end}; Path=/api/auth;`,
    ].entries()) {
      const cookie = values?.[i];
      expect(cookie).toContain(prefix);
      expect(cookie).toContain("HttpOnly");
      expect(cookie).toContain("SameSite=Lax");
      expect(cookie?.includes("Secure")).toBe(secure);
      expect(cookie).not.toContain("Domain");
    }
  },
);
const credentials = (data: ReturnType<typeof account>) => ({
  email: data.email,
  password: data.password,
});
const post = (api: ReturnType<typeof appFor>, path: string) =>
  request(api)
    .post("/api/auth/" + path)
    .set(headers);
function jar(r: request.Response) {
  return (
    r
      .get("Set-Cookie")
      ?.map((value) => value.split(";")[0])
      .join("; ") ?? ""
  );
}
it("starts separate sessions only after valid login", async () => {
  const data = account();
  await withAccount(data, async (db) => {
    const api = appFor(db);
    const user = await post(api, "register").send(data);
    for (const input of [
      { ...credentials(data), password: "wrong" },
      { ...credentials(data), email: account().email },
    ]) {
      const r = await post(api, "login").send(input);
      expect(r.status).toBe(401);
      expect(r.body.error.code).toBe("INVALID_CREDENTIALS");
      expect(jar(r)).toBe("");
    }
    const a = await post(api, "login").send(credentials(data));
    const b = await post(api, "login").send(credentials(data));
    expect(a.status).toBe(200);
    expect(a.body).toEqual(user.body);
    expect(jar(a)).toContain("refresh_token=");
    expect(jar(b)).not.toBe(jar(a));
    expect(await db.session.count({ where: { userId: user.body.id } })).toBe(2);
  });
}, 12000);
import { createClient } from "@repo/db";
import { testUrl } from "./fixtures";
it("reports unavailable storage without leaking credentials", async () => {
  const db = createClient(testUrl.replace(":55433/", ":1/"));
  try {
    const r = await post(appFor(db), "login").send(credentials(account()));
    expect(r.status).toBe(503);
    expect(r.body).toEqual({
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication unavailable.",
      },
    });
    expect(jar(r)).toBe("");
  } finally {
    await db.$disconnect();
  }
});
async function signed(
  work: (
    api: ReturnType<typeof appFor>,
    db: DatabaseClient,
    user: string,
    jarA: string,
    jarB: string,
  ) => Promise<void>,
) {
  const data = account();
  await withAccount(data, async (db) => {
    const api = appFor(db);
    const user = await post(api, "register").send(data).expect(201);
    const sign = async () =>
      jar(await post(api, "login").send(credentials(data)).expect(200));
    await work(api, db, user.body.id, await sign(), await sign());
  });
}
const me = (api: ReturnType<typeof appFor>, cookie: string) =>
  request(api).get("/api/auth/me?role=ADMIN&id=other").set("Cookie", cookie);
it(
  "identifies only the active cookie owner",
  () =>
    signed(async (api, db, user, a, b) => {
      const r = await me(api, a);
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ id: user, role: "USER" });
      expect(jar(r)).toBe("");
      for (const proof of [
        "",
        a.split("; ")[1]!,
        a.replace("access_token=", "access_token=x"),
      ]) {
        const denied = await me(api, proof).set("Authorization", "Bearer " + a);
        expect(denied.status).toBe(401);
        expect(denied.body.error.code).toBe("UNAUTHENTICATED");
      }
      await transaction(async (c) => {
        await c.query("UPDATE users SET role=$1 WHERE id=$2", ["ADMIN", user]);
      }, true);
      expect((await me(api, b)).body.role).toBe("ADMIN");
      await transaction(async (c) => {
        await c.query(
          'UPDATE sessions SET "expiresAt"=clock_timestamp() WHERE "userId"=$1',
          [user],
        );
      }, true);
      expect((await me(api, b)).status).toBe(401);
    }),
  10000,
);
import { protect } from "../../src/middlewares/authorize.middleware";
it("dispatches admin actions only for a current administrator", async () => {
  const app = express();
  let role: "USER" | "ADMIN" = "USER";
  let calls = 0;
  app.use(
    protect(
      async (req) =>
        req.get("proof") ? { name: "a", id: "a", email: "a", role } : null,
      "ADMIN",
    ),
  );
  app.get("/", (_, res) => {
    calls++;
    res.end();
  });
  const api = request(app);
  expect((await api.get("/")).status).toBe(401);
  expect((await api.get("/?role=ADMIN").set("proof", "1")).status).toBe(403);
  role = "ADMIN";
  await api.get("/").set("proof", "1").expect(200);
  role = "USER";
  await api.get("/").set("proof", "1").expect(403);
  expect(calls).toBe(1);
});
import { Tokens } from "../../src/modules/auth/auth.tokens";
import { id } from "./fixtures";
it(
  "denies mismatched, absent and revoked sessions",
  () =>
    signed(async (api, db, user, a) => {
      const row = await db.session.findFirstOrThrow({
        where: { userId: user },
      });
      const tokens = new Tokens(settings.secret);
      const now = Math.floor(Date.now() / 1000);
      for (const [sub, sid] of [
        [id(), row.id],
        [user, id()],
      ] as const) {
        const forged = tokens.issue(sub, sid, now, now + 1000);
        expect((await me(api, "access_token=" + forged.access)).status).toBe(
          401,
        );
      }
      await transaction(async (c) => {
        await c.query(
          'UPDATE sessions SET "revokedAt"=now() WHERE "userId"=$1',
          [user],
        );
      }, true);
      expect((await me(api, a)).status).toBe(401);
    }),
  10000,
);
import { seedAdmin } from "@repo/db";
import { passwords } from "../../src/modules/auth/auth.passwords";
import { checkIdentity } from "../../src/config/database-target";
it("provisions one administrator and never overwrites a user", async () => {
  const data = account();
  await withAccount(data, async (db) => {
    const admin = {
      name: data.name,
      email: data.email,
      passwordHash: await passwords.hash(data.password),
    };
    const seed = () =>
      seedAdmin(db, admin, (identity) => checkIdentity("test", identity));
    await expect(
      seedAdmin(db, admin, (i) => checkIdentity("development", i)),
    ).rejects.toThrow("Unsafe database target");
    await seed();
    const api = appFor(db);
    const result = await post(api, "login").send(credentials(data));
    expect(result.body.role).toBe("ADMIN");
    await expect(seed()).rejects.toThrow();
    await transaction(async (c) => {
      await c.query("UPDATE users SET role='USER' WHERE id=$1", [
        result.body.id,
      ]);
    }, true);
    await expect(
      seedAdmin(
        db,
        {
          ...admin,
          email: " " + admin.email.toUpperCase() + " ",
          passwordHash: "bad",
        },
        (i) => checkIdentity("test", i),
      ),
    ).rejects.toThrow();
    expect(
      await db.user.findUnique({ where: { id: result.body.id } }),
    ).toMatchObject({ role: "USER", passwordHash: admin.passwordHash });
  });
}, 10000);
const refresh = (api: ReturnType<typeof appFor>, cookie: string) =>
  post(api, "refresh").set("Cookie", cookie);
const refreshOnly = (cookie: string) => cookie.split("; ")[1]!;
it(
  "rotates once without extending expiry and revokes the session on replay",
  () =>
    signed(async (api, db, user, a, b) => {
      const getRows = () =>
        db.session.findMany({
          where: { userId: user },
          orderBy: { id: "asc" },
        });
      const before = await getRows();
      const result = await refresh(api, refreshOnly(a));
      expect(result.status).toBe(200);
      expect(result.body.id).toBe(user);
      expect(jar(result)).not.toBe(a);
      const after = await getRows();
      expect(after.map((r) => r.expiresAt)).toEqual(
        before.map((r) => r.expiresAt),
      );
      expect(
        after.filter(
          (r, i) => r.refreshTokenHash !== before[i]?.refreshTokenHash,
        ),
      ).toHaveLength(1);
      for (const bad of ["", "refresh_token=bad"]) {
        const failure = await refresh(api, bad);
        expect(failure.status).toBe(401);
        expect(failure.body.error.code).toBe("INVALID_REFRESH");
        expect(jar(failure)).toBe("");
      }
      expect((await me(api, jar(result))).status).toBe(200);
      const second = await refresh(api, jar(result));
      expect(second.status).toBe(200);
      const replay = await refresh(api, a);
      expect(replay.status).toBe(401);
      expect(replay.body.error.code).toBe("INVALID_REFRESH");
      expect(jar(replay)).toBe("");
      expect((await me(api, jar(second))).status).toBe(401);
      expect((await refresh(api, jar(second))).status).toBe(401);
      expect((await me(api, b)).status).toBe(200);
    }),
  15000,
);
import { digest } from "../../src/modules/auth/auth.tokens";
const hashOf = (cookie: string) =>
  digest(refreshOnly(cookie).slice("refresh_token=".length));
it(
  "revokes the compromised session when uncoordinated refreshes contend",
  () =>
    signed(async (api, db, user, a, b) => {
      const pending: Promise<request.Response>[] = [];
      try {
        await transaction(async (c) => {
          await c.query(
            'SELECT id FROM sessions WHERE "refreshTokenHash"=$1 FOR UPDATE',
            [hashOf(a)],
          );
          for (let i = 0; i < 2; i++)
            pending.push(refresh(api, a).then((r) => r));
          await waitForBlocked(c, 2);
        });
        const results = await Promise.all(pending);
        expect(results.map((r) => r.status).sort()).toEqual([200, 401]);
        const winner = jar(results.find((r) => r.status === 200)!);
        expect(jar(results.find((r) => r.status === 401)!)).toBe("");
        expect(
          await db.session.count({
            where: {
              userId: user,
              refreshTokenHash: hashOf(winner),
              revokedAt: { not: null },
            },
          }),
        ).toBe(1);
        expect((await refresh(api, winner)).status).toBe(401);
        expect((await me(api, winner)).status).toBe(401);
        expect((await me(api, b)).status).toBe(200);
      } finally {
        await Promise.allSettled(pending);
      }
    }),
  15000,
);
import { PrismaSessions } from "@repo/repositories";
it(
  "rolls back signing failure and checks expiration after a lock wait",
  () =>
    signed(async (api, db, user, a, b) => {
      const repo = new PrismaSessions((work) =>
        db.$transaction(async (tx) => {
          checkIdentity(
            "test",
            (
              await tx.$queryRawUnsafe<
                { db: string; role: string; schema: string }[]
              >(identitySql)
            )[0]!,
          );
          return work(tx);
        }),
      );
      const replacement = new Tokens(settings.secret).replacement();
      await expect(
        repo.rotate(hashOf(a), {
          ...replacement,
          issue: () => {
            throw Error("signing failure");
          },
        }),
      ).rejects.toThrow("signing failure");
      expect((await refresh(api, a)).status).toBe(200);
      let pending: Promise<request.Response> | undefined;
      try {
        await transaction(async (c) => {
          await c.query(
            'SELECT id FROM sessions WHERE "refreshTokenHash"=$1 FOR UPDATE',
            [hashOf(b)],
          );
          pending = refresh(api, b).then((r) => r);
          await waitForBlocked(c, 1);
          await c.query(
            'UPDATE sessions SET "expiresAt"=clock_timestamp() WHERE "refreshTokenHash"=$1',
            [hashOf(b)],
          );
        }, true);
        expect((await pending)?.status).toBe(401);
        expect(
          await db.session.count({
            where: { userId: user, refreshTokenHash: hashOf(b) },
          }),
        ).toBe(1);
      } finally {
        await pending;
      }
    }),
  15000,
);
import { identitySql } from "@repo/db";
const logout = (api: ReturnType<typeof appFor>, cookie: string) =>
  post(api, "logout").set("Cookie", cookie);
it(
  "prioritizes access, clears both paths and revokes only that session",
  () =>
    signed(async (api, db, user, a, b) => {
      const result = await logout(
        api,
        a.split(";")[0] + "; " + refreshOnly(b),
      ).send({ userId: "other" });
      expect(result.status).toBe(204);
      expect(result.text).toBe("");
      const clear = result.get("Set-Cookie") ?? [];
      expect(clear).toHaveLength(2);
      for (const [i, path] of ["/api", "/api/auth"].entries()) {
        expect(clear[i]).toContain("Path=" + path + ";");
        expect(clear[i]).toContain("1970");
        expect(clear[i]).toContain("HttpOnly");
      }
      expect((await me(api, a)).status).toBe(401);
      expect((await refresh(api, a)).status).toBe(401);
      expect((await logout(api, a)).status).toBe(401);
      expect((await me(api, b)).status).toBe(200);
      expect(
        await db.session.count({ where: { userId: user, revokedAt: null } }),
      ).toBe(1);
      const expired = new Tokens(settings.secret).issue(user, id(), 1, 60);
      expect(
        (
          await logout(
            api,
            "access_token=" + expired.access + "; " + refreshOnly(b),
          )
        ).status,
      ).toBe(204);
      expect((await me(api, b)).status).toBe(401);
    }),
  15000,
);
it.each([true, false])(
  "serializes logout and refresh, refresh first %s",
  (first) =>
    signed(async (api, db, user, a, b) => {
      const pending: Promise<request.Response>[] = [];
      try {
        await transaction(async (c) => {
          await c.query(
            'SELECT id FROM sessions WHERE "refreshTokenHash"=$1 FOR UPDATE',
            [hashOf(a)],
          );
          for (const call of first ? [refresh, logout] : [logout, refresh]) {
            pending.push(call(api, a).then((r) => r));
            await waitForBlocked(c, pending.length);
          }
        });
        const results = await Promise.all(pending);
        expect(results.map((r) => r.status)).toEqual(
          first ? [200, 204] : [204, 401],
        );
        if (first) {
          const late = jar(results[0]!);
          expect((await me(api, late)).status).toBe(401);
          expect((await refresh(api, late)).status).toBe(401);
        }
        expect((await me(api, a)).status).toBe(401);
        const fresh = await refresh(api, b);
        const stale = await logout(api, refreshOnly(b));
        expect(stale.status).toBe(401);
        expect(jar(stale)).toBe("");
        expect((await me(api, jar(fresh))).status).toBe(200);
      } finally {
        await Promise.allSettled(pending);
      }
    }),
  15000,
);
it(
  "does not use refresh fallback with forged access",
  () =>
    signed(async (api, db, user, a) => {
      const bad = await logout(api, "access_token=forged; " + refreshOnly(a));
      expect(bad.status).toBe(401);
      expect((await me(api, a)).status).toBe(200);
    }),
  15000,
);
