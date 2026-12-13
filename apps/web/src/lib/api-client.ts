import axios, {
  AxiosError,
  type AxiosAdapter,
  type AxiosInstance,
  type InternalAxiosRequestConfig,
} from "axios";
import { webEnv } from "../config/env";

export type ApiClientOptions = {
  baseURL?: string;
  adapter?: AxiosAdapter;
  refreshSession?: () => Promise<boolean>;
  onUnrecoverableAuth?: () => void;
};

type RetriableRequestConfig = InternalAxiosRequestConfig & {
  _retried?: boolean;
};

const mutatingMethods = new Set(["post", "put", "patch", "delete"]);

function isAuthEndpoint(url: string | undefined): boolean {
  if (!url) return false;
  const path = url.split("?")[0] ?? "";
  return /(?:^|\/)auth(?:\/|$)/.test(path);
}

export function createApiClient(options: ApiClientOptions = {}): AxiosInstance {
  const client = axios.create({
    baseURL: options.baseURL ?? webEnv.VITE_API_URL,
    withCredentials: true,
    adapter: options.adapter,
  });

  let inFlightRefresh: Promise<boolean> | null = null;

  client.interceptors.request.use((config) => {
    const method = (config.method ?? "get").toLowerCase();
    if (mutatingMethods.has(method)) {
      config.headers.set("X-CSRF-Protection", "1");
    }
    return config;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      if (!(error instanceof AxiosError) || error.response?.status !== 401) {
        return Promise.reject(error);
      }
      const config = error.config as RetriableRequestConfig | undefined;
      if (!config || isAuthEndpoint(config.url)) {
        return Promise.reject(error);
      }
      if (config._retried) {
        options.onUnrecoverableAuth?.();
        return Promise.reject(error);
      }
      config._retried = true;

      if (!inFlightRefresh) {
        const refreshTask = options.refreshSession
          ? options.refreshSession()
          : client.post("/auth/refresh").then(
              () => true,
              () => false,
            );
        inFlightRefresh = refreshTask.finally(() => {
          inFlightRefresh = null;
        });
      }

      const renewed = await inFlightRefresh;
      if (!renewed) {
        options.onUnrecoverableAuth?.();
        return Promise.reject(error);
      }
      return client.request(config);
    },
  );

  return client;
}

export const apiClient = createApiClient();
