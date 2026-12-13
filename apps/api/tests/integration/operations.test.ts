import request from "supertest";
import { expect, it } from "vitest";
import { createApp } from "../../src/server";
it("serves anonymous health without cookies or a database", async () => {
  const response = await request(createApp()).get("/api/health");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ status: "ok" });
  expect(response.headers["set-cookie"]).toBeUndefined();
});
import { vi } from "vitest";
import { AvailabilityService } from "@repo/services";
it("never probes on health and prevents caching on every readiness result", async () => {
  const check = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(Error("private-marker"))
    .mockResolvedValue(undefined);
  const app = createApp(new AvailabilityService({ check }));
  await request(app).get("/api/health").expect(200);
  expect(check).not.toHaveBeenCalled();
  for (const [target, status, body] of [
    [createApp(), 503, "unavailable"],
    [app, 503, "unavailable"],
    [app, 200, "ready"],
  ] as const) {
    const result = await request(target).get("/api/ready");
    expect(result.status).toBe(status);
    expect(result.headers["cache-control"]).toBe("no-store");
    expect(result.body).toEqual({ status: body });
    expect(result.headers["set-cookie"]).toBeUndefined();
  }
});
function safeError(response: request.Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(response.body).toEqual({
    error: { code, message: expect.stringMatching(/\S/) },
  });
  expect(response.text).not.toContain("private-marker");
}
it("rejects malformed JSON before dispatch", async () => {
  const check = vi.fn();
  const response = await request(createApp(new AvailabilityService({ check })))
    .get("/api/ready")
    .type("json")
    .send('{"private-marker":');
  safeError(response, 400, "INVALID_JSON");
  expect(check).not.toHaveBeenCalled();
});
it("returns a safe API fallback without probing", async () => {
  const check = vi.fn();
  const result = await request(
    createApp(new AvailabilityService({ check })),
  ).post("/api/private-marker");
  safeError(result, 404, "NOT_FOUND");
  expect(check).not.toHaveBeenCalled();
});
it("contains rejected handlers without exposing details or breaking health", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    const app = createApp({
      ready: async () => {
        throw Error("private-marker");
      },
    });
    safeError(await request(app).get("/api/ready"), 500, "INTERNAL_ERROR");
    await request(app).get("/api/health").expect(200, { status: "ok" });
    expect(log).not.toHaveBeenCalled();
  } finally {
    log.mockRestore();
  }
});
