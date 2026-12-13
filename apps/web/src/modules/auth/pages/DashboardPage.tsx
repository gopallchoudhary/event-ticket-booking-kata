import { LogOut, RefreshCw, ShieldCheck, UserCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { AuthApi } from "../auth.api";
import { useLogoutMutation, useSessionQuery } from "../auth.queries";
import type { SessionCoordinator } from "../session-coordinator";

export type DashboardPageProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
};

export function DashboardPage({ api, coordinator }: DashboardPageProps) {
  const { data: user } = useSessionQuery(api);
  const logoutMutation = useLogoutMutation(api, coordinator);
  const [refreshing, setRefreshing] = useState(false);

  if (!user) return null;

  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-medium text-indigo-700">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Authenticated session ({user.role})</span>
          </div>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Welcome, {user.name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">{user.email}</p>
        </div>

        <button
          type="button"
          disabled={logoutMutation.isPending}
          onClick={() => {
            logoutMutation.mutate();
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition hover:bg-slate-50 disabled:opacity-60"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          {logoutMutation.isPending ? "Signing out..." : "Sign out"}
        </button>
      </div>

      <div className="mt-6 flex flex-wrap gap-3 border-t border-slate-200 pt-4 text-sm">
        <button
          type="button"
          disabled={refreshing}
          onClick={() => {
            setRefreshing(true);
            void coordinator.refresh().finally(() => {
              setRefreshing(false);
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4${refreshing ? " animate-spin" : ""}`}
            aria-hidden="true"
          />
          {refreshing ? "Refreshing session..." : "Refresh session"}
        </button>
        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 font-medium text-slate-800 hover:bg-slate-200"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Admin area
        </Link>
      </div>
    </section>
  );
}
