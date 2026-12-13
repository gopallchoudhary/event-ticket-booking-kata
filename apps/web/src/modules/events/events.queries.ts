import type { EventDto } from "@repo/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  bookingKeys,
  eventKeys as sharedEventKeys,
} from "../../lib/query-keys";
import {
  type CreateEventPayload,
  type EventFilterInput,
  type EventsApi,
  isValidEventId,
  serializeEventFilterParams,
  type UpdateEventPayload,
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

/** Creates an event and invalidates catalog and roster queries. */
export function useCreateEventMutation(api: EventsApi) {
  const queryClient = useQueryClient();
  return useMutation<EventDto, unknown, CreateEventPayload>({
    mutationFn: (input) => api.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sharedEventKeys.all });
    },
  });
}

/** Updates non-inventory event metadata and invalidates event and booking history caches. */
export function useUpdateEventMutation(api: EventsApi) {
  const queryClient = useQueryClient();
  return useMutation<
    EventDto,
    unknown,
    { id: string; input: UpdateEventPayload }
  >({
    mutationFn: ({ id, input }) => api.update(id, input),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: sharedEventKeys.all });
      void queryClient.invalidateQueries({
        queryKey: sharedEventKeys.detail(variables.id),
      });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.me });
    },
  });
}

/** Atomically adds seat capacity to an active upcoming event. */
export function useAddSeatsMutation(api: EventsApi) {
  const queryClient = useQueryClient();
  return useMutation<EventDto, unknown, { id: string; quantity: number }>({
    mutationFn: ({ id, quantity }) => api.addSeats(id, quantity),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: sharedEventKeys.all });
      void queryClient.invalidateQueries({
        queryKey: sharedEventKeys.detail(variables.id),
      });
    },
  });
}

/** Soft-deletes an unbooked event and invalidates event and booking caches. */
export function useDeleteEventMutation(api: EventsApi) {
  const queryClient = useQueryClient();
  return useMutation<void, unknown, string>({
    mutationFn: (id) => api.softDelete(id),
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: sharedEventKeys.all });
      void queryClient.invalidateQueries({
        queryKey: sharedEventKeys.detail(id),
      });
      void queryClient.invalidateQueries({ queryKey: bookingKeys.me });
    },
  });
}
