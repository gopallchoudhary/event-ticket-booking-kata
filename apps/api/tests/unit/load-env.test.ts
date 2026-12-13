import { afterEach, expect, it, vi } from "vitest";
import { loadEnv, loadRuntime } from "../../src/config/env";

const readFileSync = vi.hoisted(() => vi.fn());
vi.mock("node:fs", () => ({ readFileSync }));
afterEach(() => {
  readFileSync.mockReset();
});

it("loads only the API development file without changing mode", () => {
  readFileSync.mockReturnValue("PORT=0081\nNODE_ENV=test\nSECRET=marker");
  expect(loadEnv({})).toEqual({ NODE_ENV: "development", PORT: 81 });
  expect(readFileSync).toHaveBeenCalledExactlyOnceWith(
    new URL("../../.env", import.meta.url),
    "utf8",
  );
});

it("allows a missing development file", () => {
  readFileSync.mockImplementation(() => {
    throw Object.assign(new Error(), { code: "ENOENT" });
  });
  expect(loadEnv({ NODE_ENV: "development" }).PORT).toBe(8000);
});

it("uses only the test file, even when missing", () => {
  readFileSync.mockImplementation((url: URL) =>
    url.pathname.endsWith(".env.test") ? "PORT=82" : "PORT=81",
  );
  expect(loadEnv({ NODE_ENV: "test" }).PORT).toBe(82);
  readFileSync.mockImplementationOnce(() => {
    throw Object.assign(new Error(), { code: "ENOENT" });
  });
  expect(loadEnv({ NODE_ENV: "test" }).PORT).toBe(8000);
  expect(readFileSync).toHaveBeenCalledTimes(2);
});

it("never reads files for production or invalid modes", () => {
  readFileSync.mockReturnValue("PORT=invalid");
  expect(loadEnv({ NODE_ENV: "production" }).PORT).toBe(8000);
  expect(() => loadEnv({ NODE_ENV: "other" })).toThrow(/NODE_ENV/);
  expect(readFileSync).not.toHaveBeenCalled();
});

it("gives the process port precedence even when invalid", () => {
  readFileSync.mockReturnValue("PORT=8123");
  expect(loadEnv({ PORT: "8124" }).PORT).toBe(8124);
  for (const PORT of ["", "invalid"]) {
    expect(() => loadEnv({ PORT })).toThrow(/PORT/);
  }
});

it("reports an unreadable file without disclosing its contents", () => {
  readFileSync.mockImplementation(() => {
    throw Object.assign(new Error("private-marker"), { code: "EACCES" });
  });
  expect(() => loadEnv({ NODE_ENV: "test" })).toThrow(
    new Error("Cannot read API settings from .env.test"),
  );
});
it.each([
  ["test", "tickets_test", 55433, "t%40%2F"],
  ["development", "tickets_dev", 55432, "d%23%25"],
] as const)(
  "isolates %s database credentials",
  (NODE_ENV, name, port, password) => {
    const input = {
      NODE_ENV,
      KATA_DEV_PASSWORD: "ambient",
      KATA_TEST_PASSWORD: "ambient",
      DATABASE_URL: "postgres://other/db",
    };
    readFileSync.mockReturnValue(
      "KATA_DEV_PASSWORD='d#%'\nKATA_TEST_PASSWORD=t@/\nDATABASE_URL=ignored",
    );
    expect(loadRuntime(input).url).toBe(
      `postgresql://${name}:${password}@127.0.0.1:${port}/${name}`,
    );
    for (const file of ["", "KATA_DEV_PASSWORD=\nKATA_TEST_PASSWORD= "]) {
      readFileSync.mockReturnValue(file);
      expect(loadRuntime(input).url).toBeUndefined();
    }
  },
);
it("uses the production process URL only when configured", () => {
  const NODE_ENV = "production";
  expect(loadRuntime({ NODE_ENV }).url).toBeUndefined();
  for (const DATABASE_URL of ["postgres://db/app", "postgresql://db/app"]) {
    expect(loadRuntime({ NODE_ENV, DATABASE_URL }).url).toBe(DATABASE_URL);
  }
  expect(readFileSync).not.toHaveBeenCalled();
});
it.each([
  "",
  "postgres:///db",
  "postgres://db",
  "https://db/app",
  "postgres://user:%XX@db/app",
])("rejects invalid database URL %s", (DATABASE_URL) => {
  expect(() => loadRuntime({ NODE_ENV: "production", DATABASE_URL })).toThrow(
    new Error("Invalid API setting: DATABASE_URL"),
  );
});
