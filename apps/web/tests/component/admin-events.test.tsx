import type { EventDto, Profile } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { AppView } from "../../src/App";
import { createApiClient } from "../../src/lib/api-client";
import { isApiErrorCode } from "../../src/lib/api-error";
import { bookingKeys, eventKeys } from "../../src/lib/query-keys";
import type { AuthApi } from "../../src/modules/auth/auth.api";
import { SessionCoordinator } from "../../src/modules/auth/session-coordinator";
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

const adminProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Boss Admin",
  email: "boss@example.com",
  role: "ADMIN",
};

const bookedEventId = "22222222-2222-4222-8222-222222222222";

const bookedEvent: EventDto = {
  id: bookedEventId,
  eventCode: "CONC-2026-88",
  name: "Booked Arena Show",
  venue: "City Arena",
  category: "CONCERT",
  dateTime: "2027-01-15T20:00:00.000Z",
  ticketPrice: "55.00",
  totalSeats: 100,
  seatsAvailable: 95,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

function renderAdminApp() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const api: AuthApi = {
    me: vi.fn(async () => adminProfile),
    login: vi.fn(async () => adminProfile),
    register: vi.fn(async () => adminProfile),
    refresh: vi.fn(async () => adminProfile),
    logout: vi.fn(async () => {}),
  };
  const coordinator = new SessionCoordinator({
    tabId: "tab-admin-console",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
  });

  const view = render(
    <AppView
      api={api}
      coordinator={coordinator}
      queryClient={queryClient}
      initialEntries={["/admin"]}
    />,
  );
  return { ...view, coordinator };
}

describe("AdminEventsWorkspace on /admin", () => {
  it("loads includePast roster with 503 retry, creates events with validation and 409 handling, and enforces DESIGN.md tokens", async () => {
    const user = userEvent.setup();
    let roster: EventDto[] = [];
    let failInitial = true;
    let createCalls = 0;

    server.use(
      http.get(apiUrl("/events"), ({ request }) => {
        const url = new URL(request.url);
        expect(url.searchParams.get("includePast")).toBe("true");
        if (failInitial) {
          return HttpResponse.json(
            {
              error: {
                code: "EVENTS_UNAVAILABLE",
                message: "Admin roster unavailable.",
              },
            },
            { status: 503 },
          );
        }
        return HttpResponse.json({ events: roster });
      }),
      http.post(apiUrl("/events"), async ({ request }) => {
        createCalls += 1;
        const body = (await request.json()) as { eventCode: string };
        if (body.eventCode === "DUP-1") {
          return HttpResponse.json(
            {
              error: {
                code: "EVENT_CODE_TAKEN",
                message: "Event code already exists.",
              },
            },
            { status: 409 },
          );
        }
        roster = [createdEvent];
        return HttpResponse.json(createdEvent, { status: 201 });
      }),
    );

    const view = renderAdminApp();

    expect(
      await screen.findByRole("heading", { name: /admin workspace/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /back to dashboard/i }),
    ).toHaveAttribute("href", "/dashboard");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /admin roster unavailable/i,
    );

    failInitial = false;
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(await screen.findByText(/no events found/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/event code/i), "DUP-1");
    await user.type(screen.getByLabelText(/event name/i), "Summit");
    await user.type(screen.getByLabelText(/venue/i), "Main Hall");
    await user.type(
      screen.getByLabelText(/date and time/i),
      "2020-01-01T10:00",
    );
    await user.type(screen.getByLabelText(/ticket price/i), "24.5");
    await user.type(screen.getByLabelText(/total seats/i), "50");
    await user.click(screen.getByRole("button", { name: /create event/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/future/i);
    expect(createCalls).toBe(0);

    const dateInput = screen.getByLabelText(/date and time/i);
    await user.clear(dateInput);
    await user.type(dateInput, "2030-06-15T18:00");
    await user.click(screen.getByRole("button", { name: /create event/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /event code already exists/i,
    );
    expect(screen.getByLabelText(/event code/i)).toHaveValue("DUP-1");

    const codeInput = screen.getByLabelText(/event code/i);
    await user.clear(codeInput);
    await user.type(codeInput, "CONF-2026-01");
    await user.click(screen.getByRole("button", { name: /create event/i }));

    expect(
      await screen.findByText("Systems Engineering Summit"),
    ).toBeInTheDocument();
    expect(screen.getByText("CONF-2026-01")).toBeInTheDocument();
    expect(view.container.innerHTML).not.toMatch(/indigo-|font-bold|cal\.com/i);
    view.coordinator.dispose();
  });

  it("updates metadata without seat fields, adds seats atomically, and gates deletion with confirmation & 409 handling", async () => {
    const user = userEvent.setup();
    let eventsList: EventDto[] = [createdEvent, bookedEvent];

    server.use(
      http.get(apiUrl("/events"), () =>
        HttpResponse.json({ events: eventsList }),
      ),
      http.patch(apiUrl(`/events/${eventId}`), async ({ request }) => {
        const body = (await request.json()) as Record<string, unknown>;
        expect(body).not.toHaveProperty("totalSeats");
        expect(body).not.toHaveProperty("seatsAvailable");
        const updated: EventDto = {
          ...createdEvent,
          name: String(body.name ?? createdEvent.name),
        };
        eventsList = eventsList.map((e) => (e.id === eventId ? updated : e));
        return HttpResponse.json(updated);
      }),
      http.post(apiUrl(`/events/${eventId}/seats`), async ({ request }) => {
        const body = (await request.json()) as { quantity: number };
        const updated: EventDto = {
          ...eventsList.find((e) => e.id === eventId)!,
          totalSeats: 50 + body.quantity,
          seatsAvailable: 50 + body.quantity,
        };
        eventsList = eventsList.map((e) => (e.id === eventId ? updated : e));
        return HttpResponse.json(updated);
      }),
      http.delete(apiUrl(`/events/${bookedEventId}`), () =>
        HttpResponse.json(
          {
            error: {
              code: "EVENT_HAS_CONFIRMED_BOOKINGS",
              message: "Cannot delete event with confirmed bookings.",
            },
          },
          { status: 409 },
        ),
      ),
      http.delete(apiUrl(`/events/${eventId}`), () => {
        eventsList = eventsList.filter((e) => e.id !== eventId);
        return new HttpResponse(null, { status: 204 });
      }),
    );

    const view = renderAdminApp();
    expect(
      await screen.findByText("Systems Engineering Summit"),
    ).toBeInTheDocument();

    const firstCard = screen.getByTestId(`admin-event-${eventId}`);
    await user.click(
      within(firstCard).getByRole("button", { name: /edit metadata/i }),
    );
    const editForm = within(firstCard).getByRole("form", {
      name: /edit event metadata/i,
    });
    expect(
      within(editForm).queryByLabelText(/total seats/i),
    ).not.toBeInTheDocument();

    const editName = within(editForm).getByLabelText(/event name/i);
    await user.clear(editName);
    await user.type(editName, "Systems Summit Revised");
    await user.click(
      within(editForm).getByRole("button", { name: /save changes/i }),
    );

    expect(
      await screen.findByText("Systems Summit Revised"),
    ).toBeInTheDocument();

    const seatsInput = within(firstCard).getByLabelText(/additional seats/i);
    await user.type(seatsInput, "15");
    await user.click(
      within(firstCard).getByRole("button", { name: /add seats/i }),
    );
    await waitFor(() =>
      expect(within(firstCard).getByText("65 / 65 seats")).toBeInTheDocument(),
    );

    const bookedCard = screen.getByTestId(`admin-event-${bookedEventId}`);
    await user.click(
      within(bookedCard).getByRole("button", { name: /delete event/i }),
    );
    expect(
      within(bookedCard).getByRole("dialog", { name: /delete event/i }),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(
      within(bookedCard).queryByRole("dialog", { name: /delete event/i }),
    ).not.toBeInTheDocument();

    await user.click(
      within(bookedCard).getByRole("button", { name: /delete event/i }),
    );
    await user.click(
      within(bookedCard).getByRole("button", { name: /confirm delete/i }),
    );
    expect(await within(bookedCard).findByRole("alert")).toHaveTextContent(
      /confirmed bookings/i,
    );
    expect(screen.getByText("Booked Arena Show")).toBeInTheDocument();

    await user.click(
      within(firstCard).getByRole("button", { name: /delete event/i }),
    );
    await user.click(
      within(firstCard).getByRole("button", { name: /confirm delete/i }),
    );
    await waitFor(() =>
      expect(
        screen.queryByTestId(`admin-event-${eventId}`),
      ).not.toBeInTheDocument(),
    );
    view.coordinator.dispose();
  });
});
