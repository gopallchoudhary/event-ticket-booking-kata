import type { EventDto, Profile } from "@repo/contracts";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { createApiClient } from "../../src/lib/api-client";
import type { AuthApi } from "../../src/modules/auth/auth.api";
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
  const api = createEventsApi(createApiClient());
  const authApi = makeFakeAuth(user);

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route
            path="/events/:id"
            element={<EventDetailPage api={api} authApi={authApi} />}
          />
          <Route path="/login" element={<LocationEcho />} />
          <Route path="/events" element={<div>Catalog route</div>} />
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
});
