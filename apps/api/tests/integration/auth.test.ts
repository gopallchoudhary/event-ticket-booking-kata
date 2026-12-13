import { it, expect } from "vitest";
import request from "supertest";
import { createApp } from "../../src/server";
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
