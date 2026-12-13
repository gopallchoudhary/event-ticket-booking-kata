import { it, expect, vi } from "vitest";
import { PrismaBookings } from "../../src/bookings";
const input = { eventId: "one", userId: "user", tickets: 1, key: "key" };
it("limits retry to one fresh transaction for confirmed aborts", async () => {
  for (const code of [
    "40P01",
    "40001",
    "P2034",
    "55P03",
    "57014",
    "P2028",
    "P1001",
    "P2024",
    "ECONNRESET",
    "23503",
  ]) {
    const failure =
      code.length === 5 && !code.startsWith("P")
        ? {
            code: "P2010",
            meta: { driverAdapterError: { cause: { originalCode: code } } },
          }
        : { code };
    const write = vi.fn().mockRejectedValue(failure);
    const result = new PrismaBookings(write).allocate(input);
    if (code === "23503") await expect(result).rejects.toBe(failure);
    else
      await expect(result).rejects.toMatchObject({
        code: "EVENTS_UNAVAILABLE",
      });
    expect(write).toHaveBeenCalledTimes(
      ["40P01", "40001", "P2034"].includes(code) ? 2 : 1,
    );
  }
});
