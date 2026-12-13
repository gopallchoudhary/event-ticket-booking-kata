import { publicUser, type Profile } from "@repo/contracts";
import { AxiosError, type AxiosInstance } from "axios";

export type LoginPayload = { email: string; password: string };
export type RegisterPayload = { name: string; email: string; password: string };

export type AuthApi = {
  me: () => Promise<Profile | null>;
  login: (payload: LoginPayload) => Promise<Profile>;
  register: (payload: RegisterPayload) => Promise<Profile>;
  refresh: () => Promise<Profile | null>;
  logout: () => Promise<void>;
};

function isStatus(error: unknown, status: number): boolean {
  return error instanceof AxiosError && error.response?.status === status;
}

export function createAuthApi(client: AxiosInstance): AuthApi {
  return {
    me: async () => {
      try {
        const res = await client.get("/auth/me");
        return publicUser.parse(res.data);
      } catch (error) {
        if (isStatus(error, 401)) return null;
        throw error;
      }
    },
    login: async (payload) => {
      const res = await client.post("/auth/login", payload);
      return publicUser.parse(res.data);
    },
    register: async (payload) => {
      const res = await client.post("/auth/register", payload);
      return publicUser.parse(res.data);
    },
    refresh: async () => {
      try {
        const res = await client.post("/auth/refresh");
        return publicUser.parse(res.data);
      } catch (error) {
        if (isStatus(error, 401)) return null;
        throw error;
      }
    },
    logout: async () => {
      try {
        await client.post("/auth/logout");
      } catch (error) {
        if (isStatus(error, 401)) return;
        throw error;
      }
    },
  };
}
