import { it, expect, vi } from "vitest";
import { Authentication } from "../../src/auth";
it("stores only the hash with the public role", async () => {
  const create = vi.fn(),
    hash = vi.fn(async () => "digest");
  const service = new Authentication(
    { create, find: vi.fn() },
    { hash, compare: vi.fn() },
  );
  await service.register({
    name: "Alice",
    email: "a@x.com",
    password: "abcdefgh",
  });
  expect(hash).toHaveBeenCalledWith("abcdefgh");
  expect(create).toHaveBeenCalledExactlyOnceWith({
    name: "Alice",
    email: "a@x.com",
    passwordHash: "digest",
    role: "USER",
  });
});
it("treats unknown accounts and wrong passwords identically", async () => {
  const find = vi
    .fn()
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ passwordHash: "digest" });
  const compare = vi.fn(async () => false);
  const service = new Authentication(
    { create: vi.fn(), find },
    { hash: vi.fn(), compare },
  );
  for (let i = 0; i < 2; i++)
    await expect(
      service.verify({ email: "a@example.com", password: "wrong" }),
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });
  expect(compare).toHaveBeenCalledTimes(2);
});
