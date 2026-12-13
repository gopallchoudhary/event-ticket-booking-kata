import { expect, it } from "vitest";
import { AvailabilityService } from "../../src";
it("reports missing configuration as unavailable", async () => {
  expect(await new AvailabilityService().ready()).toBe(false);
});
