import type { BookingDto, BookingHistory } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import { bookingKeys, eventKeys } from "../../src/lib/query-keys";
import { createBookingsApi } from "../../src/modules/bookings/bookings.api";
import {
  useBookTicketsMutation,
  useCancelBookingMutation,
  useMyBookingsQuery,
} from "../../src/modules/bookings/bookings.queries";
import { apiUrl, setupMswServer } from "../helpers/msw";

const eventId = "11111111-1111-4111-8111-111111111111";
const bookingId = "33333333-3333-4333-8333-333333333333";
const userId = "00000000-0000-4000-8000-000000000001";

const confirmedBooking: BookingDto = {
  id: bookingId,
  userId,
  eventId,
  tickets: 2,
  ticketUnitPrice: "19.99",
  totalPrice: "39.98",
  bookedAt: "2026-12-13T10:00:00.000Z",
  status: "CONFIRMED",
  cancelledAt: null,
};

const cancelledBooking: BookingDto = {
  ...confirmedBooking,
  status: "CANCELLED",
  cancelledAt: "2026-12-13T10:15:00.000Z",
};

const historyItem: BookingHistory["bookings"][number] = {
  ...confirmedBooking,
  canCancel: true,
  event: {
    id: eventId,
    eventCode: "CONF-2026-01",
    name: "Systems Engineering Summit",
    venue: "Main Hall",
    category: "CONFERENCE",
    dateTime: "2026-12-20T18:00:00.000Z",
  },
};

const server = setupMswServer();

describe("createBookingsApi", () => {
  it("validates booking inputs locally and sends Idempotency-Key + X-CSRF-Protection: 1", async () => {
    let seenCount = 0;
    let seenCsrf = "";
    let seenKey = "";
    let seenBody: unknown = null;

    server.use(
      http.post(apiUrl(`/events/${eventId}/book`), async ({ request }) => {
        seenCount += 1;
        seenCsrf = request.headers.get("X-CSRF-Protection") ?? "";
        seenKey = request.headers.get("Idempotency-Key") ?? "";
        seenBody = await request.json();
        return HttpResponse.json(confirmedBooking, { status: 201 });
      }),
    );

    const api = createBookingsApi(createApiClient());

    await expect(
      api.book({ eventId: "bad-id", tickets: 2, idempotencyKey: "k-1" }),
    ).rejects.toThrow(/invalid/i);
    await expect(
      api.book({ eventId, tickets: 0, idempotencyKey: "k-1" }),
    ).rejects.toThrow();
    await expect(
      api.book({ eventId, tickets: 2, idempotencyKey: "bad,key" }),
    ).rejects.toThrow();
    expect(seenCount).toBe(0);

    const result = await api.book({
      eventId,
      tickets: 2,
      idempotencyKey: "retry-key-42",
    });

    expect(seenCount).toBe(1);
    expect(seenCsrf).toBe("1");
    expect(seenKey).toBe("retry-key-42");
    expect(seenBody).toEqual({ tickets: 2 });
    expect(result).toEqual(confirmedBooking);
  });

  it("fetches booking history and cancels bookings with {} payload + CSRF proof", async () => {
    let cancelCount = 0;
    let cancelCsrf = "";
    let cancelBody: unknown = null;

    server.use(
      http.get(apiUrl("/bookings/me"), () =>
        HttpResponse.json({ bookings: [historyItem] }),
      ),
      http.post(
        apiUrl(`/bookings/${bookingId}/cancel`),
        async ({ request }) => {
          cancelCount += 1;
          cancelCsrf = request.headers.get("X-CSRF-Protection") ?? "";
          cancelBody = await request.json();
          return HttpResponse.json(cancelledBooking);
        },
      ),
    );

    const api = createBookingsApi(createApiClient());
    const mine = await api.listMine();
    expect(mine).toEqual([historyItem]);

    await expect(api.cancel("bad-booking-id")).rejects.toThrow(/invalid/i);
    expect(cancelCount).toBe(0);

    const cancelled = await api.cancel(bookingId);
    expect(cancelCount).toBe(1);
    expect(cancelCsrf).toBe("1");
    expect(cancelBody).toEqual({});
    expect(cancelled).toEqual(cancelledBooking);
  });
});

describe("bookings TanStack Query hooks", () => {
  it("loads my bookings and invalidates booking + event caches on book and cancel", async () => {
    server.use(
      http.get(apiUrl("/bookings/me"), () =>
        HttpResponse.json({ bookings: [historyItem] }),
      ),
      http.post(apiUrl(`/events/${eventId}/book`), () =>
        HttpResponse.json(confirmedBooking, { status: 201 }),
      ),
      http.post(apiUrl(`/bookings/${bookingId}/cancel`), () =>
        HttpResponse.json(cancelledBooking),
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const api = createBookingsApi(createApiClient());

    const historyHook = renderHook(() => useMyBookingsQuery(api), { wrapper });
    await waitFor(() =>
      expect(historyHook.result.current.isSuccess).toBe(true),
    );
    expect(historyHook.result.current.data).toEqual([historyItem]);

    const bookHook = renderHook(() => useBookTicketsMutation(api), { wrapper });
    await act(async () => {
      await bookHook.result.current.mutateAsync({
        eventId,
        tickets: 2,
        idempotencyKey: "k-book",
      });
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bookingKeys.me });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: eventKeys.detail(eventId),
    });

    invalidateSpy.mockClear();

    const cancelHook = renderHook(() => useCancelBookingMutation(api), {
      wrapper,
    });
    await act(async () => {
      await cancelHook.result.current.mutateAsync(bookingId);
    });

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bookingKeys.me });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });
  });
});
