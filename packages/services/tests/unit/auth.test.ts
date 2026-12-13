import { it, expect, vi } from "vitest";
import { Authentication } from "../../src/auth";
it("stores only the hash with the public role", async () => {
  const create = vi.fn(),
    hash = vi.fn(async () => "digest");
  const service = new Authentication({ create }, { hash });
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
