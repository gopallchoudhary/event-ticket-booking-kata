import { expect, it } from "vitest";
import {
  addSeats,
  createEvent,
  eventCategory,
  eventIdParam,
  updateEvent,
} from "../../src";

const validPayload = {
  eventCode: " CONF-2026 ",
  name: " Engineering Summit ",
  venue: " Main Hall ",
  category: "CONFERENCE",
  dateTime: "2027-06-15T18:30:00.000Z",
  ticketPrice: 24.5,
  totalSeats: 50,
};

it("validates event creation payloads, exact two-decimal prices, and positive seat bounds", () => {
  const parsed = createEvent.parse(validPayload);
  expect(parsed).toEqual({
    eventCode: "CONF-2026",
    name: "Engineering Summit",
    venue: "Main Hall",
    category: "CONFERENCE",
    dateTime: new Date("2027-06-15T18:30:00.000Z"),
    ticketPrice: "24.50",
    totalSeats: 50,
  });

  expect(createEvent.parse({ ...validPayload, ticketPrice: "0" }).ticketPrice).toBe("0.00");
  expect(createEvent.parse({ ...validPayload, ticketPrice: 19.99 }).ticketPrice).toBe("19.99");

  for (const category of ["CONCERT", "CONFERENCE", "SPORTS", "THEATRE", "OTHER"]) {
    expect(eventCategory.parse(category)).toBe(category);
  }
  expect(eventCategory.safeParse("FESTIVAL").success).toBe(false);

  for (const patch of [
    { eventCode: "   " },
    { eventCode: "A".repeat(65) },
    { name: "" },
    { name: "N".repeat(161) },
    { venue: " " },
    { venue: "V".repeat(201) },
    { category: "UNKNOWN" },
    { dateTime: "2027-06-15T18:30:00" },
    { dateTime: "not-a-date" },
    { ticketPrice: -1 },
    { ticketPrice: "-0.01" },
    { ticketPrice: 10.125 },
    { ticketPrice: "10.125" },
    { ticketPrice: "01.50" },
    { ticketPrice: Number.POSITIVE_INFINITY },
    { totalSeats: 0 },
    { totalSeats: -5 },
    { totalSeats: 1.5 },
    { totalSeats: 2_147_483_648 },
    { seatsAvailable: 50 },
    { id: crypto.randomUUID() },
  ]) {
    expect(createEvent.safeParse({ ...validPayload, ...patch }).success).toBe(false);
  }
});

it("allows partial metadata updates while blocking inventory overwrites and empty payloads", () => {
  expect(
    updateEvent.parse({
      name: " Updated Summit ",
      ticketPrice: "100",
    }),
  ).toEqual({
    name: "Updated Summit",
    ticketPrice: "100.00",
  });

  for (const invalid of [
    {},
    { totalSeats: 60 },
    { seatsAvailable: 10 },
    { name: "Ok", seatsAvailable: 10 },
    { unknownField: "x" },
    { ticketPrice: "12.345" },
  ]) {
    expect(updateEvent.safeParse(invalid).success).toBe(false);
  }
});

it("validates add-seats quantities and UUID route parameters", () => {
  expect(addSeats.parse({ quantity: 10 })).toEqual({ quantity: 10 });
  for (const invalid of [{}, { quantity: 0 }, { quantity: -2 }, { quantity: 1.5 }, { quantity: 10, extra: true }]) {
    expect(addSeats.safeParse(invalid).success).toBe(false);
  }

  const validId = crypto.randomUUID();
  expect(eventIdParam.parse({ id: validId })).toEqual({ id: validId });
  expect(eventIdParam.safeParse({ id: "not-a-uuid" }).success).toBe(false);
});
