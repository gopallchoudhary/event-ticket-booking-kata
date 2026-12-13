import { expect, it } from "vitest";
import {
  addSeats,
  createEvent,
  eventCategory,
  eventDto,
  eventIdParam,
  eventListQuery,
  eventListResponse,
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

  expect(
    createEvent.parse({ ...validPayload, ticketPrice: "0" }).ticketPrice,
  ).toBe("0.00");
  expect(
    createEvent.parse({ ...validPayload, ticketPrice: 19.99 }).ticketPrice,
  ).toBe("19.99");

  for (const category of [
    "CONCERT",
    "CONFERENCE",
    "SPORTS",
    "THEATRE",
    "OTHER",
  ]) {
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
    expect(createEvent.safeParse({ ...validPayload, ...patch }).success).toBe(
      false,
    );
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
  for (const invalid of [
    {},
    { quantity: 0 },
    { quantity: -2 },
    { quantity: 1.5 },
    { quantity: 10, extra: true },
  ]) {
    expect(addSeats.safeParse(invalid).success).toBe(false);
  }

  const validId = crypto.randomUUID();
  expect(eventIdParam.parse({ id: validId })).toEqual({ id: validId });
  expect(eventIdParam.safeParse({ id: "not-a-uuid" }).success).toBe(false);
});

it("validates the name filter by Unicode code points", () => {
  const value = "🎷".repeat(160);
  expect(eventListQuery.parse({ name: ` ${value} `, q: " " })).toEqual({
    name: value,
    includePast: false,
  });
  for (const name of [" ", value + "x", "a\0b", ["a", "b"]]) {
    expect(eventListQuery.safeParse({ name }).success).toBe(false);
  }
});

it("validates the venue filter by Unicode code points", () => {
  const value = "🎷".repeat(200);
  expect(eventListQuery.parse({ venue: ` ${value} `, q: " " })).toEqual({
    venue: value,
    includePast: false,
  });
  for (const venue of [" ", value + "x", "a\0b", ["a", "b"]]) {
    expect(eventListQuery.safeParse({ venue }).success).toBe(false);
  }
});

it("normalizes price filters and rejects malformed bounds", () => {
  for (const key of ["minPrice", "maxPrice"]) {
    for (const [raw, normalized] of [
      ["0", "0.00"],
      [" 10 ", "10.00"],
      ["9.9", "9.90"],
      ["1.01", "1.01"],
    ]) {
      expect(eventListQuery.parse({ [key]: raw })).toMatchObject({
        [key]: normalized,
      });
    }
    for (const raw of [
      "",
      " ",
      "-1",
      "01",
      "1.",
      "1.005",
      "1e2",
      "NaN",
      "Infinity",
      ["1", "2"],
    ]) {
      expect(eventListQuery.safeParse({ [key]: raw }).success).toBe(false);
    }
  }
});

it("orders price bounds without losing cents", () => {
  const low = "9007199254740992.01";
  const high = "9007199254740992.02";
  const valid = (minPrice: string, maxPrice: string) =>
    eventListQuery.safeParse({ minPrice, maxPrice }).success;
  expect(valid("10", "9.99")).toBe(false);
  expect(valid("9.99", "10")).toBe(true);
  expect(valid("10.0", "10.00")).toBe(true);
  expect(valid(low, high)).toBe(true);
  expect(valid(high, low)).toBe(false);
});

it("validates event list query filters and public event DTO envelopes", () => {
  expect(eventListQuery.parse({})).toEqual({ includePast: false });
  expect(
    eventListQuery.parse({
      q: "  summit ",
      category: "CONFERENCE",
      from: "2027-06-01T00:00:00.000Z",
      to: "2027-06-30T23:59:59.000Z",
      includePast: "true",
    }),
  ).toEqual({
    q: "summit",
    category: "CONFERENCE",
    from: new Date("2027-06-01T00:00:00.000Z"),
    to: new Date("2027-06-30T23:59:59.000Z"),
    includePast: true,
  });

  for (const invalid of [
    { category: "BOGUS" },
    { includePast: "yes" },
    { from: "not-a-date" },
    { from: "2027-07-02T00:00:00.000Z", to: "2027-07-01T00:00:00.000Z" },
    { unknown: "1" },
  ]) {
    expect(eventListQuery.safeParse(invalid).success).toBe(false);
  }

  const dto = {
    id: crypto.randomUUID(),
    eventCode: "CONF-2026",
    name: "Engineering Summit",
    venue: "Main Hall",
    category: "CONFERENCE",
    dateTime: "2027-06-15T18:30:00.000Z",
    ticketPrice: "24.50",
    totalSeats: 50,
    seatsAvailable: 42,
    createdAt: "2026-12-13T00:00:00.000Z",
    updatedAt: "2026-12-13T00:00:00.000Z",
  };
  expect(eventDto.parse(dto)).toEqual(dto);
  expect(eventListResponse.parse({ events: [dto] })).toEqual({ events: [dto] });
  expect(eventDto.safeParse({ ...dto, ticketPrice: "24.5" }).success).toBe(
    false,
  );
});
