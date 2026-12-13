import { useQuery } from "@tanstack/react-query";
import type { EventDto } from "@repo/contracts";
import type { EventFilterInput, EventsApi } from "./events.api";

export const eventKeys = {
  all: ["events"] as const,
  list: (_filter: EventFilterInput = {}) => ["events", "list"] as const,
  detail: (_id: string) => ["events", "detail"] as const,
};

export function useEventsQuery(
  _api: EventsApi,
  _filter: EventFilterInput = {},
) {
  return useQuery<EventDto[]>({
    queryKey: eventKeys.list(_filter),
    queryFn: async () => {
      throw new Error("useEventsQuery not implemented");
    },
    retry: false,
  });
}

export function useEventDetailQuery(_api: EventsApi, _id: string | undefined) {
  return useQuery<EventDto>({
    queryKey: eventKeys.detail(_id ?? ""),
    queryFn: async () => {
      throw new Error("useEventDetailQuery not implemented");
    },
    enabled: false,
    retry: false,
  });
}
