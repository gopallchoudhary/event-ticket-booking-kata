import { expect, it, vi } from "vitest";
import {
  EventsManagement,
  type EventRecord,
  type EventRepository,
} from "../../src/events";

const sampleEvent: EventRecord = {
  id: "00000000-0000-4000-8000-000000000010",
  eventCode: "CONF-2027",
  name: "Architecture Day",
  venue: "Hall A",
  category: "CONFERENCE",
  dateTime: "2027-06-15T12:00:00.000Z",
  ticketPrice: "49.50",
  totalSeats: 100,
  seatsAvailable: 100,
  createdAt: "2026-12-13T00:00:00.000Z",
  updatedAt: "2026-12-13T00:00:00.000Z",
};

function fakeRepo(overrides: Partial<EventRepository> = {}): EventRepository {
  return {
    list: vi.fn(async () => []),
    findById: vi.fn(async () => null),
    create: vi.fn(async () => sampleEvent),
    update: vi.fn(async () => sampleEvent),
    addSeats: vi.fn(async () => sampleEvent),
    softDelete: vi.fn(async () => undefined),
    ...overrides,
  };
}

it("delegates creation for strictly future timestamps and rejects exact start or past boundaries", async () => {
  const now = new Date("2027-06-15T12:00:00.000Z");
  const repo = fakeRepo();
  const service = new EventsManagement(repo, () => now);

  for (const invalidDate of [
    new Date("2027-06-15T12:00:00.000Z"),
    new Date("2027-06-15T11:59:59.999Z"),
  ]) {
    await expect(
      service.create({
        eventCode: "CONF-2027",
        name: "Architecture Day",
        venue: "Hall A",
        category: "CONFERENCE",
        dateTime: invalidDate,
        ticketPrice: "49.50",
        totalSeats: 100,
      }),
    ).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  }
  expect(repo.create).not.toHaveBeenCalled();

  const futureDate = new Date("2027-06-15T12:00:00.001Z");
  await expect(
    service.create({
      eventCode: "CONF-2027",
      name: "Architecture Day",
      venue: "Hall A",
      category: "CONFERENCE",
      dateTime: futureDate,
      ticketPrice: "49.50",
      totalSeats: 100,
    }),
  ).resolves.toEqual(sampleEvent);
  expect(repo.create).toHaveBeenCalledTimes(1);
});

it("passes catalog list filters through and rejects missing events on getById", async () => {
  const repo = fakeRepo({
    list: vi.fn(async () => [sampleEvent]),
    findById: vi
      .fn()
      .mockResolvedValueOnce(sampleEvent)
      .mockResolvedValueOnce(null),
  });
  const service = new EventsManagement(repo);

  await expect(
    service.list({ q: "Architecture", category: "CONFERENCE", includePast: false }),
  ).resolves.toEqual([sampleEvent]);
  expect(repo.list).toHaveBeenCalledWith({
    q: "Architecture",
    category: "CONFERENCE",
    includePast: false,
  });

  await expect(service.getById(sampleEvent.id)).resolves.toEqual(sampleEvent);
  await expect(
    service.getById("00000000-0000-4000-8000-000000000099"),
  ).rejects.toMatchObject({ code: "EVENT_NOT_FOUND" });
});
