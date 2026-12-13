import { expect, it } from "vitest";
import { createEnv } from "./env";

it("rejects ports above 65535", () => {
  expect(() => createEnv({ PORT: "65536" })).toThrow();
});
