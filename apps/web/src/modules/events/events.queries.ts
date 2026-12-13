import type { EventDto } from "@repo/contracts";
import { useQuery } from "@tanstack/react-query";
import { eventKeys as sharedEventKeys } from "../../lib/query-keys";
import {
  type EventFilterInput,
  type EventsApi,
  isValidEventId,
  serializeEventFilterParams,
} from "./events.api";

export const eventKeys = {
  all: sharedEventKeys.all,
  list: (filter: EventFilterInput = {}) =>
    sharedEventKeys.listParams(serializeEventFilterParams(filter)),
  detail: sharedEventKeys.detail,
};

/** Queries active or filtered events with deterministic contract-validated keys. */
export function useEventsQuery(api: EventsApi, filter: EventFilterInput = {}) {
  const params = serializeEventFilterParams(filter);
  return useQuery<EventDto[]>({
    queryKey: sharedEventKeys.listParams(params),
    queryFn: () => api.list(filter),
    staleTime: 30_000,
    retry: false,
  });
}

/** Queries a single active event by UUID, skipping network calls when the ID is malformed. */
export function useEventDetailQuery(api: EventsApi, id: string | undefined) {
  const valid = isValidEventId(id);
  return useQuery<EventDto>({
    queryKey: eventKeys.detail(valid ? id : "invalid"),
    queryFn: () => api.getById(id ?? ""),
    enabled: valid,
    staleTime: 30_000,
    retry: false,
  });
}
