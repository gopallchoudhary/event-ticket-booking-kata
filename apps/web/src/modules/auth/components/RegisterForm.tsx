import type { Profile } from "@repo/contracts";
import type { AuthApi } from "../auth.api";

export type RegisterFormProps = {
  api: AuthApi;
  onSuccess: (user: Profile) => void;
};

export function RegisterForm(_props: RegisterFormProps) {
  return <form aria-label="Create account" />;
}
