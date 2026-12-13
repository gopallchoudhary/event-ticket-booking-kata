import type { BookingDto, EventDto, Profile } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import type { AuthApi } from "../../src/modules/auth/auth.api";
import { createBookingsApi } from "../../src/modules/bookings/bookings.api";
import { createEventsApi } from "../../src/modules/events/events.api";
import { EventDetailPage } from "../../src/modules/events/pages/EventDetailPage";
import { apiUrl, setupMswServer } from "../helpers/msw";

const activeEvent: EventDto = {
  id: "11111111-1111-4111-8111-111111111111",
  eventCode: "THEA-2026-07",
  name: "Hamlet Evening Matinee",
  venue: "Civic Opera House",
  category: "THEATRE",
  dateTime: "2026-12-24T19:30:00.000Z",
  ticketPrice: "75.00",
  totalSeats: 200,
  seatsAvailable: 14,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
};

const soldOutEvent: EventDto = {
  ...activeEvent,
  id: "22222222-2222-4222-8222-222222222222",
  eventCode: "THEA-2026-08",
  seatsAvailable: 0,
};

const signedInUser: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Alice",
  email: "alice@example.com",
  role: "USER",
};

const server = setupMswServer();

function LocationEcho() {
  const location = useLocation();
  const state = (location.state as { from?: string } | null) ?? null;
  return (
    <div data-testid="login-echo">
      {location.pathname}|{state?.from ?? ""}
    </div>
  );
}

function makeFakeAuth(user: Profile | null): AuthApi {
  return {
    me: async () => user,
    login: async () => {
      throw new Error("unused");
    },
    register: async () => {
      throw new Error("unused");
    },
    refresh: async () => user,
    logout: async () => {},
  };
}

function renderDetail(initialEntry: string, user: Profile | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const client = createApiClient();
  const api = createEventsApi(client);
  const bookingsApi = createBookingsApi(client);
  const authApi = makeFakeAuth(user);

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/events/:id"
            element={
              <EventDetailPage
                api={api}
                authApi={authApi}
                bookingsApi={bookingsApi}
              />
            }
          />
          <Route path="/login" element={<LocationEcho />} />
          <Route path="/events" element={<div>Catalog route</div>} />
          <Route path="/dashboard" element={<div>Dashboard route</div>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("EventDetailPage", () => {
  it("renders full metadata, price, capacity, and anonymous sign-in return CTA without img tags", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl(`/events/${activeEvent.id}`), () =>
        HttpResponse.json(activeEvent),
      ),
    );

    const view = renderDetail(`/events/${activeEvent.id}`, null);

    expect(
      await screen.findByRole("heading", { level: 1, name: activeEvent.name }),
    ).toBeInTheDocument();
    expect(screen.getByText("THEA-2026-07")).toBeInTheDocument();
    expect(screen.getByText("Civic Opera House")).toBeInTheDocument();
    expect(screen.getByText("$75.00")).toBeInTheDocument();
    expect(screen.getByText("14 / 200 seats left")).toBeInTheDocument();
    expect(view.container.querySelectorAll("img")).toHaveLength(0);

    const cta = await screen.findByRole("link", {
      name: /sign in to reserve tickets/i,
    });
    expect(cta).toHaveAttribute("href", "/login");
    await user.click(cta);
    expect(screen.getByTestId("login-echo")).toHaveTextContent(
      `/login|/events/${activeEvent.id}`,
    );
  });

  it("shows sold-out status when seatsAvailable is 0 and authenticated readiness when open & signed in", async () => {
    server.use(
      http.get(apiUrl(`/events/${soldOutEvent.id}`), () =>
        HttpResponse.json(soldOutEvent),
      ),
      http.get(apiUrl(`/events/${activeEvent.id}`), () =>
        HttpResponse.json(activeEvent),
      ),
    );

    const soldOutView = renderDetail(
      `/events/${soldOutEvent.id}`,
      signedInUser,
    );
    expect(await screen.findByText("Sold out")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /sign in to reserve tickets/i }),
    ).not.toBeInTheDocument();
    soldOutView.unmount();

    renderDetail(`/events/${activeEvent.id}`, signedInUser);
    expect(
      await screen.findByText(/eligible for booking/i),
    ).toBeInTheDocument();
    expect(screen.getByText("alice@example.com")).toBeInTheDocument();
  });

  it("rejects malformed UUIDs without calling the API and handles 404 and retryable 503 states", async () => {
    const user = userEvent.setup();
    let requestCount = 0;
    let shouldFail503 = true;

    server.use(
      http.get(apiUrl("/events/:id"), ({ params }) => {
        requestCount += 1;
        if (params.id === "33333333-3333-4333-8333-333333333333") {
          return HttpResponse.json(
            {
              error: {
                code: "EVENT_NOT_FOUND",
                message: "Event could not be found.",
              },
            },
            { status: 404 },
          );
        }
        if (shouldFail503) {
          return HttpResponse.json(
            {
              error: {
                code: "EVENTS_UNAVAILABLE",
                message: "Event service temporarily unavailable.",
              },
            },
            { status: 503 },
          );
        }
        return HttpResponse.json(activeEvent);
      }),
    );

    const malformed = renderDetail("/events/not-a-id");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /invalid event/i,
    );
    expect(requestCount).toBe(0);
    expect(
      screen.getByRole("link", { name: /back to events/i }),
    ).toHaveAttribute("href", "/events");
    malformed.unmount();

    const notFound = renderDetail(
      "/events/33333333-3333-4333-8333-333333333333",
    );
    expect(
      await screen.findByRole("heading", { name: /event not found/i }),
    ).toBeInTheDocument();
    expect(requestCount).toBe(1);
    expect(
      screen.getByRole("link", { name: /browse all events/i }),
    ).toHaveAttribute("href", "/events");
    notFound.unmount();

    renderDetail(`/events/${activeEvent.id}`);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      /temporarily unavailable/i,
    );

    shouldFail503 = false;
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(
      await screen.findByRole("heading", { level: 1, name: activeEvent.name }),
    ).toBeInTheDocument();
  });

  it("validates quantity, preserves Idempotency-Key on 503 retry, rotates key on edit, and renders confirmation + DESIGN.md chrome", async () => {
    const user = userEvent.setup();
    const seenKeys: string[] = [];
    let attempt = 0;
    let resolvePending!: (res: Response) => void;
    let updatedSeats = activeEvent.seatsAvailable;

    server.use(
      http.get(apiUrl(`/events/${activeEvent.id}`), () =>
        HttpResponse.json({ ...activeEvent, seatsAvailable: updatedSeats }),
      ),
      http.post(
        apiUrl(`/events/${activeEvent.id}/book`),
        async ({ request }) => {
          attempt += 1;
          seenKeys.push(request.headers.get("Idempotency-Key") ?? "");
          expect(request.headers.get("X-CSRF-Protection")).toBe("1");

          if (attempt === 1) {
            return new Promise<Response>((resolve) => {
              resolvePending = resolve;
            });
          }
          if (attempt === 2) {
            const payload: BookingDto = {
              id: "55555555-5555-4555-8555-555555555555",
              userId: signedInUser.id,
              eventId: activeEvent.id,
              tickets: 2,
              ticketUnitPrice: "75.00",
              totalPrice: "150.00",
              bookedAt: "2026-12-13T12:00:00.000Z",
              status: "CONFIRMED",
              cancelledAt: null,
            };
            updatedSeats = 12;
            return HttpResponse.json(payload, { status: 201 });
          }
          const payload: BookingDto = {
            id: "66666666-6666-4666-8666-666666666666",
            userId: signedInUser.id,
            eventId: activeEvent.id,
            tickets: 3,
            ticketUnitPrice: "75.00",
            totalPrice: "225.00",
            bookedAt: "2026-12-13T12:05:00.000Z",
            status: "CONFIRMED",
            cancelledAt: null,
          };
          updatedSeats = 9;
          return HttpResponse.json(payload, { status: 201 });
        },
      ),
    );

    const view = renderDetail(`/events/${activeEvent.id}`, signedInUser);

    const qtyInput = await screen.findByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "0");
    await user.click(screen.getByRole("button", { name: /reserve tickets/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/positive/i);
    expect(attempt).toBe(0);

    await user.clear(qtyInput);
    await user.type(qtyInput, "1.5");
    await user.click(screen.getByRole("button", { name: /reserve tickets/i }));
    expect(attempt).toBe(0);

    await user.clear(qtyInput);
    await user.type(qtyInput, "2");
    const submitBtn = screen.getByRole("button", { name: /reserve tickets/i });
    await user.click(submitBtn);

    expect(submitBtn).toBeDisabled();
    await waitFor(() => expect(resolvePending).toBeTypeOf("function"));
    resolvePending(
      HttpResponse.json(
        {
          error: {
            code: "EVENTS_UNAVAILABLE",
            message: "Booking temporarily unavailable.",
          },
        },
        { status: 503 },
      ),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /temporarily unavailable/i,
    );

    // Retry with identical quantity must reuse the exact same Idempotency-Key.
    await user.click(screen.getByRole("button", { name: /reserve tickets/i }));
    expect(await screen.findByText(/booking confirmed/i)).toBeInTheDocument();
    expect(screen.getByText("$150.00")).toBeInTheDocument();
    expect(seenKeys[0]).toBeTruthy();
    expect(seenKeys[1]).toBe(seenKeys[0]);
    expect(
      screen.getByRole("link", { name: /view my bookings/i }),
    ).toHaveAttribute("href", "/dashboard");
    await waitFor(() =>
      expect(screen.getByText("12 / 200 seats left")).toBeInTheDocument(),
    );

    // Editing quantity rotates to a fresh Idempotency-Key.
    await user.clear(qtyInput);
    await user.type(qtyInput, "3");
    await user.click(screen.getByRole("button", { name: /reserve tickets/i }));
    expect(await screen.findByText("$225.00")).toBeInTheDocument();
    expect(seenKeys[2]).toBeTruthy();
    expect(seenKeys[2]).not.toBe(seenKeys[1]);

    expect(view.container.innerHTML).not.toMatch(/indigo-|font-bold|cal\.com/i);
  });

  it("allows ADMIN self-booking and surfaces 409 conflicts without breaking inputs", async () => {
    const user = userEvent.setup();
    const adminUser: Profile = {
      id: "00000000-0000-4000-8000-000000000002",
      name: "Boss Admin",
      email: "boss@example.com",
      role: "ADMIN",
    };

    server.use(
      http.get(apiUrl(`/events/${activeEvent.id}`), () =>
        HttpResponse.json(activeEvent),
      ),
      http.post(apiUrl(`/events/${activeEvent.id}/book`), () =>
        HttpResponse.json(
          {
            error: {
              code: "INSUFFICIENT_SEATS",
              message: "Only 1 seat remains for this event.",
            },
          },
          { status: 409 },
        ),
      ),
    );

    renderDetail(`/events/${activeEvent.id}`, adminUser);
    const qtyInput = await screen.findByLabelText(/tickets/i);
    await user.clear(qtyInput);
    await user.type(qtyInput, "5");
    await user.click(screen.getByRole("button", { name: /reserve tickets/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /only 1 seat remains/i,
    );
    expect(qtyInput).toHaveValue(5);
  });
});
