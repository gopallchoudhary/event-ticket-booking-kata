import type { EventCategory, EventDto } from "@repo/contracts";
import type { AxiosInstance } from "axios";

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

export function serializeEventFilterParams(
  _filter: EventFilterInput = {},
): Record<string, string> {
  return {};
}

export function parseEventsApiError(_error: unknown): ParsedApiError {
  return {};
}

export function isEventNotFoundError(_error: unknown): boolean {
  return false;
}

export function getEventErrorMessage(
  _error: unknown,
  fallback: string,
): string {
  return fallback;
}

export function createEventsApi(_client: AxiosInstance): EventsApi {
  return {
    list: async () => {
      throw new Error("EventsApi.list not implemented");
    },
    getById: async () => {
      throw new Error("EventsApi.getById not implemented");
    },
  };
}
