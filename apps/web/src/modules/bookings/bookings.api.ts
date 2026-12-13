import {
  bookingBody,
  bookingDto,
  bookingHistory,
  bookingKey,
  bookingParams,
  eventIdParam,
  type BookingDto,
  type BookingHistory,
} from "@repo/contracts";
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

/** Constructs the typed bookings API client over the shared credentialed Axios instance. */
export function createBookingsApi(client: AxiosInstance): BookingsApi {
  return {
    book: async (input) => {
      const parsedId = bookingParams.safeParse({ id: input.eventId });
      if (!parsedId.success) {
        throw new Error("Invalid event identifier.");
      }
      const parsedBody = bookingBody.safeParse({ tickets: input.tickets });
      if (!parsedBody.success) {
        throw new Error("Ticket count must be a positive whole number.");
      }
      const parsedKey = bookingKey.safeParse(input.idempotencyKey);
      if (!parsedKey.success) {
        throw new Error("Invalid booking idempotency key.");
      }

      const res = await client.post(
        `/events/${parsedId.data.id}/book`,
        parsedBody.data,
        {
          headers: {
            "Idempotency-Key": parsedKey.data,
          },
        },
      );
      return bookingDto.parse(res.data);
    },
    listMine: async () => {
      const res = await client.get("/bookings/me");
      return bookingHistory.parse(res.data).bookings;
    },
    cancel: async (bookingId) => {
      const parsedId = eventIdParam.safeParse({ id: bookingId });
      if (!parsedId.success) {
        throw new Error("Invalid booking identifier.");
      }
      const res = await client.post(`/bookings/${parsedId.data.id}/cancel`, {});
      return bookingDto.parse(res.data);
    },
  };
}
