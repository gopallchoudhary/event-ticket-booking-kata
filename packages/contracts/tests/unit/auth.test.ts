import { it, expect } from "vitest";
import { registration, publicUser } from "../../src";
const data = {
  name: " Alice ",
  email: " A@Example.com ",
  password: "abcdefgh",
};
it("normalizes only identity fields and rejects extra keys", () => {
  expect(registration.parse(data)).toEqual({
    ...data,
    name: "Alice",
    email: "a@example.com",
  });
  for (const patch of [
    { name: " " },
    { name: "a".repeat(101) },
    { email: "x" },
    { email: "a".repeat(250) + "@x.com" },
    { role: "ADMIN" },
    { id: 1 },
  ])
    expect(registration.safeParse({ ...data, ...patch }).success).toBe(false);
  const profile = {
    name: "a",
    email: "a@x.com",
    role: "USER",
    id: crypto.randomUUID(),
  };
  expect(publicUser.parse({ ...profile, passwordHash: "private" })).toEqual(
    profile,
  );
});
