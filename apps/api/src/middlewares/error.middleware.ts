import type { ErrorRequestHandler } from "express";
import {
  isMalformedJsonError,
  isStorageUnavailable,
  mapAuthFailure,
} from "../common/errors/http.error";
import { sendApiError } from "../common/utils/api-response";

export const errorMiddleware: ErrorRequestHandler = (
  error: unknown,
  request,
  response,
  next,
) => {
  if (isMalformedJsonError(error)) {
    sendApiError(response, 400, "INVALID_JSON", "Malformed JSON.");
    return;
  }
  const authError = mapAuthFailure(error);
  if (authError) {
    sendApiError(response, authError.status, authError.code, authError.message);
    return;
  }
  if (
    request.originalUrl.startsWith("/api/auth/") &&
    isStorageUnavailable(error)
  ) {
    sendApiError(
      response,
      503,
      "AUTH_UNAVAILABLE",
      "Authentication unavailable.",
    );
    return;
  }
  if (response.headersSent) {
    next(new Error("Internal server error."));
    return;
  }
  sendApiError(response, 500, "INTERNAL_ERROR", "Internal server error.");
};
