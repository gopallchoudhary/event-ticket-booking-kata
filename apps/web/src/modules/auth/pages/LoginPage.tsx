import { Link, useLocation, useNavigate } from "react-router-dom";
import type { AuthApi } from "../auth.api";
import { LoginForm } from "../components/LoginForm";
import type { SessionCoordinator } from "../session-coordinator";

type LoginLocationState = {
  from?: string;
  registeredEmail?: string;
};

export type LoginPageProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
};

export function LoginPage({ api, coordinator }: LoginPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const nextPath =
    state?.from && state.from !== "/login" ? state.from : "/dashboard";

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">Sign in</h1>
      <p className="mt-1 text-sm text-slate-600">
        Access your account and active event bookings.
      </p>

      {state?.registeredEmail ? (
        <p
          role="status"
          className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900"
        >
          Account created for {state.registeredEmail}. Please sign in.
        </p>
      ) : null}

      <div className="mt-5">
        <LoginForm
          api={api}
          onNotifyLogin={(user) => coordinator.notifyLogin(user)}
          onSuccess={() => {
            void navigate(nextPath, { replace: true });
          }}
        />
      </div>

      <p className="mt-5 text-center text-sm text-slate-600">
        New here?{" "}
        <Link
          to="/register"
          className="font-medium text-indigo-600 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </section>
  );
}
