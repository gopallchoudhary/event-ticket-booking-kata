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

it.each([
  "8e3",
  "0x1F40",
  "+80",
  "-1",
  "1.5",
  " 80",
  "80 ",
  "",
  " ",
  "８",
  "80x",
])("rejects non-decimal port %j", (PORT) => {
  expect(() => createEnv({ PORT })).toThrow();
});
