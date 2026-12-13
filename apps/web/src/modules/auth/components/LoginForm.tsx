import { zodResolver } from "@hookform/resolvers/zod";
import { login, type Profile } from "@repo/contracts";
import { LogIn } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "../../../components/ui/Button";
import { inputBaseClasses } from "../../../components/ui/styles";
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
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
        >
          {serverError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="login-email"
          className="mb-1.5 block text-[14px] font-medium text-ink"
        >
          Email
        </label>
        <input
          id="login-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          className={inputBaseClasses}
          {...emailField}
        />
        {errors.email ? (
          <p role="alert" className="mt-1 text-[13px] text-error">
            Enter a valid email address.
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="login-password"
          className="mb-1.5 block text-[14px] font-medium text-ink"
        >
          Password
        </label>
        <input
          id="login-password"
          type="password"
          autoComplete="current-password"
          aria-invalid={Boolean(errors.password)}
          className={inputBaseClasses}
          {...passwordField}
        />
        {errors.password ? (
          <p role="alert" className="mt-1 text-[13px] text-error">
            Enter your password.
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={mutation.isPending} className="w-full">
        <LogIn className="h-4 w-4" aria-hidden="true" />
        {mutation.isPending ? "Signing in..." : "Sign in"}
      </Button>
    </form>
  );
}
