import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../../src/server";
it("serves anonymous health without cookies or a database", async () => {
  const response = await request(createApp()).get("/api/health");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
  expect(response.headers["set-cookie"]).toBeUndefined();
});
