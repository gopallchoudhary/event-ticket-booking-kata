import type { BookingDto, BookingHistory, Profile } from "@repo/contracts";
import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { HttpResponse, http } from "msw";
import { describe, expect, it, vi } from "vitest";
import { AppView } from "../../src/App";
import type { AuthApi } from "../../src/modules/auth/auth.api";
import { SessionCoordinator } from "../../src/modules/auth/session-coordinator";
import { apiUrl, setupMswServer } from "../helpers/msw";

const userProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Alice Walker",
  email: "alice@example.com",
  role: "USER",
};

const activeBooking: BookingHistory["bookings"][number] = {
  id: "33333333-3333-4333-8333-333333333333",
  userId: userProfile.id,
  eventId: "11111111-1111-4111-8111-111111111111",
  tickets: 2,
  ticketUnitPrice: "19.99",
  totalPrice: "39.98",
  bookedAt: "2026-12-13T10:00:00.000Z",
  status: "CONFIRMED",
  cancelledAt: null,
  canCancel: true,
  event: {
    id: "11111111-1111-4111-8111-111111111111",
    eventCode: "CONF-2026-01",
    name: "Distributed Systems Conf",
    venue: "Revised Hall B",
    category: "CONFERENCE",
    dateTime: "2026-12-25T18:00:00.000Z",
  },
};

const pastDeletedCancelledBooking: BookingHistory["bookings"][number] = {
  id: "44444444-4444-4444-8444-444444444444",
  userId: userProfile.id,
  eventId: "22222222-2222-4222-8222-222222222222",
  tickets: 1,
  ticketUnitPrice: "45.00",
  totalPrice: "45.00",
  bookedAt: "2026-12-10T09:00:00.000Z",
  status: "CANCELLED",
  cancelledAt: "2026-12-11T12:00:00.000Z",
  canCancel: false,
  event: {
    id: "22222222-2222-4222-8222-222222222222",
    eventCode: "THEA-OLD-01",
    name: "Archived Encore Night",
    venue: "Old Theatre",
    category: "THEATRE",
    dateTime: "2026-12-12T19:00:00.000Z",
  },
};

const server = setupMswServer();

function makeDeps(user: Profile | null = userProfile) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
  const api: AuthApi = {
    me: vi.fn(async () => user),
    login: vi.fn(async () => userProfile),
    register: vi.fn(async () => userProfile),
    refresh: vi.fn(async () => user),
    logout: vi.fn(async () => {}),
  };
  const coordinator = new SessionCoordinator({
    tabId: "tab-bookings",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
  });
  return { queryClient, api, coordinator };
}

describe("My Bookings history and whole-booking cancellation", () => {
  it("renders dashboard controls alongside ordered bookings, price snapshots, and DESIGN.md chrome", async () => {
    server.use(
      http.get(apiUrl("/bookings/me"), () =>
        HttpResponse.json({
          bookings: [activeBooking, pastDeletedCancelledBooking],
        }),
      ),
    );

    const { queryClient, api, coordinator } = makeDeps(userProfile);
    const view = render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={["/dashboard"]}
      />,
    );

    expect(
      await screen.findByRole("heading", { name: /welcome, alice walker/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: /my bookings/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Distributed Systems Conf"),
    ).toBeInTheDocument();
    expect(screen.getByText("Archived Encore Night")).toBeInTheDocument();
    expect(screen.getByText("$19.99")).toBeInTheDocument();
    expect(screen.getByText("$39.98")).toBeInTheDocument();
    expect(screen.getAllByText("$45.00").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByRole("button", { name: /cancel booking/i }),
    ).toHaveLength(1);
    expect(view.container.innerHTML).not.toMatch(/indigo-|font-bold|cal\.com/i);
    coordinator.dispose();
  });

  it("distinguishes empty state from 503 failure with retry and resolves /bookings route", async () => {
    const user = userEvent.setup();
    let failFirst = true;

    server.use(
      http.get(apiUrl("/bookings/me"), () => {
        if (failFirst) {
          return HttpResponse.json(
            {
              error: {
                code: "EVENTS_UNAVAILABLE",
                message: "Booking history temporarily unavailable.",
              },
            },
            { status: 503 },
          );
        }
        return HttpResponse.json({ bookings: [] });
      }),
    );

    const { queryClient, api, coordinator } = makeDeps(userProfile);
    render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={["/bookings"]}
      />,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /temporarily unavailable/i,
    );
    expect(screen.queryByText(/no bookings yet/i)).not.toBeInTheDocument();

    failFirst = false;
    await user.click(screen.getByRole("button", { name: /retry/i }));

    expect(await screen.findByText(/no bookings yet/i)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /browse events/i }),
    ).toHaveAttribute("href", "/events");
    coordinator.dispose();
  });

  it("enforces two-step Escape-dismissible cancellation, disables repeat clicks, and reconciles 409 conflicts", async () => {
    const user = userEvent.setup();
    let resolveCancel!: (res: Response) => void;
    let bookingsState: BookingHistory["bookings"] = [activeBooking];

    server.use(
      http.get(apiUrl("/bookings/me"), () =>
        HttpResponse.json({ bookings: bookingsState }),
      ),
      http.post(
        apiUrl(`/bookings/${activeBooking.id}/cancel`),
        async ({ request }) => {
          expect(request.headers.get("X-CSRF-Protection")).toBe("1");
          expect(await request.json()).toEqual({});
          return new Promise<Response>((resolve) => {
            resolveCancel = resolve;
          });
        },
      ),
    );

    const { queryClient, api, coordinator } = makeDeps(userProfile);
    render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={["/dashboard"]}
      />,
    );

    const cancelTrigger = await screen.findByRole("button", {
      name: /cancel booking/i,
    });
    await user.click(cancelTrigger);
    expect(
      screen.getByRole("dialog", { name: /cancel booking/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    await user.click(screen.getByRole("button", { name: /keep booking/i }));
    expect(
      screen.queryByRole("dialog", { name: /cancel booking/i }),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cancel booking/i }));
    const confirmBtn = screen.getByRole("button", {
      name: /confirm cancellation/i,
    });
    await user.click(confirmBtn);
    expect(confirmBtn).toBeDisabled();

    await waitFor(() => expect(resolveCancel).toBeTypeOf("function"));
    const cancelledPayload: BookingDto = {
      ...activeBooking,
      status: "CANCELLED",
      cancelledAt: "2026-12-13T12:20:00.000Z",
    };
    bookingsState = [
      {
        ...activeBooking,
        status: "CANCELLED",
        cancelledAt: "2026-12-13T12:20:00.000Z",
        canCancel: false,
      },
    ];
    resolveCancel(HttpResponse.json(cancelledPayload));

    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /cancel booking/i }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.getByText("CANCELLED")).toBeInTheDocument();
    coordinator.dispose();
  });

  it("surfaces 409 EVENT_ALREADY_STARTED on cancel and refreshes authoritative booking state", async () => {
    const user = userEvent.setup();
    let bookingsState: BookingHistory["bookings"] = [activeBooking];

    server.use(
      http.get(apiUrl("/bookings/me"), () =>
        HttpResponse.json({ bookings: bookingsState }),
      ),
      http.post(apiUrl(`/bookings/${activeBooking.id}/cancel`), () => {
        bookingsState = [{ ...activeBooking, canCancel: false }];
        return HttpResponse.json(
          {
            error: {
              code: "EVENT_ALREADY_STARTED",
              message:
                "Event has already started; booking cannot be cancelled.",
            },
          },
          { status: 409 },
        );
      }),
    );

    const { queryClient, api, coordinator } = makeDeps(userProfile);
    render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={["/dashboard"]}
      />,
    );

    await user.click(
      await screen.findByRole("button", { name: /cancel booking/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /confirm cancellation/i }),
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      /already started/i,
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: /cancel booking/i }),
      ).not.toBeInTheDocument(),
    );
    coordinator.dispose();
  });
});
