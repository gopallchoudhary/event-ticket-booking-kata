import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useMemo } from "react";
import {
  BrowserRouter,
  MemoryRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { SiteFooter } from "./components/layout/SiteFooter";
import { TopNav } from "./components/layout/TopNav";
import { createApiClient } from "./lib/api-client";
import { type AuthApi, createAuthApi } from "./modules/auth/auth.api";
import { authKeys } from "./modules/auth/auth.queries";
import { ProtectedRoute } from "./modules/auth/components/ProtectedRoute";
import { AdminPage } from "./modules/auth/pages/AdminPage";
import { DashboardPage } from "./modules/auth/pages/DashboardPage";
import { LoginPage } from "./modules/auth/pages/LoginPage";
import { RegisterPage } from "./modules/auth/pages/RegisterPage";
import { SessionCoordinator } from "./modules/auth/session-coordinator";
import {
  type BookingsApi,
  createBookingsApi,
} from "./modules/bookings/bookings.api";
import { createEventsApi, type EventsApi } from "./modules/events/events.api";
import { EventDetailPage } from "./modules/events/pages/EventDetailPage";
import { EventsPage } from "./modules/events/pages/EventsPage";

export type AppViewProps = {
  api?: AuthApi;
  eventsApi?: EventsApi;
  bookingsApi?: BookingsApi;
  coordinator?: SessionCoordinator;
  queryClient?: QueryClient;
  initialEntries?: string[];
};

function createSessionRuntime(queryClient: QueryClient) {
  const runtimeRef: { coordinator?: SessionCoordinator } = {};
  const client = createApiClient({
    refreshSession: () =>
      runtimeRef.coordinator?.refresh() ?? Promise.resolve(false),
    onUnrecoverableAuth: () => {
      queryClient.setQueryData(authKeys.me, null);
    },
  });
  const api = createAuthApi(client);
  const eventsApi = createEventsApi(client);
  const bookingsApi = createBookingsApi(client);
  const coordinator = new SessionCoordinator({
    fetchMe: api.me,
    postRefresh: api.refresh,
    postLogout: api.logout,
    onSessionChange: (event) => {
      if (event.type === "LOGOUT") {
        queryClient.setQueryData(authKeys.me, null);
        return;
      }
      if (event.user) {
        queryClient.setQueryData(authKeys.me, event.user);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
    },
  });
  runtimeRef.coordinator = coordinator;
  return { api, eventsApi, bookingsApi, coordinator };
}

function RouterShell({
  initialEntries,
  children,
}: {
  initialEntries?: string[];
  children: ReactNode;
}) {
  if (initialEntries) {
    return (
      <MemoryRouter initialEntries={initialEntries}>{children}</MemoryRouter>
    );
  }
  return <BrowserRouter>{children}</BrowserRouter>;
}

/** Root SPA view wiring public event catalog, detail pages, auth flows, and layout chrome. */
export function AppView(props: AppViewProps) {
  const runtime = useMemo(() => {
    const queryClient =
      props.queryClient ??
      new QueryClient({
        defaultOptions: {
          queries: { retry: false },
          mutations: { retry: false },
        },
      });
    if (props.api && props.coordinator) {
      return {
        queryClient,
        api: props.api,
        eventsApi: props.eventsApi ?? createEventsApi(createApiClient()),
        bookingsApi: props.bookingsApi ?? createBookingsApi(createApiClient()),
        coordinator: props.coordinator,
      };
    }
    return { queryClient, ...createSessionRuntime(queryClient) };
  }, [
    props.api,
    props.bookingsApi,
    props.coordinator,
    props.eventsApi,
    props.queryClient,
  ]);

  return (
    <QueryClientProvider client={runtime.queryClient}>
      <RouterShell initialEntries={props.initialEntries}>
        <div className="flex min-h-screen flex-col bg-canvas text-body">
          <TopNav api={runtime.api} coordinator={runtime.coordinator} />
          <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 md:px-6">
            <Routes>
              <Route
                path="/"
                element={
                  <EventsPage api={runtime.eventsApi} authApi={runtime.api} />
                }
              />
              <Route
                path="/events"
                element={
                  <EventsPage api={runtime.eventsApi} authApi={runtime.api} />
                }
              />
              <Route
                path="/events/:id"
                element={
                  <EventDetailPage
                    api={runtime.eventsApi}
                    authApi={runtime.api}
                    bookingsApi={runtime.bookingsApi}
                  />
                }
              />
              <Route
                path="/login"
                element={
                  <LoginPage
                    api={runtime.api}
                    coordinator={runtime.coordinator}
                  />
                }
              />
              <Route
                path="/register"
                element={<RegisterPage api={runtime.api} />}
              />
              <Route element={<ProtectedRoute api={runtime.api} />}>
                <Route
                  path="/dashboard"
                  element={
                    <DashboardPage
                      api={runtime.api}
                      coordinator={runtime.coordinator}
                      bookingsApi={runtime.bookingsApi}
                    />
                  }
                />
                <Route
                  path="/bookings"
                  element={
                    <DashboardPage
                      api={runtime.api}
                      coordinator={runtime.coordinator}
                      bookingsApi={runtime.bookingsApi}
                    />
                  }
                />
              </Route>
              <Route
                element={
                  <ProtectedRoute api={runtime.api} requiredRole="ADMIN" />
                }
              >
                <Route
                  path="/admin"
                  element={
                    <AdminPage
                      api={runtime.api}
                      eventsApi={runtime.eventsApi}
                    />
                  }
                />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <SiteFooter />
        </div>
      </RouterShell>
    </QueryClientProvider>
  );
}

export default function App() {
  return <AppView />;
}
