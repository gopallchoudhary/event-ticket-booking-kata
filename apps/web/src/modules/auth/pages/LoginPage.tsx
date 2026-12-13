import { Link, useLocation, useNavigate } from "react-router-dom";
import { Card } from "../../../components/ui/Card";
import type { AuthApi } from "../auth.api";
import { LoginForm } from "../components/LoginForm";
import type { SessionCoordinator } from "../session-coordinator";

type LoginLocationState = {
  from?: unknown;
  registeredEmail?: string;
};

export type LoginPageProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
};

function resolvePostLoginPath(from: unknown): string {
  if (
    typeof from === "string" &&
    from.startsWith("/") &&
    !from.startsWith("//") &&
    from !== "/login" &&
    from !== "/register"
  ) {
    return from;
  }
  return "/dashboard";
}

/** Account sign-in page preserving safe internal return navigation and DESIGN.md surface styling. */
export function LoginPage({ api, coordinator }: LoginPageProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as LoginLocationState | null) ?? null;
  const nextPath = resolvePostLoginPath(state?.from);

  return (
    <div className="mx-auto max-w-md py-6">
      <Card surface="default" padding="featured">
        <h1 className="text-display-sm">Sign in</h1>
        <p className="mt-1.5 text-[14px] text-muted">
          Access your account and active event bookings.
        </p>

        {state?.registeredEmail ? (
          <p
            role="status"
            className="mt-4 rounded-md border border-success/40 bg-success/10 px-3 py-2 text-[14px] text-ink"
          >
            Account created for {state.registeredEmail}. Please sign in.
          </p>
        ) : null}

        <div className="mt-6">
          <LoginForm
            api={api}
            onNotifyLogin={(user) => coordinator.notifyLogin(user)}
            onSuccess={() => {
              void navigate(nextPath, { replace: true });
            }}
          />
        </div>

        <p className="mt-6 text-center text-[14px] text-muted">
          New here?{" "}
          <Link
            to="/register"
            className="font-medium text-ink underline underline-offset-4"
          >
            Create an account
          </Link>
        </p>
      </Card>
    </div>
  );
}
