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

const input = { userId: "user", eventId: "event", tickets: 2, key: "K" };
const booking: domain.BookingRecord = {
  id: "one",
  userId: "user",
  eventId: "event",
  tickets: 2,
  ticketUnitPrice: "1.00",
  totalPrice: "2.00",
  status: "CONFIRMED",
  bookedAt: "2040-01-01T00:00:00.000Z",
  cancelledAt: null,
};
it("allocates once per command and propagates failures", async () => {
  const allocate = vi
    .fn<domain.BookingRepository["allocate"]>()
    .mockResolvedValueOnce({ kind: "created", booking })
    .mockRejectedValueOnce(new Error("shortage"));
  const service = new domain.Bookings({ allocate });
  await expect(service.book(input)).resolves.toEqual({
    kind: "created",
    booking,
  });
  expect(allocate).toHaveBeenCalledExactlyOnceWith(input);
  await expect(service.book(input)).rejects.toThrow("shortage");
});

it("returns cancelled replays but rejects changed payloads", async () => {
  const replay = {
    kind: "existing",
    booking: { ...booking, status: "CANCELLED", cancelledAt: booking.bookedAt },
  } as const;
  const allocate = vi.fn().mockResolvedValue(replay);
  const service = new domain.Bookings({ allocate });
  await expect(service.book(input)).resolves.toEqual(replay);
  for (const change of [{ eventId: "other" }, { tickets: 1 }])
    await expect(service.book({ ...input, ...change })).rejects.toMatchObject({
      code: "IDEMPOTENCY_CONFLICT",
    });
  expect(allocate).toHaveBeenCalledTimes(3);
});

it("checks eligibility at the exact allocation instant", () => {
  const at = new Date(100);
  const state = { dateTime: new Date(101), deletedAt: null, seatsAvailable: 2 };
  domain.assertBookable(state, at, 2);
  for (const e of [undefined, { ...state, deletedAt: at }])
    expect(() => domain.assertBookable(e, at, 1)).toThrow("EVENT_NOT_FOUND");
  for (const t of [99, 100])
    expect(() =>
      domain.assertBookable({ ...state, dateTime: new Date(t) }, at, 3),
    ).toThrow("EVENT_ALREADY_STARTED");
  expect(() => domain.assertBookable(state, at, 3)).toThrow(
    "INSUFFICIENT_SEATS",
  );
});

import * as management from "../../src/management";
it("evaluates cancellation eligibility at the revised instant", () => {
  const at = new Date(100);
  for (const t of [99, 100, 101]) {
    const start = new Date(t).toISOString();
    expect(management.canCancel("CONFIRMED", start, false, at)).toBe(t > 100);
    expect(management.canCancel("CANCELLED", start, false, at)).toBe(false);
    expect(management.canCancel("CONFIRMED", start, true, at)).toBe(false);
  }
});

it("requests only the owner history and propagates storage failures", async () => {
  const event = {
    id: "event",
    eventCode: "E",
    name: "Show",
    venue: "Hall",
    dateTime: new Date(101).toISOString(),
    category: "OTHER",
  };
  const history = vi
    .fn()
    .mockResolvedValueOnce(
      [false, true].map((deleted) => ({
        booking,
        event,
        deleted,
        at: new Date(100),
      })),
    )
    .mockRejectedValueOnce(Error("offline"));
  const service = new management.BookingManagement({ history });
  expect(await service.history("user")).toEqual(
    [true, false].map((canCancel) => ({ ...booking, event, canCancel })),
  );
  expect(history).toHaveBeenCalledExactlyOnceWith("user");
  await expect(service.history("user")).rejects.toThrow("offline");
});

it("delegates only the owner and booking ID once", async () => {
  const row = {
    ...booking,
    status: "CANCELLED",
    cancelledAt: booking.bookedAt,
  };
  const cancelOwned = vi.fn().mockResolvedValueOnce(row);
  const service = new management.Cancellations({ cancelOwned });
  await expect(service.cancel("user", "one")).resolves.toEqual(row);
  expect(cancelOwned).toHaveBeenCalledExactlyOnceWith("user", "one");
  for (const code of [
    "BOOKING_NOT_FOUND",
    "BOOKING_ALREADY_CANCELLED",
    "EVENT_ALREADY_STARTED",
  ]) {
    cancelOwned.mockRejectedValueOnce(Error(code));
    await expect(service.cancel("user", "one")).rejects.toThrow(code);
  }
});
