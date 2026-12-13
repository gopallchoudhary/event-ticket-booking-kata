import type { EventDto } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { HttpResponse, http } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import {
  createEventsApi,
  getEventErrorMessage,
  isEventNotFoundError,
} from "../../src/modules/events/events.api";
import {
  eventKeys,
  useEventDetailQuery,
  useEventsQuery,
} from "../../src/modules/events/events.queries";
import { apiUrl, setupMswServer } from "../helpers/msw";

const sampleEvent: EventDto = {
  id: "11111111-1111-4111-8111-111111111111",
  eventCode: "CONF-2026-01",
  name: "Systems Engineering Summit",
  venue: "Bengaluru International Centre",
  category: "CONFERENCE",
  dateTime: "2026-12-20T18:00:00.000Z",
  ticketPrice: "49.50",
  totalSeats: 120,
  seatsAvailable: 42,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const server = setupMswServer();

describe("createEventsApi", () => {
  it("lists active events with serialized filters and validates @repo/contracts payload", async () => {
    let capturedUrl = "";
    server.use(
      http.get(apiUrl("/events"), ({ request }) => {
        capturedUrl = request.url;
        return HttpResponse.json({ events: [sampleEvent] });
      }),
    );

    const api = createEventsApi(createApiClient());
    const events = await api.list({
      q: "  Summit  ",
      name: "",
      venue: "Bengaluru International Centre",
      minPrice: "10",
      maxPrice: "100.5",
      category: "CONFERENCE",
      from: "2026-12-19T00:00:00.000Z",
      to: "2026-12-25T23:59:59.000Z",
      includePast: true,
    });

    const parsed = new URL(capturedUrl);
    expect(parsed.pathname).toBe("/api/events");
    expect(parsed.searchParams.get("q")).toBe("Summit");
    expect(parsed.searchParams.has("name")).toBe(false);
    expect(parsed.searchParams.get("venue")).toBe(
      "Bengaluru International Centre",
    );
    expect(parsed.searchParams.get("minPrice")).toBe("10.00");
    expect(parsed.searchParams.get("maxPrice")).toBe("100.50");
    expect(parsed.searchParams.get("category")).toBe("CONFERENCE");
    expect(parsed.searchParams.get("from")).toBe("2026-12-19T00:00:00.000Z");
    expect(parsed.searchParams.get("to")).toBe("2026-12-25T23:59:59.000Z");
    expect(parsed.searchParams.get("includePast")).toBe("true");
    expect(events).toEqual([sampleEvent]);
  });

  it("rejects malformed event IDs locally without calling the API and fetches valid detail by ID", async () => {
    let hitCount = 0;
    server.use(
      http.get(apiUrl("/events/:id"), ({ params }) => {
        hitCount += 1;
        if (params.id === sampleEvent.id) {
          return HttpResponse.json(sampleEvent);
        }
        return HttpResponse.json(
          {
            error: {
              code: "EVENT_NOT_FOUND",
              message: "Event was not found.",
            },
          },
          { status: 404 },
        );
      }),
    );

    const api = createEventsApi(createApiClient());
    await expect(api.getById("not-a-uuid")).rejects.toThrow(/invalid/i);
    expect(hitCount).toBe(0);

    const detail = await api.getById(sampleEvent.id);
    expect(detail).toEqual(sampleEvent);
    expect(hitCount).toBe(1);
  });

  it("extracts safe error messages and identifies 404 EVENT_NOT_FOUND without leaking stack traces", async () => {
    server.use(
      http.get(apiUrl("/events/:id"), () =>
        HttpResponse.json(
          {
            error: {
              code: "EVENT_NOT_FOUND",
              message: "Event could not be found.",
            },
          },
          { status: 404 },
        ),
      ),
      http.get(apiUrl("/events"), () =>
        HttpResponse.json(
          {
            error: {
              code: "EVENTS_UNAVAILABLE",
              message: "Catalog temporarily unavailable.",
            },
          },
          { status: 503 },
        ),
      ),
    );

    const api = createEventsApi(createApiClient());

    try {
      await api.getById("22222222-2222-4222-8222-222222222222");
      throw new Error("Expected 404 error");
    } catch (error) {
      expect(isEventNotFoundError(error)).toBe(true);
      expect(getEventErrorMessage(error, "Fallback")).toBe(
        "Event could not be found.",
      );
    }

    try {
      await api.list();
      throw new Error("Expected 503 error");
    } catch (error) {
      expect(isEventNotFoundError(error)).toBe(false);
      expect(getEventErrorMessage(error, "Fallback")).toBe(
        "Catalog temporarily unavailable.",
      );
    }
  });
});

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
}

describe("events TanStack Query hooks", () => {
  it("builds deterministic query keys and loads filtered events via useEventsQuery", async () => {
    expect(eventKeys.list({ category: "CONCERT", q: " Jazz " })).toEqual([
      "events",
      "list",
      { category: "CONCERT", q: "Jazz" },
    ]);
    expect(eventKeys.detail(sampleEvent.id)).toEqual([
      "events",
      "detail",
      sampleEvent.id,
    ]);

    server.use(
      http.get(apiUrl("/events"), () =>
        HttpResponse.json({ events: [sampleEvent] }),
      ),
    );

    const api = createEventsApi(createApiClient());
    const { result } = renderHook(
      () => useEventsQuery(api, { category: "CONFERENCE" }),
      { wrapper: createWrapper() },
    );

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([sampleEvent]);
  });

  it("gates useEventDetailQuery on valid UUIDs and surfaces 404 EVENT_NOT_FOUND cleanly", async () => {
    let requestCount = 0;
    server.use(
      http.get(apiUrl("/events/:id"), ({ params }) => {
        requestCount += 1;
        if (params.id === sampleEvent.id) {
          return HttpResponse.json(sampleEvent);
        }
        return HttpResponse.json(
          {
            error: {
              code: "EVENT_NOT_FOUND",
              message: "Event was not found.",
            },
          },
          { status: 404 },
        );
      }),
    );

    const api = createEventsApi(createApiClient());

    const invalidHook = renderHook(() => useEventDetailQuery(api, "not-a-id"), {
      wrapper: createWrapper(),
    });
    expect(invalidHook.result.current.fetchStatus).toBe("idle");
    expect(requestCount).toBe(0);

    const missingHook = renderHook(
      () => useEventDetailQuery(api, "22222222-2222-4222-8222-222222222222"),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(missingHook.result.current.isError).toBe(true));
    expect(requestCount).toBe(1);
    expect(isEventNotFoundError(missingHook.result.current.error)).toBe(true);

    const validHook = renderHook(
      () => useEventDetailQuery(api, sampleEvent.id),
      { wrapper: createWrapper() },
    );
    await waitFor(() => expect(validHook.result.current.isSuccess).toBe(true));
    expect(validHook.result.current.data).toEqual(sampleEvent);
  });
});
