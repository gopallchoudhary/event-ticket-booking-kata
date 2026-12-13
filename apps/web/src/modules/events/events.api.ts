import {
  eventDto,
  eventIdParam,
  eventListQuery,
  eventListResponse,
  type EventCategory,
  type EventDto,
} from "@repo/contracts";
import { AxiosError, type AxiosInstance } from "axios";
import { z } from "zod";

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

export type EventsApi = {
  list: (filter?: EventFilterInput) => Promise<EventDto[]>;
  getById: (id: string) => Promise<EventDto>;
};

export type ParsedApiError = {
  status?: number;
  code?: string;
  message?: string;
};

const apiErrorPayload = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
  }),
});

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
  if (!(error instanceof AxiosError)) return {};
  const status = error.response?.status;
  const parsed = apiErrorPayload.safeParse(error.response?.data);
  if (!parsed.success) {
    return { status };
  }
  return {
    status,
    code: parsed.data.error.code,
    message: parsed.data.error.message,
  };
}

/** Identifies missing or soft-deleted event responses cleanly. */
export function isEventNotFoundError(error: unknown): boolean {
  const parsed = parseEventsApiError(error);
  return parsed.status === 404 || parsed.code === "EVENT_NOT_FOUND";
}

/** Resolves a user-safe error message without exposing internal diagnostics. */
export function getEventErrorMessage(error: unknown, fallback: string): string {
  return parseEventsApiError(error).message ?? fallback;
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
  };
}
