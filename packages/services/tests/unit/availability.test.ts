import { expect, it, vi } from "vitest";
import { AvailabilityService } from "../../src";
it("reports missing configuration as unavailable", async () => {
  expect(await new AvailabilityService().ready()).toBe(false);
});
it("rechecks on every request and recovers after rejection", async () => {
  const check = vi
    .fn<() => Promise<void>>()
    .mockRejectedValueOnce(Error("denied"))
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce(Error("offline"));
  const service = new AvailabilityService({ check });
  for (const expected of [false, true, false])
    await expect(service.ready()).resolves.toBe(expected);
  expect(check).toHaveBeenCalledTimes(3);
});
