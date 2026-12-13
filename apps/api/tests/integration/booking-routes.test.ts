import { expect, it } from "vitest";
import request from "supertest";
import type { DatabaseClient } from "@repo/db";
import { createApp } from "../../src/app";
import { Tokens } from "../../src/modules/auth/auth.tokens";
import { inventory, trial } from "./booking-fixture";
import { id } from "./fixtures";
const auth = { origin: "http://localhost:5173", secret: "e".repeat(64) };
const proof = { Origin: auth.origin, "X-CSRF-Protection": "1" };
const url = (event: string) => "/api/events/" + event + "/book";
async function cookie(db: DatabaseClient, userId: string, mode = "active") {
  const now = Math.floor(Date.now() / 1000),
    sid = id();
  const token = new Tokens(auth.secret).issue(
    userId,
    sid,
    mode === "expired" ? now - 1000 : now,
    now + 3600,
  );
  await db.session.create({
    data: {
      id: sid,
      userId,
      refreshTokenHash: token.hash,
      expiresAt: new Date((now + 3600) * 1000),
      revokedAt: mode === "revoked" ? new Date() : null,
    },
  });
  return "access_token=" + token.access;
}
function failure(status: number, code: string) {
  return (res: request.Response) => {
    expect(res.status).toBe(status);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body).toEqual({ error: { code, message: expect.any(String) } });
    expect(res.text).not.toMatch(
      /postgres|prisma|access_token|stack|private-key/i,
    );
  };
}
it("guards bookings against unavailable services and forged requests", () =>
  trial(async ({ db, input }) => {
    const path = url(input.eventId);
    const api = request(createApp(undefined, auth, db));
    for (const [app, code] of [
      [createApp(), "EVENTS_UNAVAILABLE"],
      [createApp(undefined, undefined, db), "AUTH_UNAVAILABLE"],
    ] as const)
      await request(app)
        .post(path)
        .send({ tickets: 1 })
        .expect(failure(503, code));
    for (const headers of [
      {},
      { ...proof, Origin: "https://other.example" },
      { Origin: auth.origin },
    ])
      await api
        .post(path)
        .set(headers)
        .send({ tickets: 1 })
        .expect(failure(403, "CSRF_REJECTED"));
    for (const value of [
      "",
      "access_token=invalid",
      await cookie(db, input.userId, "expired"),
      await cookie(db, input.userId, "revoked"),
    ])
      await api
        .post(path)
        .set(proof)
        .set("Cookie", value)
        .set("Idempotency-Key", "private-key")
        .send({ tickets: 1 })
        .expect(failure(401, "UNAUTHENTICATED"));
    await inventory(db, input.eventId, 4, 0);
  }));

it("validates booking inputs without writing", () =>
  trial(async ({ db, input }) => {
    const api = request(createApp(undefined, auth, db));
    const headers = { ...proof, Cookie: await cookie(db, input.userId) };
    const post = (event: string = input.eventId) =>
      api.post(url(event)).set(headers);
    const invalid = failure(400, "VALIDATION_ERROR");
    await post().send({ tickets: 1 }).expect(invalid);
    await post("bad")
      .set("Idempotency-Key", "K")
      .send({ tickets: 1 })
      .expect(invalid);
    await post()
      .set({ "Idempotency-Key": ["a", "b"] })
      .send({ tickets: 1 })
      .expect(invalid);
    for (const data of [
      { tickets: 0 },
      { tickets: 1, userId: id() },
      { tickets: 1.5 },
    ])
      await post().set("Idempotency-Key", "K").send(data).expect(invalid);
    await post().send("text").expect(failure(415, "UNSUPPORTED_MEDIA_TYPE"));
    await post().type("json").send("{").expect(failure(400, "INVALID_JSON"));
    await inventory(db, input.eventId, 4, 0);
  }));

it("confirms bookings for USER and ADMIN owners", () =>
  trial(async ({ db, input, second }) => {
    const api = request(createApp(undefined, auth, db));
    await db.user.update({ where: { id: second }, data: { role: "ADMIN" } });
    for (const userId of [input.userId, second]) {
      const response = await api
        .post(url(input.eventId.toUpperCase()))
        .set({
          ...proof,
          Cookie: await cookie(db, userId),
          "Idempotency-Key": "private-key",
        })
        .send({ tickets: 2 })
        .expect(201);
      expect(response.headers["cache-control"]).toBe("no-store");
      const row = await db.booking.findFirstOrThrow({
        where: { userId, eventId: input.eventId },
      });
      expect(response.body).toEqual({
        userId,
        eventId: input.eventId,
        id: row.id,
        status: "CONFIRMED",
        ticketUnitPrice: "19.99",
        totalPrice: "39.98",
        tickets: 2,
        bookedAt: row.bookedAt.toISOString(),
        cancelledAt: null,
      });
    }
    await inventory(db, input.eventId, 0, 2);
    await api.get("/api/events/" + input.eventId).expect(200);
  }));
