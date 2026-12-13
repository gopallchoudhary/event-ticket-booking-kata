import { expect, it } from "vitest";
import { createWebEnv } from "../../src/config/env";

it("defaults VITE_API_URL when omitted and accepts valid http(s) /api origins", () => {
  expect(createWebEnv({})).toEqual({
    VITE_API_URL: "http://localhost:8000/api",
  });
  expect(
    createWebEnv({
      VITE_API_URL: "https://tickets.example.com/api/",
      VITE_UNUSED: "ignored",
    }),
  ).toEqual({
    VITE_API_URL: "https://tickets.example.com/api",
  });
});

it.each([
  "",
  "   ",
  "not-a-url",
  "ftp://localhost:8000/api",
  "http://user:pass@localhost:8000/api",
  "http://localhost:8000/other",
  "http://localhost:8000/api?x=1",
  "http://localhost:8000/api#frag",
])("rejects invalid VITE_API_URL %j", (VITE_API_URL) => {
  expect(() => createWebEnv({ VITE_API_URL })).toThrow(/VITE_API_URL/);
});

it.each(["JWT_ACCESS_SECRET", "DATABASE_URL", "KATA_DEV_PASSWORD"])(
  "refuses server secret key %s in web environment",
  (key) => {
    expect(() =>
      createWebEnv({
        VITE_API_URL: "http://localhost:8000/api",
        [key]: "private",
      }),
    ).toThrow(new RegExp(key));
  },
);
