import type { Profile } from "@repo/contracts";
import type { AuthApi } from "./auth.api";

export const authKeys = {
  me: ["auth", "me"] as const,
};

export function getAuthErrorMessage(_error: unknown, fallback: string): string {
  return fallback;
}

export function useSessionQuery(_api: AuthApi) {
  return { data: null as Profile | null | undefined, isLoading: false };
}
