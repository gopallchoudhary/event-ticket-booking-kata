import type { BookingDto, BookingHistory } from "@repo/contracts";
import type { AxiosInstance } from "axios";

export type BookingHistoryItem = BookingHistory["bookings"][number];

export type BookTicketsInput = {
  eventId: string;
  tickets: number;
  idempotencyKey: string;
};

export type BookingsApi = {
  book: (input: BookTicketsInput) => Promise<BookingDto>;
  listMine: () => Promise<BookingHistoryItem[]>;
  cancel: (bookingId: string) => Promise<BookingDto>;
};

export function createBookingsApi(_client: AxiosInstance): BookingsApi {
  return {
    book: async () => {
      throw new Error("BookingsApi.book not implemented");
    },
    listMine: async () => {
      throw new Error("BookingsApi.listMine not implemented");
    },
    cancel: async () => {
      throw new Error("BookingsApi.cancel not implemented");
    },
  };
}
