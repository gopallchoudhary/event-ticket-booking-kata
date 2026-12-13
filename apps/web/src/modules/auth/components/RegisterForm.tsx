import { registration, type Profile } from "@repo/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import type { AuthApi } from "../auth.api";
import { getAuthErrorMessage, useRegisterMutation } from "../auth.queries";

export type RegisterFormProps = {
  api: AuthApi;
  onSuccess: (user: Profile) => void;
};

type RegisterValues = z.input<typeof registration>;

export function RegisterForm({ api, onSuccess }: RegisterFormProps) {
  const [serverError, setServerError] = useState<string | null>(null);
  const mutation = useRegisterMutation(api);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterValues, unknown, z.output<typeof registration>>({
    resolver: zodResolver(registration),
    defaultValues: { name: "", email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      const user = await mutation.mutateAsync(values);
      onSuccess(user);
    } catch (error) {
      setServerError(getAuthErrorMessage(error, "Unable to create account."));
    }
  });

  const nameField = register("name", {
    onChange: () => setServerError(null),
  });
  const emailField = register("email", {
    onChange: () => setServerError(null),
  });
  const passwordField = register("password", {
    onChange: () => setServerError(null),
  });

  return (
    <form
      aria-label="Create account"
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
          htmlFor="register-name"
          className="mb-1 block text-sm font-medium text-slate-800"
        >
          Full name
        </label>
        <input
          id="register-name"
          type="text"
          autoComplete="name"
          aria-invalid={Boolean(errors.name)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          {...nameField}
        />
        {errors.name ? (
          <p role="alert" className="mt-1 text-xs text-red-700">
            Name must be between 1 and 100 characters.
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="register-email"
          className="mb-1 block text-sm font-medium text-slate-800"
        >
          Email
        </label>
        <input
          id="register-email"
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
          htmlFor="register-password"
          className="mb-1 block text-sm font-medium text-slate-800"
        >
          Password
        </label>
        <input
          id="register-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-200"
          {...passwordField}
        />
        {errors.password ? (
          <p role="alert" className="mt-1 text-xs text-red-700">
            Password must be 8 characters to 72 UTF-8 bytes.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={mutation.isPending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {mutation.isPending ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}
