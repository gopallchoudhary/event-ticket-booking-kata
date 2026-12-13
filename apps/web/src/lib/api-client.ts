import axios, { type AxiosAdapter, type AxiosInstance } from "axios";

export type ApiClientOptions = {
  baseURL?: string;
  adapter?: AxiosAdapter;
  refreshSession?: () => Promise<boolean>;
  onUnrecoverableAuth?: () => void;
};

export function createApiClient(options: ApiClientOptions = {}): AxiosInstance {
  return axios.create({
    baseURL: options.baseURL ?? "http://localhost:8000/api",
    adapter: options.adapter,
  });
}
