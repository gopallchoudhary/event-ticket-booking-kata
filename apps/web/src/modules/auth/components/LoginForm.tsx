import { zodResolver } from "@hookform/resolvers/zod";
import { login, type Profile } from "@repo/contracts";
import { LogIn } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { AuthApi } from "../auth.api";
import { getAuthErrorMessage, useLoginMutation } from "../auth.queries";

export type LoginFormProps = {
  api: AuthApi;
  onSuccess: (user: Profile) => void;
  onNotifyLogin?: (user: Profile) => void;
};

type LoginValues = z.input<typeof login>;

export function LoginForm({ api, onSuccess, onNotifyLogin }: LoginFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const mutation = useLoginMutation(api, onNotifyLogin);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginValues, unknown, z.output<typeof login>>({
    resolver: zodResolver(login),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await mutation.mutateAsync(values);
      onSuccess(user);
    } catch (error) {
      setServerError(getAuthErrorMessage(error, "Unable to sign in."));
    }
  });

  const emailField = register("email", {
    onChange: () => setServerError(null),
  });
  const passwordField = register("password", {
    onChange: () => setServerError(null),
  });

  return (
    <form
      aria-label="Sign in"
      noValidate
      onSubmit={onSubmit}
      className="space-y-4"
    >
      {serverError ? (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800"
        >
          {serverError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="login-email"
          className="mb-1 block text-sm font-medium text-slate-800"
        >
          Email
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          {...emailField}
        />
        {errors.email ? (
          <p role="alert" className="mt-1 text-xs text-red-700">
            Enter a valid email address.
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="mb-1 block text-sm font-medium text-slate-800"
        >
          Password
        </label>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          {...passwordField}
        />
        {errors.password ? (
          <p role="alert" className="mt-1 text-xs text-red-700">
            Enter your password.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={mutation.isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {mutation.isPending ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}
