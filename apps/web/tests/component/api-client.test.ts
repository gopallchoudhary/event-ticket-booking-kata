import { AxiosError, type AxiosAdapter, type AxiosResponse } from "axios";
import { expect, it, vi } from "vitest";
import { createApiClient } from "../../src/lib/api-client";

function jsonResponse(
  status: number,
  data: unknown,
  config: Parameters<AxiosAdapter>[0],
): AxiosResponse {
  return {
    status,
    statusText: String(status),
    headers: {},
    config,
    data,
  };
}

function rejectStatus(
  status: number,
  code: string,
  config: Parameters<AxiosAdapter>[0],
) {
  return Promise.reject(
    new AxiosError(code, String(status), config, null, {
      status,
      statusText: String(status),
      headers: {},
      config,
      data: { error: { code, message: code } },
    }),
  );
}

it("sends withCredentials and X-CSRF-Protection on state-changing requests without web storage", async () => {
  const seen: Parameters<AxiosAdapter>[0][] = [];
  const getSpy = vi.spyOn(Storage.prototype, "getItem");
  const setSpy = vi.spyOn(Storage.prototype, "setItem");

  const client = createApiClient({
    baseURL: "http://localhost:8000/api",
    adapter: async (config) => {
      seen.push(config);
      return jsonResponse(200, { ok: true }, config);
    },
  });

  await client.get("/auth/me");
  await client.post("/auth/login", { email: "a@b.com", password: "x" });

  expect(seen[0]?.withCredentials).toBe(true);
  expect(seen[0]?.headers.get("X-CSRF-Protection")).toBeUndefined();
  expect(seen[1]?.withCredentials).toBe(true);
  expect(seen[1]?.headers.get("X-CSRF-Protection")).toBe("1");
  expect(getSpy).not.toHaveBeenCalled();
  expect(setSpy).not.toHaveBeenCalled();
});

it("coalesces simultaneous 401 responses into one refresh and retries once", async () => {
  let refreshed = false;
  let refreshCount = 0;
  let resolveRefresh!: () => void;
  const refreshGate = new Promise<void>((r) => {
    resolveRefresh = r;
  });

  const adapter: AxiosAdapter = async (config) => {
    if (config.url === "/auth/refresh") {
      refreshCount++;
      await refreshGate;
      refreshed = true;
      return jsonResponse(200, { id: "u1" }, config);
    }
    if (!refreshed) {
      return rejectStatus(401, "UNAUTHENTICATED", config);
    }
    return jsonResponse(200, { path: config.url }, config);
  };

  const client = createApiClient({ adapter });
  const reqA = client.get("/events");
  const reqB = client.post("/bookings", { eventId: "e1", tickets: 1 });

  await Promise.resolve();
  resolveRefresh();

  const [resA, resB] = await Promise.all([reqA, reqB]);
  expect(refreshCount).toBe(1);
  expect(resA.data).toEqual({ path: "/events" });
  expect(resB.data).toEqual({ path: "/bookings" });
});

it("retries at most once and excludes /auth/ endpoints from auto-refresh", async () => {
  let calls = 0;
  let refreshCalls = 0;
  let failRefresh = false;
  const onUnrecoverableAuth = vi.fn();

  const adapter: AxiosAdapter = async (config) => {
    if (config.url === "/auth/refresh") {
      refreshCalls++;
      return failRefresh
        ? rejectStatus(401, "INVALID_REFRESH", config)
        : jsonResponse(200, { id: "u1" }, config);
    }
    calls++;
    return rejectStatus(401, "UNAUTHENTICATED", config);
  };

  const client = createApiClient({ adapter, onUnrecoverableAuth });

  await expect(client.get("/protected")).rejects.toThrow();
  expect(refreshCalls).toBe(1);
  expect(calls).toBe(2);
  expect(onUnrecoverableAuth).toHaveBeenCalledTimes(1);

  failRefresh = true;
  for (const authPath of [
    "/auth/login",
    "/auth/register",
    "/auth/refresh",
    "/auth/logout",
    "/auth/me",
  ]) {
    await expect(
      client.request({
        url: authPath,
        method: authPath === "/auth/me" ? "GET" : "POST",
      }),
    ).rejects.toThrow();
  }
  expect(refreshCalls).toBe(2);
});
