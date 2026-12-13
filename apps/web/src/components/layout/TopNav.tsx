import type { AuthApi } from "../../modules/auth/auth.api";
import type { SessionCoordinator } from "../../modules/auth/session-coordinator";

export type TopNavProps = {
  api: AuthApi;
  coordinator: SessionCoordinator;
};

export function TopNav(_props: TopNavProps) {
  return <header>Nav pending</header>;
}
