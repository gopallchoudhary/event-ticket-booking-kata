import type { BookingDto } from "@repo/contracts";
import { useMutation, useQuery } from "@tanstack/react-query";
import { bookingKeys } from "../../lib/query-keys";
import type {
  BookTicketsInput,
  BookingHistoryItem,
  BookingsApi,
} from "./bookings.api";

export { bookingKeys };

export function useMyBookingsQuery(_api: BookingsApi, enabled = true) {
  return useQuery<BookingHistoryItem[]>({
    queryKey: bookingKeys.me,
    queryFn: async () => {
      throw new Error("useMyBookingsQuery not implemented");
    },
    enabled,
    retry: false,
  });
}

export function useBookTicketsMutation(_api: BookingsApi) {
  return useMutation<BookingDto, unknown, BookTicketsInput>({
    mutationFn: async () => {
      throw new Error("useBookTicketsMutation not implemented");
    },
  });
}

export function useCancelBookingMutation(_api: BookingsApi) {
  return useMutation<BookingDto, unknown, string>({
    mutationFn: async () => {
      throw new Error("useCancelBookingMutation not implemented");
    },
  });
}
