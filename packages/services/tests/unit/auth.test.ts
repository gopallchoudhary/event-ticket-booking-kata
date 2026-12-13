import { it, expect, vi } from "vitest";
import {
  Authentication,
  Sessions,
  type Issuer,
  type Renewal,
} from "../../src/auth";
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
it("rejects reused and invalid refresh outcomes with INVALID_REFRESH", async () => {
  const user = {
    id: "u1",
    name: "Alice",
    email: "a@example.com",
    role: "USER" as const,
  };
  const pair = {
    hash: "h2",
    now: 100,
    end: 200,
    access: "a2",
    refresh: "r2",
  };
  const rotate = vi
    .fn()
    .mockResolvedValueOnce({ status: "rotated", user, pair })
    .mockResolvedValueOnce({ status: "reused" })
    .mockResolvedValueOnce({ status: "invalid" });
  const tokens: Issuer = {
    digest: (value) => (value === "valid" ? "h1" : null),
    replacement: () => ({
      hash: "h2",
      issue: () => pair,
    }),
    read: vi.fn(),
    issue: vi.fn(),
  };
  const sessions = new Sessions(
    { start: vi.fn(), active: vi.fn(), revoke: vi.fn(), rotate },
    tokens,
  );
  await expect(sessions.refresh("bad")).rejects.toMatchObject({
    code: "INVALID_REFRESH",
  });
  expect(rotate).not.toHaveBeenCalled();
  await expect(sessions.refresh("valid")).resolves.toEqual({ user, pair });
  for (let i = 0; i < 2; i++) {
    await expect(sessions.refresh("valid")).rejects.toMatchObject({
      code: "INVALID_REFRESH",
    });
  }
  expect(rotate).toHaveBeenCalledTimes(3);
  expect(tokens.digest("valid")).toBe("h1");
  void (undefined as unknown as Renewal);
});
