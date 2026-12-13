import { expect, it, vi } from "vitest";
import { createEnv } from "../../src/config/env.factory";

it("imports without validating the ambient environment", async () => {
  vi.resetModules();
  vi.stubEnv("PORT", "invalid");
  try {
    await expect(
      import("../../src/config/env.factory"),
    ).resolves.toHaveProperty("createEnv");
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

it.each([
  [undefined, 8000],
  ["1", 1],
  ["00080", 80],
  ["65535", 65535],
] as const)("resolves %j to port %i", (PORT, expected) => {
  expect(createEnv({ PORT }).PORT).toBe(expected);
});

it.each(["0", "000", "999999999999999999999"])(
  "rejects out-of-range port %s",
  (PORT) => {
    expect(() => createEnv({ PORT })).toThrow();
  },
);

it.each(["development", "test", "production"])(
  "preserves %s mode",
  (NODE_ENV) => {
    expect(createEnv({ NODE_ENV })).toMatchObject({ NODE_ENV });
  },
);

it.each(["", " test", "Test", "staging"])("rejects mode %j", (NODE_ENV) => {
  expect(() => createEnv({ NODE_ENV })).toThrow();
});

it("defaults to development independently of the test process", () => {
  expect(createEnv({})).toMatchObject({ NODE_ENV: "development" });
});

it("isolates calls and returns only validated settings", () => {
  const first = Object.freeze({ PORT: "81", SECRET: "marker" });
  const second = Object.freeze({ NODE_ENV: "production" });
  vi.stubEnv("PORT", "1234");
  try {
    const expected = { PORT: 81, NODE_ENV: "development" };
    expect(createEnv(first)).toEqual(expected);
    expect(createEnv(second)).toEqual({ PORT: 8000, NODE_ENV: "production" });
    expect(() => createEnv(Object.freeze({ PORT: "" }))).toThrow();
    expect(createEnv(first)).toEqual(expected);
    expect(process.env.PORT).toBe("1234");
    expect(process.env.NODE_ENV).toBe("test");
  } finally {
    vi.unstubAllEnvs();
  }
});

it.each(["NODE_ENV", "PORT"])("reports only the invalid field %s", (key) => {
  expect(() =>
    createEnv({ [key]: "private-marker", SECRET: "secret-marker" }),
  ).toThrow(new Error("Invalid API setting: " + key));
});
