import { it, expect } from "vitest";
import { login, registration, publicUser } from "../../src";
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
it("counts characters and bytes without changing passwords", () => {
  for (const password of [" abcdef ", "😀".repeat(8), "a".repeat(72)])
    expect(registration.parse({ ...data, password }).password).toBe(password);
  for (const password of [
    "😀".repeat(7),
    "1234567",
    "a".repeat(73),
    "😀".repeat(18) + "x",
    "abc\0defgh",
    "abcdefgh\ud800",
    123,
    undefined,
  ])
    expect(registration.safeParse({ ...data, password }).success).toBe(false);
});
it("validates only login credentials and preserves short passwords", () => {
  expect(login.parse({ email: data.email, password: "x" })).toEqual({
    email: "a@example.com",
    password: "x",
  });
  for (const patch of [
    { password: "" },
    { password: "a".repeat(73) },
    { role: "ADMIN" },
    { name: "x" },
    { email: "bad" },
  ])
    expect(
      login.safeParse({ email: data.email, password: "x", ...patch }).success,
    ).toBe(false);
});
