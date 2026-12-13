import { registration, type Profile } from "@repo/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Button } from "../../../components/ui/Button";
import { inputBaseClasses } from "../../../components/ui/styles";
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
          className="rounded-md border border-error/40 bg-error/10 px-3 py-2 text-[14px] text-ink"
        >
          {serverError}
        </div>
      ) : null}

      <div>
        <label
          htmlFor="register-name"
          className="mb-1.5 block text-[14px] font-medium text-ink"
        >
          Full name
        </label>
        <input
          id="register-name"
          type="text"
          autoComplete="name"
          aria-invalid={Boolean(errors.name)}
          className={inputBaseClasses}
          {...nameField}
        />
        {errors.name ? (
          <p role="alert" className="mt-1 text-[13px] text-error">
            Name must be between 1 and 100 characters.
          </p>
        ) : null}
      </div>

      <div>
        <label
          htmlFor="register-email"
          className="mb-1.5 block text-[14px] font-medium text-ink"
        >
          Email
        </label>
        <input
          id="register-email"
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
          htmlFor="register-password"
          className="mb-1.5 block text-[14px] font-medium text-ink"
        >
          Password
        </label>
        <input
          id="register-password"
          type="password"
          autoComplete="new-password"
          aria-invalid={Boolean(errors.password)}
          className={inputBaseClasses}
          {...passwordField}
        />
        {errors.password ? (
          <p role="alert" className="mt-1 text-[13px] text-error">
            Password must be 8 characters to 72 UTF-8 bytes.
          </p>
        ) : null}
      </div>

      <Button type="submit" disabled={mutation.isPending} className="w-full">
        <UserPlus className="h-4 w-4" aria-hidden="true" />
        {mutation.isPending ? "Creating account..." : "Create account"}
      </Button>
    </form>
  );
}
