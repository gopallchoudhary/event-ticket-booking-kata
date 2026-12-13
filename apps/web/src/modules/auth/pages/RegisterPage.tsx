import { Link, useNavigate } from "react-router-dom";
import type { AuthApi } from "../auth.api";
import { RegisterForm } from "../components/RegisterForm";

export type RegisterPageProps = {
  api: AuthApi;
};

export function RegisterPage({ api }: RegisterPageProps) {
  const navigate = useNavigate();

  return (
    <section className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h1 className="text-2xl font-bold text-slate-900">Create account</h1>
      <p className="mt-1 text-sm text-slate-600">
        Register an attendee account, then sign in to start a session.
      </p>

      <div className="mt-5">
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

      <p className="mt-5 text-center text-sm text-slate-600">
        Already registered?{" "}
        <Link
          to="/login"
          className="font-medium text-indigo-600 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </section>
  );
}
