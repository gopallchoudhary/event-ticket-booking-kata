import type { EventDto, Profile } from "@repo/contracts";
import { QueryClient } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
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

const adminProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Boss Admin",
  email: "boss@example.com",
  role: "ADMIN",
};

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

function makeAuthDeps(user: Profile | null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const api: AuthApi = {
    me: vi.fn(async () => user),
    login: vi.fn(async () => user ?? userProfile),
    register: vi.fn(async () => user ?? userProfile),
    refresh: vi.fn(async () => user),
    logout: vi.fn(async () => {}),
  };
  const coordinator = new SessionCoordinator({
    tabId: "tab-shell",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
  });
  return { queryClient, api, coordinator };
}

describe("Responsive Event Tickets shell and public landing routes", () => {
  it("serves public hero & catalog at /, renders SiteFooter without Cal.com copy, and redirects * to /", async () => {
    server.use(
      http.get(apiUrl("/events"), () =>
        HttpResponse.json({ events: [sampleEvent] }),
      ),
    );

    const { queryClient, api, coordinator } = makeAuthDeps(null);
    const view = render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={["/unknown-route"]}
      />,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: /live events/i }),
    ).toBeInTheDocument();
    expect(
      await screen.findByText("Systems Engineering Summit"),
    ).toBeInTheDocument();

    const banner = screen.getByRole("banner");
    const brandLink = within(banner).getByRole("link", {
      name: /event tickets/i,
    });
    expect(brandLink).toHaveAttribute("href", "/");

    const footer = screen.getByRole("contentinfo");
    expect(footer).toHaveTextContent(/event tickets/i);
    expect(view.container.textContent).not.toMatch(/cal\.com/i);
    coordinator.dispose();
  });

  it("adapts TopNav links, 36px user avatar initials, unique Sign out button, and mobile menu sheet", async () => {
    const user = userEvent.setup();
    server.use(
      http.get(apiUrl("/events"), () =>
        HttpResponse.json({ events: [sampleEvent] }),
      ),
    );

    const userDeps = makeAuthDeps(userProfile);
    const userView = render(
      <AppView
        api={userDeps.api}
        coordinator={userDeps.coordinator}
        queryClient={userDeps.queryClient}
        initialEntries={["/"]}
      />,
    );

    await waitFor(() => expect(screen.getByText("AW")).toBeInTheDocument());
    expect(screen.getAllByRole("button", { name: /sign out/i })).toHaveLength(
      1,
    );
    expect(
      screen.queryByRole("link", { name: /^admin$/i }),
    ).not.toBeInTheDocument();

    const menuButton = screen.getByRole("button", {
      name: /open navigation menu/i,
    });
    expect(menuButton).toHaveAttribute("aria-expanded", "false");
    await user.click(menuButton);
    expect(menuButton).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("dialog", { name: /mobile navigation/i }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(
      screen.queryByRole("dialog", { name: /mobile navigation/i }),
    ).not.toBeInTheDocument();
    userView.unmount();
    userDeps.coordinator.dispose();

    const adminDeps = makeAuthDeps(adminProfile);
    render(
      <AppView
        api={adminDeps.api}
        coordinator={adminDeps.coordinator}
        queryClient={adminDeps.queryClient}
        initialEntries={["/admin"]}
      />,
    );
    expect(
      await screen.findByRole("heading", { name: /admin workspace/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^admin$/i })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /sign out/i })).toHaveLength(
      1,
    );
    adminDeps.coordinator.dispose();
  });

  it("routes /events/:id directly to EventDetailPage", async () => {
    server.use(
      http.get(apiUrl(`/events/${sampleEvent.id}`), () =>
        HttpResponse.json(sampleEvent),
      ),
    );

    const { queryClient, api, coordinator } = makeAuthDeps(null);
    render(
      <AppView
        api={api}
        coordinator={coordinator}
        queryClient={queryClient}
        initialEntries={[`/events/${sampleEvent.id}`]}
      />,
    );

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: "Systems Engineering Summit",
      }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("link", { name: /sign in to reserve tickets/i }),
    ).toBeInTheDocument();
    coordinator.dispose();
  });
});
