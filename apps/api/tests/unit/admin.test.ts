import { it, expect } from "vitest";
import { adminInput } from "../../src/config/admin";
const values = {
  ADMIN_NAME: "Admin",
  ADMIN_EMAIL: "a@example.test",
  ADMIN_PASSWORD: "abcdefgh",
};
it("requires private operator input and development mode", () => {
  for (const bad of [
    { ADMIN_PASSWORD: "short" },
    { ADMIN_EMAIL: undefined },
    { ADMIN_NAME: "" },
    { NODE_ENV: "test" },
    { NODE_ENV: "production" },
  ])
    expect(() => adminInput({ ...values, ...bad })).toThrow(
      new Error("Invalid admin settings"),
    );
  expect(adminInput(values)).toEqual({
    name: "Admin",
    email: "a@example.test",
    password: "abcdefgh",
  });
});
