import express from "express";
import request from "supertest";
import { expect, it } from "vitest";
import { errorMiddleware } from "../../src/middlewares/error.middleware";

it.each([
  "Connection terminated due to connection timeout",
  "timeout exceeded when trying to connect",
])(
  "returns a private 503 on PostgreSQL connection timeout %#",
  async (message) => {
    const app = express();
    app.post("/api/auth/login", () => {
      throw new Error(message);
    });
    app.use(errorMiddleware);

    const result = await request(app).post("/api/auth/login");
    expect(result.status).toBe(503);
    expect(result.body).toEqual({
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication unavailable.",
      },
    });
    expect(result.headers["set-cookie"]).toBeUndefined();
  },
);
