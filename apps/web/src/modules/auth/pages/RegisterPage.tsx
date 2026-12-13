import { Link, useNavigate } from "react-router-dom";
import { Card } from "../../../components/ui/Card";
import type { AuthApi } from "../auth.api";
import { RegisterForm } from "../components/RegisterForm";

export type RegisterPageProps = {
  api: AuthApi;
};

/** Attendee registration page styled with DESIGN.md card, heading, and monochrome link tokens. */
export function RegisterPage({ api }: RegisterPageProps) {
  const navigate = useNavigate();

  return (
    <div className="mx-auto max-w-md py-6">
      <Card surface="default" padding="featured">
        <h1 className="text-display-sm">Create account</h1>
        <p className="mt-1.5 text-[14px] text-muted">
          Register an attendee account, then sign in to start a session.
        </p>

        <div className="mt-6">
          <RegisterForm
            api={api}
            onSuccess={(user) => {
              void navigate("/login", {
                replace: true,
                state: { registeredEmail: user.email },
              });
            }}
          />
        </div>

        <p className="mt-6 text-center text-[14px] text-muted">
          Already registered?{" "}
          <Link
            to="/login"
            className="font-medium text-ink underline underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
