import { expect, it, vi } from "vitest";
import { migrate } from "../../src/config/database-target";
const url = "postgresql://tickets_test:marker@127.0.0.1:55433/tickets_test";
const identity = { db: "tickets_test", role: "tickets_test", schema: "public" };
it.each([
  undefined,
  url.replace("55433", "55432"),
  url.replace("127.0.0.1", "localhost"),
  url.replace("tickets_test", "tickets_dev"),
  url + "2",
  url + "?schema=other",
])("blocks an unsafe migration URL %#", async (value) => {
  const deploy = vi.fn(),
    inspect = vi.fn(async () => identity);
  await expect(migrate("test", value, inspect, deploy)).rejects.toThrow(
    "Unsafe database target",
  );
  expect(inspect).not.toHaveBeenCalled();
  expect(deploy).not.toHaveBeenCalled();
});
it.each([{ db: "other" }, { role: "other" }, { schema: "other" }, null])(
  "requires authenticated identity %#",
  async (mismatch) => {
    const deploy = vi.fn();
    await expect(
      migrate(
        "test",
        url,
        async () => {
          if (!mismatch) throw Error("offline");
          return { ...identity, ...mismatch };
        },
        deploy,
      ),
    ).rejects.toThrow();
    expect(deploy).not.toHaveBeenCalled();
  },
);
it("deploys with the exact verified connection", async () => {
  const inspect = vi.fn(async () => identity),
    deploy = vi.fn();
  await migrate("test", url, inspect, deploy);
  expect(inspect).toHaveBeenCalledExactlyOnceWith(url);
  expect(inspect).toHaveBeenCalledBefore(deploy);
  expect(deploy).toHaveBeenCalledExactlyOnceWith(url);
});
