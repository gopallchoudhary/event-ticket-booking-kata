import type { Profile } from "@repo/contracts";
import type { AxiosInstance } from "axios";

export type LoginPayload = { email: string; password: string };
export type RegisterPayload = { name: string; email: string; password: string };

export type AuthApi = {
  me: () => Promise<Profile | null>;
  login: (payload: LoginPayload) => Promise<Profile>;
  register: (payload: RegisterPayload) => Promise<Profile>;
  refresh: () => Promise<Profile | null>;
  logout: () => Promise<void>;
};

export function createAuthApi(_client: AxiosInstance): AuthApi {
  return {
    me: async () => null,
    login: async () => {
      throw new Error("not implemented");
    },
    register: async () => {
      throw new Error("not implemented");
    },
    refresh: async () => null,
    logout: async () => {},
  };
}
