import { afterEach, beforeEach, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";

const { readFileSync, listen } = vi.hoisted(() => ({
  readFileSync: vi.fn(),
  listen: vi.fn(),
}));
vi.mock("@repo/db", () => ({ createClient: vi.fn() }));
vi.mock("node:fs", () => ({ readFileSync }));
vi.mock("express", async (original) => {
  const module = await original<{ default: typeof express }>();
  return { default: Object.assign(vi.fn(module.default), module.default) };
});
vi.mock("node:http", () => ({
  default: { createServer: vi.fn(() => ({ listen })) },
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

it.each(["PORT", "NODE_ENV", "file", "DATABASE_URL"])(
  "stops before initialization on invalid %s",
  async (field) => {
    if (field === "DATABASE_URL") vi.stubEnv("NODE_ENV", "production");
    if (field === "file")
      readFileSync.mockImplementationOnce(() => {
        throw new Error("private-marker");
      });
    else vi.stubEnv(field, "private-marker");
    vi.stubEnv("SECRET", "secret-marker");
    await import("../../src/index");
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
  await import("../../src/index");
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
