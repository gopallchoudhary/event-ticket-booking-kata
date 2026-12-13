import { AxiosError } from "axios";
import { z } from "zod";

export type ParsedApiError = {
  status?: number;
  code?: string;
  message?: string;
};

const apiErrorPayload = z.object({
  error: z.object({
    code: z.string(),
    message: z.string().min(1),
  }),
});

/** Extracts HTTP status, error code, and safe message from a backend API error response. */
export function parseApiError(error: unknown): ParsedApiError {
  if (!(error instanceof AxiosError)) return {};
  const status = error.response?.status;
  const parsed = apiErrorPayload.safeParse(error.response?.data);
  if (!parsed.success) {
    return { status };
  }
  return {
    status,
    code: parsed.data.error.code,
    message: parsed.data.error.message,
  };
}

/** Checks whether an API error matches a specific backend domain/error code. */
export function isApiErrorCode(error: unknown, code: string): boolean {
  return parseApiError(error).code === code;
}

/** Resolves a user-safe API error message without exposing internal diagnostics. */
export function getApiErrorMessage(error: unknown, fallback: string): string {
  return parseApiError(error).message ?? fallback;
}
