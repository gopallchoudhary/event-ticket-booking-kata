import type { QueryClient } from "@tanstack/react-query";
import type { AuthApi } from "./modules/auth/auth.api";
import type { SessionCoordinator } from "./modules/auth/session-coordinator";

export type AppViewProps = {
  api?: AuthApi;
  coordinator?: SessionCoordinator;
  queryClient?: QueryClient;
  initialEntries?: string[];
};

export function AppView(_props: AppViewProps) {
  return <main>Placeholder</main>;
}

export default function App() {
  return <AppView />;
}
