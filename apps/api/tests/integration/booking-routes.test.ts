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

import { transaction } from "./fixtures";
import { waitForBlocked } from "./auth-fixture";
it(
  "replays one committed HTTP booking and translates domain failures",
  () =>
    trial(async ({ db, input, other }) => {
      const api = request(createApp(undefined, auth, db));
      const headers = {
        ...proof,
        Cookie: await cookie(db, input.userId),
        "Idempotency-Key": "private-key",
      };
      const post = (
        event: string = input.eventId,
        tickets = 4,
        key = "private-key",
      ) =>
        api
          .post(url(event))
          .set({ ...headers, "Idempotency-Key": key })
          .send({ tickets });
      await post(id()).expect(failure(404, "EVENT_NOT_FOUND"));
      await db.event.update({
        where: { id: other },
        data: { dateTime: new Date(0) },
      });
      await post(other).expect(failure(409, "EVENT_ALREADY_STARTED"));
      let pair: Promise<request.Response[]> | undefined;
      await transaction(async (c) => {
        await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
          input.eventId,
        ]);
        pair = Promise.all([post(), post()]);
        await waitForBlocked(c, 2);
      });
      const responses = await pair;
      expect(responses?.map((r) => r.status).sort()).toEqual([200, 201]);
      const replay = await post().expect(200);
      for (const res of responses ?? []) expect(res.body).toEqual(replay.body);
      await post(input.eventId, 1).expect(failure(409, "IDEMPOTENCY_CONFLICT"));
      await post(other).expect(failure(409, "IDEMPOTENCY_CONFLICT"));
      await post(input.eventId, 1, id()).expect(
        failure(409, "INSUFFICIENT_SEATS"),
      );
      await db.session.updateMany({
        where: { userId: input.userId },
        data: { revokedAt: new Date() },
      });
      await post().expect(failure(401, "UNAUTHENTICATED"));
      await inventory(db, input.eventId, 0, 1);
    }),
  15000,
);
import express from "express";
import { errorMiddleware } from "../../src/middlewares/error.middleware";
import { noStoreAuthHeaders } from "../../src/middlewares/csrf.middleware";
import { BookingFailure } from "@repo/services";
it("sanitizes booking failures at the HTTP boundary", async () => {
  const app = express();
  app.post("/api/events/:id/book", noStoreAuthHeaders, (req) => {
    throw req.params.id === "timeout"
      ? new BookingFailure("EVENTS_UNAVAILABLE")
      : Error("private-key");
  });
  app.use(errorMiddleware);
  await request(app)
    .post(url("timeout"))
    .expect(failure(503, "EVENTS_UNAVAILABLE"));
  await request(app)
    .post(url("unexpected"))
    .expect(failure(500, "INTERNAL_ERROR"));
});

const mine = "/api/bookings/me";
it("guards private history and supports credentialed browser requests", () =>
  trial(async ({ db, input }) => {
    const api = request(createApp(undefined, auth, db));
    const preflight = await api
      .options(mine)
      .set({ Origin: auth.origin, "Access-Control-Request-Method": "GET" })
      .expect(204);
    expect(preflight.headers["access-control-allow-origin"]).toBe(auth.origin);
    expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
    for (const value of [
      "",
      "access_token=forged",
      "refresh_token=alone",
      await cookie(db, input.userId, "expired"),
      await cookie(db, input.userId, "revoked"),
    ])
      await api
        .get(mine)
        .set("Cookie", value)
        .expect(failure(401, "UNAUTHENTICATED"));
  }));

it("lists only caller history for either role", () =>
  trial(async ({ db, input, second, book }) => {
    const api = request(createApp(undefined, auth, db));
    await db.user.update({ where: { id: second }, data: { role: "ADMIN" } });
    for (const userId of [input.userId, second]) {
      const get = async () => cookie(db, userId);
      const token = await get();
      await api.get(mine).set("Cookie", token).expect(200, { bookings: [] });
      const { booking } = await book({ userId });
      const res = await api.get(mine).set("Cookie", token).expect(200);
      expect(res.headers["cache-control"]).toBe("no-store");
      expect(res.body).toEqual({
        bookings: [
          {
            ...booking,
            event: expect.objectContaining({ id: input.eventId }),
            canCancel: true,
          },
        ],
      });
      await api
        .get(mine + "?userId=" + second)
        .set("Cookie", token)
        .expect(failure(400, "VALIDATION_ERROR"));
    }
  }));

it("fails closed when history is unavailable", () =>
  trial(async ({ db }) => {
    for (const [app, code] of [
      [createApp(), "EVENTS_UNAVAILABLE"],
      [createApp(undefined, undefined, db), "AUTH_UNAVAILABLE"],
    ] as const) {
      await request(app).get(mine).expect(failure(503, code));
      await request(app).get("/api/health").expect(200);
    }
    const app = express();
    app.get(mine, noStoreAuthHeaders, () => {
      throw Object.assign(Error("private-key"), { code: "P1001" });
    });
    app.use(errorMiddleware);
    await request(app).get(mine).expect(failure(503, "EVENTS_UNAVAILABLE"));
  }));

const cancelPath = (bookingId: string) =>
  "/api/bookings/" + bookingId + "/cancel";
it("guards cancellation and conceals other owners", () =>
  trial(async ({ input, second, db, book }) => {
    const { booking } = await book();
    const api = request(createApp(undefined, auth, db));
    const path = cancelPath(booking.id);
    const options = {
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "Content-Type,X-CSRF-Protection",
    };
    const preflight = await api
      .options(path)
      .set({ ...options, Origin: auth.origin })
      .expect(204);
    expect(preflight.headers["access-control-allow-headers"]).toContain(
      "X-CSRF-Protection",
    );
    expect(preflight.headers["access-control-allow-methods"]).toContain("POST");
    expect(
      (
        await api
          .options(path)
          .set({ ...options, Origin: "https://elsewhere.example" })
      ).headers["access-control-allow-origin"],
    ).toBeUndefined();
    await api.post(path).expect(failure(403, "CSRF_REJECTED"));
    await api.post(path).set(proof).expect(failure(401, "UNAUTHENTICATED"));
    for (const mode of ["revoked", "expired"])
      await api
        .post(path)
        .set(proof)
        .set("Cookie", await cookie(db, input.userId, mode))
        .expect(failure(401, "UNAUTHENTICATED"));
    const headers = { ...proof, Cookie: await cookie(db, input.userId) };
    await api
      .post(path)
      .set({ ...headers, Origin: "https://other.example" })
      .expect(failure(403, "CSRF_REJECTED"));
    await api
      .post(path)
      .set(headers)
      .send("text")
      .expect(failure(415, "UNSUPPORTED_MEDIA_TYPE"));
    await api
      .post(path)
      .set(headers)
      .type("json")
      .send("{")
      .expect(failure(400, "INVALID_JSON"));
    for (const post of [
      api.post(cancelPath("bad")),
      api.post(path + "?userId=" + second),
      api.post(path).send({ tickets: 1 }),
      api.post(path).send({ userId: second }),
    ])
      await post.set(headers).expect(failure(400, "VALIDATION_ERROR"));
    for (const role of ["USER", "ADMIN"] as const) {
      await db.user.update({ where: { id: second }, data: { role } });
      const foreign = { ...proof, Cookie: await cookie(db, second) };
      const absent = await api
        .post(cancelPath(id()))
        .set(foreign)
        .expect(failure(404, "BOOKING_NOT_FOUND"));
      await api.post(path).set(foreign).expect(404, absent.body);
    }
    await inventory(db, input.eventId, 2, 1);
  }));

it("returns cancelled snapshots for both roles and refuses repeats and late requests", () =>
  trial(async ({ db, book, input, second, other }) => {
    const api = request(createApp(undefined, auth, db));
    await db.user.update({ where: { id: second }, data: { role: "ADMIN" } });
    for (const userId of [input.userId, second]) {
      const { booking } = await book({ userId });
      const headers = { ...proof, Cookie: await cookie(db, userId) };
      const post = () =>
        api.post(cancelPath(booking.id.toUpperCase())).set(headers);
      const res = await (userId === second ? post().send({}) : post()).expect(
        200,
      );
      expect(res.headers["cache-control"]).toBe("no-store");
      const row = await db.booking.findUniqueOrThrow({
        where: { id: booking.id },
      });
      expect(res.body).toEqual({
        ...booking,
        status: "CANCELLED",
        cancelledAt: row.cancelledAt?.toISOString(),
      });
      await post().expect(failure(409, "BOOKING_ALREADY_CANCELLED"));
      const history = await api.get(mine).set(headers).expect(200);
      expect(history.body.bookings).toMatchObject([
        { ...res.body, canCancel: false },
      ]);
    }
    await inventory(db, input.eventId, 4, 0);
    const late = await book({ eventId: other, key: id() });
    await db.event.update({
      where: { id: other },
      data: { dateTime: new Date(0) },
    });
    await api
      .post(cancelPath(late.booking.id))
      .set(proof)
      .set("Cookie", await cookie(db, input.userId))
      .expect(failure(409, "EVENT_ALREADY_STARTED"));
    await inventory(db, other, 2, 1);
  }));

it(
  "reconciles a lost cancellation response under HTTP contention",
  () =>
    trial(async ({ db, input, book }) => {
      const { booking } = await book();
      const api = request(createApp(undefined, auth, db));
      const headers = { ...proof, Cookie: await cookie(db, input.userId) };
      const path = cancelPath(booking.id);
      const post = () => api.post(path).set(headers);
      let responses: Promise<request.Response[]> | undefined;
      await transaction(async (c) => {
        await c.query("SELECT id FROM events WHERE id=$1 FOR UPDATE", [
          input.eventId,
        ]);
        responses = Promise.all([post(), post()]);
        await waitForBlocked(c, 2);
      });
      const pair = await responses;
      expect(pair?.map((r) => r.status).sort()).toEqual([200, 409]);
      const history = await api.get(mine).set(headers).expect(200);
      const success = pair?.find((r) => r.status === 200);
      expect(history.body.bookings).toMatchObject([
        { ...success?.body, status: "CANCELLED", canCancel: false },
      ]);
      await post().expect(failure(409, "BOOKING_ALREADY_CANCELLED"));
      expect(
        (
          await db.booking.findUniqueOrThrow({ where: { id: booking.id } })
        ).cancelledAt?.toISOString(),
      ).toBe(success?.body.cancelledAt);
      await inventory(db, input.eventId, 4, 0);
      await request(createApp())
        .post(path)
        .expect(failure(503, "EVENTS_UNAVAILABLE"));
      await request(createApp(undefined, undefined, db))
        .post(path)
        .expect(failure(503, "AUTH_UNAVAILABLE"));
      const broken = express();
      broken.post(path, noStoreAuthHeaders, () => {
        throw Error("private-key");
      });
      broken.use(errorMiddleware);
      await request(broken).post(path).expect(failure(500, "INTERNAL_ERROR"));
    }),
  15000,
);
