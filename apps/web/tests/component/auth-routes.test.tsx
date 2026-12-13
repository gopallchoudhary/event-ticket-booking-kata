import type { Profile } from "@repo/contracts";
import { QueryClient } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { AppView } from "../../src/App";
import type { AuthApi } from "../../src/modules/auth/auth.api";
import { authKeys } from "../../src/modules/auth/auth.queries";
import {
  SessionCoordinator,
  type BroadcastChannelLike,
  type SessionBroadcast,
} from "../../src/modules/auth/session-coordinator";

const userProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Alice",
  email: "alice@example.com",
  role: "USER",
};

const adminProfile: Profile = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Boss",
  email: "boss@example.com",
  role: "ADMIN",
};

function createTestBus() {
  const listeners = new Set<(event: MessageEvent<SessionBroadcast>) => void>();
  const channel: BroadcastChannelLike = {
    postMessage: (message) => {
      const event = { data: message } as MessageEvent<SessionBroadcast>;
      for (const listener of listeners) listener(event);
    },
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
  };
  return channel;
}

function makeDeps(meImpl: AuthApi["me"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const api: AuthApi = {
    me: vi.fn(meImpl),
    login: vi.fn(async () => userProfile),
    register: vi.fn(async () => userProfile),
    refresh: vi.fn(async () => null),
    logout: vi.fn(async () => {}),
  };
  const channel = createTestBus();
  return { queryClient, api, channel };
}

it("shows loading state during /me hydration and redirects unauthenticated callers to /login", async () => {
  let resolveMe!: (value: Profile | null) => void;
  const { queryClient, api, channel } = makeDeps(
    () =>
      new Promise((resolve) => {
        resolveMe = resolve;
      }),
  );
  const coordinator = new SessionCoordinator({
    tabId: "tab-1",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
    channel,
  });

  render(
    <AppView
      api={api}
      coordinator={coordinator}
      queryClient={queryClient}
      initialEntries={["/dashboard"]}
    />,
  );

  expect(screen.getByRole("status")).toHaveTextContent(/checking/i);

  resolveMe(null);
  expect(
    await screen.findByRole("form", { name: /sign in/i }),
  ).toBeInTheDocument();
  coordinator.dispose();
});

it("enforces USER vs ADMIN route gates and clears session on cross-tab LOGOUT", async () => {
  const { queryClient, api, channel } = makeDeps(async () => userProfile);
  const coordinator = new SessionCoordinator({
    tabId: "tab-1",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
    channel,
    onSessionChange: (event) => {
      if (event.type === "LOGOUT") {
        queryClient.setQueryData(authKeys.me, null);
      }
    },
  });

  const first = render(
    <AppView
      api={api}
      coordinator={coordinator}
      queryClient={queryClient}
      initialEntries={["/admin"]}
    />,
  );

  expect(await screen.findByRole("alert")).toHaveTextContent(/access denied/i);
  first.unmount();

  const second = render(
    <AppView
      api={api}
      coordinator={coordinator}
      queryClient={queryClient}
      initialEntries={["/dashboard"]}
    />,
  );
  expect(await screen.findByText(/alice@example.com/i)).toBeInTheDocument();

  act(() => {
    channel.postMessage({ type: "LOGOUT", tabId: "tab-other" });
  });

  await waitFor(() => {
    expect(queryClient.getQueryData(authKeys.me)).toBeNull();
  });
  expect(
    await screen.findByRole("form", { name: /sign in/i }),
  ).toBeInTheDocument();
  second.unmount();
  coordinator.dispose();

  const adminDeps = makeDeps(async () => adminProfile);
  const adminCoordinator = new SessionCoordinator({
    tabId: "tab-admin",
    fetchMe: adminDeps.api.me,
    postRefresh: adminDeps.api.refresh,
    postLogout: adminDeps.api.logout,
    channel: adminDeps.channel,
  });

  render(
    <AppView
      api={adminDeps.api}
      coordinator={adminCoordinator}
      queryClient={adminDeps.queryClient}
      initialEntries={["/admin"]}
    />,
  );
  expect(
    await screen.findByRole("heading", { name: /admin workspace/i }),
  ).toBeInTheDocument();
  adminCoordinator.dispose();
});

it("triggers coordinator refresh from dashboard session control", async () => {
  const user = userEvent.setup();
  let currentUser: Profile | null = userProfile;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const api: AuthApi = {
    me: vi.fn(async () => currentUser),
    login: vi.fn(async () => userProfile),
    register: vi.fn(async () => userProfile),
    refresh: vi.fn(async () => {
      currentUser = userProfile;
      return userProfile;
    }),
    logout: vi.fn(async () => {}),
  };
  const channel = createTestBus();
  const coordinator = new SessionCoordinator({
    tabId: "tab-refresh",
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
    channel,
  });

  render(
    <AppView
      api={api}
      coordinator={coordinator}
      queryClient={queryClient}
      initialEntries={["/dashboard"]}
    />,
  );

  expect(await screen.findByText(/alice@example.com/i)).toBeInTheDocument();
  currentUser = null;
  await user.click(screen.getByRole("button", { name: /refresh session/i }));

  await waitFor(() => {
    expect(api.refresh).toHaveBeenCalledTimes(1);
  });
  coordinator.dispose();
});
