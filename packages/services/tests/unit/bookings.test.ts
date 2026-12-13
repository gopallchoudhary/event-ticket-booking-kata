import { it, expect, vi } from "vitest";
import * as domain from "../../src/bookings";
it("multiplies exact decimal ticket amounts", () => {
  for (const [unit, count, total] of [
    ["19.99", 4, "79.96"],
    ["0", 1, "0.00"],
    ["2.1", 3, "6.30"],
    ["9007199254740992.01", 2, "18014398509481984.02"],
  ] as const)
    expect(domain.totalPrice(unit, count)).toBe(total);
});
