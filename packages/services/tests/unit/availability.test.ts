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
it("bounds the check at two seconds and clears timers", async () => {
  vi.useFakeTimers();
  try {
    const check = vi
      .fn<() => Promise<void>>()
      .mockImplementationOnce(() => new Promise(() => {}))
      .mockResolvedValue(undefined);
    const service = new AvailabilityService({ check }),
      done = vi.fn();
    void service.ready().then(done);
    await vi.advanceTimersByTimeAsync(1999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toHaveBeenCalledExactlyOnceWith(false);
    expect(await service.ready()).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
