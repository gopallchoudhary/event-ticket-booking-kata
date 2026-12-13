import type { EventDto } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import { isApiErrorCode } from "../../src/lib/api-error";
import { bookingKeys, eventKeys } from "../../src/lib/query-keys";
import { createEventsApi } from "../../src/modules/events/events.api";
import {
  useAddSeatsMutation,
  useCreateEventMutation,
  useDeleteEventMutation,
  useUpdateEventMutation,
} from "../../src/modules/events/events.queries";
import { apiUrl, setupMswServer } from "../helpers/msw";

const eventId = "11111111-1111-4111-8111-111111111111";

const createdEvent: EventDto = {
  id: eventId,
  eventCode: "CONF-2026-01",
  name: "Systems Engineering Summit",
  venue: "Bengaluru International Centre",
  category: "CONFERENCE",
  dateTime: "2026-12-28T18:00:00.000Z",
  ticketPrice: "24.50",
  totalSeats: 50,
  seatsAvailable: 50,
  createdAt: "2026-12-13T10:00:00.000Z",
  updatedAt: "2026-12-13T10:00:00.000Z",
};

const server = setupMswServer();

describe("createEventsApi admin operations", () => {
  it("validates payloads locally and calls create, update (no seats), addSeats, and softDelete with CSRF", async () => {
    let seenMethod = "";
    let seenCsrf = "";
    let seenBody: unknown = null;

    server.use(
      http.post(apiUrl("/events"), async ({ request }) => {
        seenMethod = request.method;
        seenCsrf = request.headers.get("X-CSRF-Protection") ?? "";
        seenBody = await request.json();
        return HttpResponse.json(createdEvent, { status: 201 });
      }),
      http.patch(apiUrl(`/events/${eventId}`), async ({ request }) => {
        seenMethod = request.method;
        seenCsrf = request.headers.get("X-CSRF-Protection") ?? "";
        seenBody = await request.json();
        return HttpResponse.json({
          ...createdEvent,
          name: "Systems Engineering Summit v2",
          ticketPrice: "29.00",
        });
      }),
      http.post(apiUrl(`/events/${eventId}/seats`), async ({ request }) => {
        seenMethod = request.method;
        seenCsrf = request.headers.get("X-CSRF-Protection") ?? "";
        seenBody = await request.json();
        return HttpResponse.json({
          ...createdEvent,
          totalSeats: 60,
          seatsAvailable: 60,
        });
      }),
      http.delete(apiUrl(`/events/${eventId}`), ({ request }) => {
        seenMethod = request.method;
        seenCsrf = request.headers.get("X-CSRF-Protection") ?? "";
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const api = createEventsApi(createApiClient());

    await expect(
      api.create({
        eventCode: "CONF-2026-01",
        name: "Bad Price",
        venue: "Main",
        category: "CONFERENCE",
        dateTime: "2026-12-28T18:00:00.000Z",
        ticketPrice: "10.125",
        totalSeats: 10,
      }),
    ).rejects.toThrow();

    const created = await api.create({
      eventCode: "CONF-2026-01",
      name: "Systems Engineering Summit",
      venue: "Bengaluru International Centre",
      category: "CONFERENCE",
      dateTime: "2026-12-28T18:00:00.000Z",
      ticketPrice: "24.5",
      totalSeats: 50,
    });
    expect(seenMethod).toBe("POST");
    expect(seenCsrf).toBe("1");
    expect(seenBody).toMatchObject({ ticketPrice: "24.50", totalSeats: 50 });
    expect(created).toEqual(createdEvent);

    await expect(api.update(eventId, {})).rejects.toThrow();
    const updated = await api.update(eventId, {
      name: "Systems Engineering Summit v2",
      ticketPrice: "29",
    });
    expect(seenMethod).toBe("PATCH");
    expect(seenCsrf).toBe("1");
    expect(seenBody).toEqual({
      name: "Systems Engineering Summit v2",
      ticketPrice: "29.00",
    });
    expect(updated.name).toBe("Systems Engineering Summit v2");

    await expect(api.addSeats(eventId, 0)).rejects.toThrow();
    const expanded = await api.addSeats(eventId, 10);
    expect(seenMethod).toBe("POST");
    expect(seenCsrf).toBe("1");
    expect(seenBody).toEqual({ quantity: 10 });
    expect(expanded.totalSeats).toBe(60);

    await expect(api.softDelete("bad-id")).rejects.toThrow(/invalid/i);
    await api.softDelete(eventId);
    expect(seenMethod).toBe("DELETE");
    expect(seenCsrf).toBe("1");
  });

  it("identifies 409 EVENT_CODE_TAKEN, EVENT_ALREADY_STARTED, and EVENT_HAS_CONFIRMED_BOOKINGS errors", async () => {
    expect.assertions(3);
    server.use(
      http.post(apiUrl("/events"), () =>
        HttpResponse.json(
          {
            error: { code: "EVENT_CODE_TAKEN", message: "Code already used." },
          },
          { status: 409 },
        ),
      ),
      http.post(apiUrl(`/events/${eventId}/seats`), () =>
        HttpResponse.json(
          {
            error: {
              code: "EVENT_ALREADY_STARTED",
              message: "Event already started.",
            },
          },
          { status: 409 },
        ),
      ),
      http.delete(apiUrl(`/events/${eventId}`), () =>
        HttpResponse.json(
          {
            error: {
              code: "EVENT_HAS_CONFIRMED_BOOKINGS",
              message: "Confirmed bookings block deletion.",
            },
          },
          { status: 409 },
        ),
      ),
    );

    const api = createEventsApi(createApiClient());

    await api
      .create({
        eventCode: "CONF-2026-01",
        name: "Test",
        venue: "Main",
        category: "CONFERENCE",
        dateTime: "2026-12-28T18:00:00.000Z",
        ticketPrice: "20.00",
        totalSeats: 10,
      })
      .catch((err: unknown) => {
        expect(isApiErrorCode(err, "EVENT_CODE_TAKEN")).toBe(true);
      });

    await api.addSeats(eventId, 5).catch((err: unknown) => {
      expect(isApiErrorCode(err, "EVENT_ALREADY_STARTED")).toBe(true);
    });

    await api.softDelete(eventId).catch((err: unknown) => {
      expect(isApiErrorCode(err, "EVENT_HAS_CONFIRMED_BOOKINGS")).toBe(true);
    });
  });
});

describe("admin events TanStack Query mutations", () => {
  it("invalidates eventKeys and bookingKeys cleanly after create, update, addSeats, and softDelete", async () => {
    server.use(
      http.post(apiUrl("/events"), () =>
        HttpResponse.json(createdEvent, { status: 201 }),
      ),
      http.patch(apiUrl(`/events/${eventId}`), () =>
        HttpResponse.json(createdEvent),
      ),
      http.post(apiUrl(`/events/${eventId}/seats`), () =>
        HttpResponse.json(createdEvent),
      ),
      http.delete(
        apiUrl(`/events/${eventId}`),
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: { mutations: { retry: false } },
    });
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const api = createEventsApi(createApiClient());

    const createHook = renderHook(() => useCreateEventMutation(api), {
      wrapper,
    });
    await act(async () => {
      await createHook.result.current.mutateAsync({
        eventCode: "CONF-2026-01",
        name: "Test",
        venue: "Main",
        category: "CONFERENCE",
        dateTime: "2026-12-28T18:00:00.000Z",
        ticketPrice: "20.00",
        totalSeats: 10,
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });

    invalidateSpy.mockClear();
    const updateHook = renderHook(() => useUpdateEventMutation(api), {
      wrapper,
    });
    await act(async () => {
      await updateHook.result.current.mutateAsync({
        id: eventId,
        input: { name: "Renamed" },
      });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: eventKeys.detail(eventId),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bookingKeys.me });

    invalidateSpy.mockClear();
    const seatsHook = renderHook(() => useAddSeatsMutation(api), { wrapper });
    await act(async () => {
      await seatsHook.result.current.mutateAsync({ id: eventId, quantity: 5 });
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: eventKeys.detail(eventId),
    });

    invalidateSpy.mockClear();
    const deleteHook = renderHook(() => useDeleteEventMutation(api), {
      wrapper,
    });
    await act(async () => {
      await deleteHook.result.current.mutateAsync(eventId);
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: eventKeys.all });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: eventKeys.detail(eventId),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: bookingKeys.me });
  });
});
