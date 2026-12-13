import { eventIdParam, eventListQuery } from "@repo/contracts";
import { EventFailure } from "@repo/services";
import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { mapEventFailure } from "../../src/common/errors/http.error";
import { createCors } from "../../src/config/cors";
import { errorMiddleware } from "../../src/middlewares/error.middleware";
import {
  validateParams,
  validateQuery,
} from "../../src/middlewares/validate.middleware";

describe("Event HTTP middleware & error mapping", () => {
  it("allows configured origin preflight for event HTTP methods", async () => {
    const origin = "http://localhost:5173";
    const app = express();
    app.use(createCors(origin, ["GET", "POST", "PATCH", "DELETE"]));
    app.patch("/events/1", (_req, res) => res.sendStatus(204));

    const allowed = await request(app).options("/events/1").set({
      Origin: origin,
      "Access-Control-Request-Method": "PATCH",
      "Access-Control-Request-Headers": "Content-Type,X-CSRF-Protection",
    });
    expect(allowed.status).toBe(204);
    expect(allowed.headers["access-control-allow-origin"]).toBe(origin);
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");
    expect(allowed.headers["access-control-allow-methods"]).toContain("PATCH");
    expect(allowed.headers["access-control-allow-methods"]).toContain("DELETE");

    const blocked = await request(app).options("/events/1").set({
      Origin: "https://evil.example",
      "Access-Control-Request-Method": "DELETE",
    });
    expect(blocked.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("validates Express 5 params and query into res.locals without mutating req.query", async () => {
    const app = express();
    app.get(
      "/events",
      validateQuery(eventListQuery, "Invalid event filters."),
      (_req, res) => {
        res.json(res.locals.validatedQuery);
      },
    );
    app.get(
      "/events/:id",
      validateParams(eventIdParam, "Invalid event ID."),
      (_req, res) => {
        res.json(res.locals.validatedParams);
      },
    );

    const validQuery = await request(app).get(
      "/events?q=%20summit%20&category=CONFERENCE&includePast=true",
    );
    expect(validQuery.status).toBe(200);
    expect(validQuery.body).toEqual({
      q: "summit",
      category: "CONFERENCE",
      includePast: true,
    });

    const badQuery = await request(app).get("/events?unknown=1");
    expect(badQuery.status).toBe(400);
    expect(badQuery.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid event filters." },
    });

    const validId = crypto.randomUUID();
    const okParam = await request(app).get(`/events/${validId}`);
    expect(okParam.status).toBe(200);
    expect(okParam.body).toEqual({ id: validId });

    const badParam = await request(app).get("/events/not-a-uuid");
    expect(badParam.status).toBe(400);
    expect(badParam.body).toEqual({
      error: { code: "VALIDATION_ERROR", message: "Invalid event ID." },
    });
  });

  it("maps EventFailure domain codes and /api/events storage unavailability cleanly", async () => {
    expect(mapEventFailure(new EventFailure("EVENT_NOT_FOUND"))).toMatchObject({
      status: 404,
      code: "EVENT_NOT_FOUND",
    });
    expect(mapEventFailure(new EventFailure("EVENT_CODE_TAKEN"))).toMatchObject(
      {
        status: 409,
        code: "EVENT_CODE_TAKEN",
      },
    );
    expect(
      mapEventFailure(new EventFailure("EVENT_ALREADY_STARTED")),
    ).toMatchObject({
      status: 409,
      code: "EVENT_ALREADY_STARTED",
    });
    expect(
      mapEventFailure(new EventFailure("EVENT_HAS_CONFIRMED_BOOKINGS")),
    ).toMatchObject({
      status: 409,
      code: "EVENT_HAS_CONFIRMED_BOOKINGS",
    });
    expect(mapEventFailure(new EventFailure("VALIDATION_ERROR"))).toMatchObject(
      {
        status: 400,
        code: "VALIDATION_ERROR",
      },
    );

    const app = express();
    app.get("/api/events", () => {
      throw new EventFailure("EVENT_NOT_FOUND", "Event missing.");
    });
    app.get("/api/events/down", () => {
      throw { code: "P1001" };
    });
    app.get("/api/auth/down", () => {
      throw { code: "P1001" };
    });
    app.use(errorMiddleware);

    const notFound = await request(app).get("/api/events");
    expect(notFound.status).toBe(404);
    expect(notFound.body).toEqual({
      error: { code: "EVENT_NOT_FOUND", message: "Event missing." },
    });

    const eventsDown = await request(app).get("/api/events/down");
    expect(eventsDown.status).toBe(503);
    expect(eventsDown.body).toEqual({
      error: {
        code: "EVENTS_UNAVAILABLE",
        message: "Events service unavailable.",
      },
    });

    const authDown = await request(app).get("/api/auth/down");
    expect(authDown.status).toBe(503);
    expect(authDown.body.error.code).toBe("AUTH_UNAVAILABLE");
  });
});

import { createApp } from "../../src/app";
it("allows booking preflight only for configured event origin", async () => {
  const origin = "http://localhost:5173";
  const api = request(createApp(undefined, { origin, secret: "a".repeat(64) }));
  const preflight = (url: string, source = origin) =>
    api
      .options(url)
      .set({
        Origin: source,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers":
          "Content-Type,X-CSRF-Protection,Idempotency-Key",
      });
  const path = "/api/events/one/book";
  const result = await preflight(path).expect(204);
  expect(result.headers["access-control-allow-origin"]).toBe(origin);
  expect(result.headers["access-control-allow-credentials"]).toBe("true");
  expect(result.headers["access-control-allow-methods"]).toContain("POST");
  for (const name of ["Content-Type", "X-CSRF-Protection", "Idempotency-Key"])
    expect(result.headers["access-control-allow-headers"]).toContain(name);
  expect(
    (await preflight(path, "https://other.example")).headers[
      "access-control-allow-origin"
    ],
  ).toBeUndefined();
  expect(
    (await preflight("/api/auth/login")).headers[
      "access-control-allow-headers"
    ],
  ).not.toContain("Idempotency-Key");
});
