import { it, expect } from "vitest";
import * as api from "../../src/bookings";
const id = "f0a13531-4276-4a21-8b34-973c85a312eb";
it("requires a canonical event UUID and strict booking quantity", () => {
  expect(api.bookingParams.parse({ id: id.toUpperCase() })).toEqual({ id });
  expect(api.bookingParams.safeParse({ id: "no" }).success).toBe(false);
  for (const tickets of [1, 2147483647])
    expect(api.bookingBody.parse({ tickets })).toEqual({ tickets });
  for (const tickets of [0, -1, 1.5, 2147483648, null, true, "2", undefined])
    expect(api.bookingBody.safeParse({ tickets }).success).toBe(false);
  for (const key of ["userId", "price", "status"])
    expect(api.bookingBody.safeParse({ tickets: 1, [key]: id }).success).toBe(
      false,
    );
});

it("accepts only single visible keys without commas", () => {
  for (const key of ["K", "a".repeat(128)])
    expect(api.bookingKey.parse(key)).toBe(key);
  for (const key of [
    undefined,
    "",
    " ",
    "a b",
    "a,b",
    "é",
    "a".repeat(129),
    ["a", "b"],
  ])
    expect(api.bookingKey.safeParse(key).success).toBe(false);
});

it("limits booking responses to valid public snapshots", () => {
  const bookedAt = "2040-01-01T00:00:00.000Z";
  const row = {
    id,
    userId: id,
    eventId: id,
    tickets: 2,
    ticketUnitPrice: "1.25",
    totalPrice: "2.50",
    bookedAt,
    status: "CONFIRMED",
    cancelledAt: null,
  };
  expect(api.bookingDto.parse(row)).toEqual(row);
  const cancelled = { ...row, status: "CANCELLED", cancelledAt: bookedAt };
  expect(api.bookingDto.parse(cancelled)).toEqual(cancelled);
  for (const invalid of [
    { idempotencyKey: "secret" },
    { bookedAt: "today" },
    { totalPrice: "2.5" },
    { ticketUnitPrice: 1 },
    { cancelledAt: bookedAt },
    { status: "CANCELLED" },
  ])
    expect(api.bookingDto.safeParse({ ...row, ...invalid }).success).toBe(
      false,
    );
});

it("accepts only strict matching history entries", () => {
  const bookedAt = "2030-01-01T00:00:00.000Z";
  const row = {
    id,
    userId: id,
    eventId: id,
    tickets: 1,
    ticketUnitPrice: "1.20",
    totalPrice: "1.20",
    status: "CONFIRMED",
    bookedAt,
    cancelledAt: null,
    canCancel: true,
    event: {
      id,
      eventCode: "E",
      name: "Concert",
      venue: "Hall",
      category: "CONCERT",
      dateTime: bookedAt,
    },
  };
  for (const bookings of [
    [],
    [
      row,
      { ...row, status: "CANCELLED", cancelledAt: bookedAt, canCancel: false },
    ],
  ])
    expect(api.bookingHistory.parse({ bookings })).toEqual({ bookings });
  for (const change of [
    { idempotencyKey: "private" },
    { event: { ...row.event, deletedAt: null } },
    { eventId: "fc93a24b-e53b-47b3-8272-176cfc8d790e" },
    { totalPrice: "1.2" },
    { cancelledAt: bookedAt },
    { canCancel: undefined },
    { bookedAt: "yesterday" },
  ])
    expect(
      api.bookingHistory.safeParse({ bookings: [{ ...row, ...change }] })
        .success,
    ).toBe(false);
});

it("allows only an empty cancellation and canonical ID", () => {
  expect(api.bookingParams.parse({ id: id.toUpperCase() })).toEqual({ id });
  expect(api.bookingParams.safeParse({ id: "bad" }).success).toBe(false);
  for (const body of [undefined, {}])
    expect(api.cancellationBody.safeParse(body).success).toBe(true);
  for (const body of [
    null,
    [],
    { tickets: 1 },
    { status: "CANCELLED" },
    { userId: id },
    { eventId: id },
  ])
    expect(api.cancellationBody.safeParse(body).success).toBe(false);
});
