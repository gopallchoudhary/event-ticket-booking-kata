import { expect, it, vi } from "vitest";
import { createEnv } from "./env";

it("imports without validating the ambient environment", async () => {
  vi.resetModules();
  vi.stubEnv("PORT", "invalid");
  try {
    await expect(import("./env")).resolves.toHaveProperty("createEnv");
  } finally {
    vi.unstubAllEnvs();
    vi.resetModules();
  }
});

it("rejects ports above 65535", () => {
  expect(() => createEnv({ PORT: "65536" })).toThrow();
});
