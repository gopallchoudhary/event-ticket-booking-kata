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
