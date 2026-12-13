import { it, expect, vi } from "vitest";
import { loadAuth } from "../../src/config/env";
const read = vi.hoisted(() => vi.fn());
vi.mock("node:fs", () => ({ readFileSync: read }));
const origin = "http://localhost:5173";
const prod = {
  NODE_ENV: "production",
  JWT_ACCESS_SECRET: "a".repeat(64),
  WEB_ORIGIN: "https://app.test",
};
it("isolates keys by mode and permits the disabled pair", () => {
  read.mockImplementation(
    (file: URL) =>
      "WEB_ORIGIN=" +
      origin +
      "\nJWT_ACCESS_SECRET=" +
      (file.pathname.endsWith(".test") ? "c" : "b").repeat(64),
  );
  expect(loadAuth(prod)).toEqual({
    secret: prod.JWT_ACCESS_SECRET,
    origin: prod.WEB_ORIGIN,
  });
  expect(read).not.toHaveBeenCalled();
  for (const [NODE_ENV, key] of [
    ["development", "b"],
    ["test", "c"],
  ] as const)
    expect(loadAuth({ ...prod, NODE_ENV })).toEqual({
      secret: key.repeat(64),
      origin,
    });
  read.mockReturnValue("");
  expect(loadAuth({ ...prod, NODE_ENV: "test" })).toBeUndefined();
});
it.each([undefined, "", "f".repeat(63), "g".repeat(64)])(
  "rejects malformed secret %#",
  (JWT_ACCESS_SECRET) =>
    expect(() => loadAuth({ ...prod, JWT_ACCESS_SECRET })).toThrow(
      new Error("Invalid API setting: JWT_ACCESS_SECRET"),
    ),
);
it.each([
  undefined,
  "",
  "*",
  "http://localhost",
  "https://a/",
  "https://a/path",
  "https://x@y",
  "https://a?q",
  "https://a#b",
  "https://a,https://b",
])("rejects malformed origin %#", (WEB_ORIGIN) =>
  expect(() => loadAuth({ ...prod, WEB_ORIGIN })).toThrow(
    new Error("Invalid API setting: WEB_ORIGIN"),
  ),
);
