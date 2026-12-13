import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll } from "vitest";
import { webEnv } from "../../src/config/env";

export const API_TEST_BASE_URL = webEnv.VITE_API_URL;

/** Builds a full API URL matching Axios requests targeting webEnv.VITE_API_URL. */
export function apiUrl(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${API_TEST_BASE_URL}${normalized}`;
}

/**
 * Attaches an isolated MSW server lifecycle strictly to suites that invoke it,
 * leaving AxiosAdapter-based tests unaffected.
 */
export function setupMswServer(...handlers: Parameters<typeof setupServer>) {
  const server = setupServer(...handlers);

  beforeAll(() => {
    server.listen({ onUnhandledFrame: "error" });
  });

  afterEach(() => {
    server.resetHandlers();
  });

  afterAll(() => {
    server.close();
  });

  return server;
}
