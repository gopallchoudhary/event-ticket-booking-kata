import type { Profile } from "@repo/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { z } from "zod";
import type { AuthApi, LoginPayload, RegisterPayload } from "./auth.api";
import type { SessionCoordinator } from "./session-coordinator";

export const authKeys = {
  me: ["auth", "me"] as const,
};

const apiErrorPayload = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
  }),
});

export function getAuthErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof AxiosError) {
    const parsed = apiErrorPayload.safeParse(error.response?.data);
    if (parsed.success) return parsed.data.error.message;
  }
  return fallback;
}

export function useSessionQuery(api: AuthApi) {
  return useQuery<Profile | null>({
    queryKey: authKeys.me,
    queryFn: () => api.me(),
    staleTime: 30_000,
    retry: false,
  });
}

export function useLoginMutation(
  api: AuthApi,
  onLoginSuccess?: (user: Profile) => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: LoginPayload) => api.login(payload),
    onSuccess: (user) => {
      queryClient.setQueryData(authKeys.me, user);
      onLoginSuccess?.(user);
    },
  });
}

export function useRegisterMutation(api: AuthApi) {
  return useMutation({
    mutationFn: (payload: RegisterPayload) => api.register(payload),
  });
}

export function useLogoutMutation(
  api: AuthApi,
  coordinator?: SessionCoordinator,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => (coordinator ? coordinator.logout() : api.logout()),
    onSettled: () => {
      queryClient.setQueryData(authKeys.me, null);
    },
  });
}
