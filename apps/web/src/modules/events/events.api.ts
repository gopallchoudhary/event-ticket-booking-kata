import {
  addSeats,
  createEvent,
  eventDto,
  eventIdParam,
  eventListQuery,
  eventListResponse,
  type EventCategory,
  type EventDto,
  updateEvent,
} from "@repo/contracts";
import type { AxiosInstance } from "axios";
import {
  getApiErrorMessage,
  parseApiError,
  type ParsedApiError,
} from "../../lib/api-error";

export type EventFilterInput = {
  q?: string;
  name?: string;
  venue?: string;
  minPrice?: string;
  maxPrice?: string;
  category?: EventCategory;
  from?: string;
  to?: string;
  includePast?: boolean;
};

export type CreateEventPayload = {
  eventCode: string;
  name: string;
  venue: string;
  category: EventCategory;
  dateTime: string;
  ticketPrice: string;
  totalSeats: number;
};

export type UpdateEventPayload = Partial<
  Omit<CreateEventPayload, "totalSeats">
>;

export type EventsApi = {
  list: (filter?: EventFilterInput) => Promise<EventDto[]>;
  getById: (id: string) => Promise<EventDto>;
  create: (input: CreateEventPayload) => Promise<EventDto>;
  update: (id: string, input: UpdateEventPayload) => Promise<EventDto>;
  addSeats: (id: string, quantity: number) => Promise<EventDto>;
  softDelete: (id: string) => Promise<void>;
};

export type { ParsedApiError };

function nonBlank(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Checks whether a route/filter string matches the shared event UUID contract. */
export function isValidEventId(id: string | undefined): id is string {
  return typeof id === "string" && eventIdParam.safeParse({ id }).success;
}

/** Validates and serializes catalog filters into query parameters matching @repo/contracts. */
export function serializeEventFilterParams(
  filter: EventFilterInput = {},
): Record<string, string> {
  const candidate = {
    ...(nonBlank(filter.q) ? { q: nonBlank(filter.q) } : {}),
    ...(nonBlank(filter.name) ? { name: nonBlank(filter.name) } : {}),
    ...(nonBlank(filter.venue) ? { venue: nonBlank(filter.venue) } : {}),
    ...(nonBlank(filter.minPrice)
      ? { minPrice: nonBlank(filter.minPrice) }
      : {}),
    ...(nonBlank(filter.maxPrice)
      ? { maxPrice: nonBlank(filter.maxPrice) }
      : {}),
    ...(filter.category ? { category: filter.category } : {}),
    ...(nonBlank(filter.from) ? { from: nonBlank(filter.from) } : {}),
    ...(nonBlank(filter.to) ? { to: nonBlank(filter.to) } : {}),
    ...(filter.includePast ? { includePast: "true" as const } : {}),
  };

  const parsed = eventListQuery.parse(candidate);
  const params: Record<string, string> = {};

  if (parsed.q) params.q = parsed.q;
  if (parsed.name) params.name = parsed.name;
  if (parsed.venue) params.venue = parsed.venue;
  if (parsed.minPrice !== undefined) params.minPrice = parsed.minPrice;
  if (parsed.maxPrice !== undefined) params.maxPrice = parsed.maxPrice;
  if (parsed.category) params.category = parsed.category;
  if (parsed.from) params.from = parsed.from.toISOString();
  if (parsed.to) params.to = parsed.to.toISOString();
  if (parsed.includePast) params.includePast = "true";

  return params;
}

/** Extracts status, code, and safe message from a backend API error response. */
export function parseEventsApiError(error: unknown): ParsedApiError {
  return parseApiError(error);
}

/** Identifies missing or soft-deleted event responses cleanly. */
export function isEventNotFoundError(error: unknown): boolean {
  const parsed = parseApiError(error);
  return parsed.status === 404 || parsed.code === "EVENT_NOT_FOUND";
}

/** Resolves a user-safe error message without exposing internal diagnostics. */
export function getEventErrorMessage(error: unknown, fallback: string): string {
  return getApiErrorMessage(error, fallback);
}

/** Constructs the typed events API client over the shared credentialed Axios instance. */
export function createEventsApi(client: AxiosInstance): EventsApi {
  return {
    list: async (filter) => {
      const params = serializeEventFilterParams(filter);
      const res = await client.get("/events", { params });
      return eventListResponse.parse(res.data).events;
    },
    getById: async (id) => {
      const parsed = eventIdParam.safeParse({ id });
      if (!parsed.success) {
        throw new Error("Invalid event identifier.");
      }
      const res = await client.get(`/events/${parsed.data.id}`);
      return eventDto.parse(res.data);
    },
    create: async (input) => {
      const parsed = createEvent.parse(input);
      const res = await client.post("/events", {
        eventCode: parsed.eventCode,
        name: parsed.name,
        venue: parsed.venue,
        category: parsed.category,
        dateTime: parsed.dateTime.toISOString(),
        ticketPrice: parsed.ticketPrice,
        totalSeats: parsed.totalSeats,
      });
      return eventDto.parse(res.data);
    },
    update: async (id, input) => {
      const parsedId = eventIdParam.safeParse({ id });
      if (!parsedId.success) {
        throw new Error("Invalid event identifier.");
      }
      const parsed = updateEvent.parse(input);
      const payload: Record<string, unknown> = {};
      if (parsed.eventCode !== undefined) payload.eventCode = parsed.eventCode;
      if (parsed.name !== undefined) payload.name = parsed.name;
      if (parsed.venue !== undefined) payload.venue = parsed.venue;
      if (parsed.category !== undefined) payload.category = parsed.category;
      if (parsed.dateTime !== undefined) {
        payload.dateTime = parsed.dateTime.toISOString();
      }
      if (parsed.ticketPrice !== undefined) {
        payload.ticketPrice = parsed.ticketPrice;
      }

      const res = await client.patch(`/events/${parsedId.data.id}`, payload);
      return eventDto.parse(res.data);
    },
    addSeats: async (id, quantity) => {
      const parsedId = eventIdParam.safeParse({ id });
      if (!parsedId.success) {
        throw new Error("Invalid event identifier.");
      }
      const parsedBody = addSeats.parse({ quantity });
      const res = await client.post(
        `/events/${parsedId.data.id}/seats`,
        parsedBody,
      );
      return eventDto.parse(res.data);
    },
    softDelete: async (id) => {
      const parsedId = eventIdParam.safeParse({ id });
      if (!parsedId.success) {
        throw new Error("Invalid event identifier.");
      }
      await client.delete(`/events/${parsedId.data.id}`);
    },
  };
}
