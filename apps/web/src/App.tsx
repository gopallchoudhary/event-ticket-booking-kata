import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Ticket } from "lucide-react";
import { type ReactNode, useMemo } from "react";
import {
  BrowserRouter,
  Link,
  MemoryRouter,
  Navigate,
  Route,
  Routes,
} from "react-router-dom";
import { createApiClient } from "./lib/api-client";
import { type AuthApi, createAuthApi } from "./modules/auth/auth.api";
import {
  authKeys,
  useLogoutMutation,
  useSessionQuery,
} from "./modules/auth/auth.queries";
import { ProtectedRoute } from "./modules/auth/components/ProtectedRoute";
import { AdminPage } from "./modules/auth/pages/AdminPage";
import { DashboardPage } from "./modules/auth/pages/DashboardPage";
import { LoginPage } from "./modules/auth/pages/LoginPage";
import { RegisterPage } from "./modules/auth/pages/RegisterPage";
import { SessionCoordinator } from "./modules/auth/session-coordinator";

export type AppViewProps = {
  api?: AuthApi;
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
  return { api, coordinator };
}

function AppHeader({
  api,
  coordinator,
}: {
  api: AuthApi;
  coordinator: SessionCoordinator;
}) {
  const { data: user } = useSessionQuery(api);
  const logoutMutation = useLogoutMutation(api, coordinator);

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
        <Link
          to={user ? "/dashboard" : "/login"}
          className="inline-flex items-center gap-2 text-base font-bold text-slate-900"
        >
          <Ticket className="h-5 w-5 text-indigo-600" aria-hidden="true" />
          <span>Event Tickets</span>
        </Link>

        <nav
          aria-label="Main navigation"
          className="flex items-center gap-4 text-sm"
        >
          {user ? (
            <>
              <Link
                to="/dashboard"
                className="text-slate-700 hover:text-slate-950"
              >
                Dashboard
              </Link>
              {user.role === "ADMIN" ? (
                <Link
                  to="/admin"
                  className="text-slate-700 hover:text-slate-950"
                >
                  Admin
                </Link>
              ) : null}
              <button
                type="button"
                disabled={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
                className="rounded-md border border-slate-300 px-3 py-1 text-slate-800 hover:bg-slate-50 disabled:opacity-60"
              >
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-slate-700 hover:text-slate-950">
                Sign in
              </Link>
              <Link
                to="/register"
                className="rounded-md bg-indigo-600 px-3 py-1.5 font-medium text-white hover:bg-indigo-700"
              >
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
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
      return { queryClient, api: props.api, coordinator: props.coordinator };
    }
    return { queryClient, ...createSessionRuntime(queryClient) };
  }, [props.api, props.coordinator, props.queryClient]);

  return (
    <QueryClientProvider client={runtime.queryClient}>
      <RouterShell initialEntries={props.initialEntries}>
        <div className="min-h-screen bg-slate-50 text-slate-900">
          <AppHeader api={runtime.api} coordinator={runtime.coordinator} />
          <main className="mx-auto max-w-5xl px-4 py-8">
            <Routes>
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
                  element={<AdminPage api={runtime.api} />}
                />
              </Route>
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </main>
        </div>
      </RouterShell>
    </QueryClientProvider>
  );
}

export default function App() {
  return <AppView />;
}
