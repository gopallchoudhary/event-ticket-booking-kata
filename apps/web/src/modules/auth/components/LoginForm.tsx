import type { Profile } from "@repo/contracts";
import type { AuthApi } from "../auth.api";

export type LoginFormProps = {
  api: AuthApi;
  onSuccess: (user: Profile) => void;
};

export function LoginForm(_props: LoginFormProps) {
  return <form aria-label="Sign in" />;
}
