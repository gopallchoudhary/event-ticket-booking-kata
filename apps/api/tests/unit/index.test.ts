import { afterEach, beforeEach, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

const { readFileSync, listen, close, once, disconnect } = vi.hoisted(() => ({
  readFileSync: vi.fn(),
  listen: vi.fn(),
  close: vi.fn(),
  once: vi.fn(),
  disconnect: vi.fn(async () => {}),
}));
vi.mock("@repo/db", () => ({
  createClient: vi.fn(() => ({ $disconnect: disconnect })),
}));
vi.mock("node:fs", () => ({ readFileSync }));
vi.mock("express", async (original) => {
  const module = await original<
    typeof import("express") & { default: typeof express }
  >();
  return {
    ...module,
    default: Object.assign(vi.fn(module.default), module.default),
  };
});
vi.mock("node:http", () => ({
  default: { createServer: vi.fn(() => ({ listen, close, once })) },
}));

const originalExitCode = process.exitCode;
beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", "test");
  vi.stubEnv("PORT", undefined);
  readFileSync.mockReturnValue("PORT=8123");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(process, "exit").mockImplementation(vi.fn<() => never>());
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  process.exitCode = originalExitCode;
});

it.each(["PORT", "NODE_ENV", "file", "DATABASE_URL", "JWT_ACCESS_SECRET"])(
  "stops before initialization on invalid %s",
  async (field) => {
    if (field === "DATABASE_URL" || field === "JWT_ACCESS_SECRET")
      vi.stubEnv("NODE_ENV", "production");
    if (field === "file")
      readFileSync.mockImplementationOnce(() => {
        throw new Error("private-marker");
      });
    else vi.stubEnv(field, "private-marker");
    vi.stubEnv("SECRET", "secret-marker");
    await import("../../src/server");
    expect(express).not.toHaveBeenCalled();
    expect(http.createServer).not.toHaveBeenCalled();
    expect(listen).not.toHaveBeenCalled();
    expect(console.log).not.toHaveBeenCalled();
    expect(process.exitCode).toBe(1);
    expect(console.error).toHaveBeenCalledExactlyOnceWith(
      field === "file"
        ? "Cannot read API settings from .env.test"
        : "Invalid API setting: " + field,
    );
  },
);

it("listens once on the selected numeric port and announces readiness after binding", async () => {
  let onListening: (() => void) | undefined;
  listen.mockImplementationOnce((_port: number, ready: () => void) => {
    onListening = ready;
  });
  await import("../../src/server");
  expect(readFileSync).toHaveBeenCalledBefore(vi.mocked(express));
  expect(express).toHaveBeenCalledTimes(1);
  expect(http.createServer).toHaveBeenCalledTimes(1);
  expect(listen).toHaveBeenCalledExactlyOnceWith(8123, expect.any(Function));
  expect(console.log).not.toHaveBeenCalled();
  onListening?.();
  expect(console.log).toHaveBeenCalledExactlyOnceWith(
    "http server is running on port 8123",
  );
});
it("closes HTTP before releasing a configured client on termination", async () => {
  readFileSync.mockReturnValue("KATA_TEST_PASSWORD=synthetic");
  const signals = vi.spyOn(process, "once").mockReturnValue(process);
  await import("../../src/server");
  const shutdown = signals.mock.calls.find(
    ([signal]) => signal === "SIGTERM",
  )?.[1];
  expect(shutdown).toBeTypeOf("function");
  shutdown?.();
  expect(close).toHaveBeenCalledTimes(1);
  expect(disconnect).not.toHaveBeenCalled();
  expect(once).toHaveBeenCalledExactlyOnceWith("close", expect.any(Function));
  once.mock.calls[0]?.[1]();
  expect(disconnect).toHaveBeenCalledTimes(1);
});
