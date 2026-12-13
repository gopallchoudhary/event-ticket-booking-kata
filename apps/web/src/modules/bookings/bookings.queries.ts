import type { BookingDto } from "@repo/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { bookingKeys, eventKeys } from "../../lib/query-keys";
import type {
  BookTicketsInput,
  BookingHistoryItem,
  BookingsApi,
} from "./bookings.api";

export { bookingKeys };

/** Fetches the authenticated caller's booking history in server order. */
export function useMyBookingsQuery(api: BookingsApi, enabled = true) {
  return useQuery<BookingHistoryItem[]>({
    queryKey: bookingKeys.me,
    queryFn: () => api.listMine(),
    enabled,
    staleTime: 30_000,
    retry: false,
  });
}

/** Reserves general-admission tickets and invalidates booking and event caches on commit/replay. */
export function useBookTicketsMutation(api: BookingsApi) {
  const queryClient = useQueryClient();
  return useMutation<BookingDto, unknown, BookTicketsInput>({
    mutationFn: (input) => api.book(input),
    onSuccess: (_booking, variables) => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.me });
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
      void queryClient.invalidateQueries({
        queryKey: eventKeys.detail(variables.eventId),
      });
    },
  });
}

/** Cancels an entire booking and invalidates booking history and event catalog queries. */
export function useCancelBookingMutation(api: BookingsApi) {
  const queryClient = useQueryClient();
  return useMutation<BookingDto, unknown, string>({
    mutationFn: (bookingId) => api.cancel(bookingId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookingKeys.me });
      void queryClient.invalidateQueries({ queryKey: eventKeys.all });
    },
  });
}
