import type { ErrorRequestHandler } from "express";
import {
  isMalformedJsonError,
  isStorageUnavailable,
  mapAuthFailure,
  mapEventFailure,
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
  const eventError = mapEventFailure(error);
  if (eventError) {
    sendApiError(
      response,
      eventError.status,
      eventError.code,
      eventError.message,
    );
    return;
  }
  if (isStorageUnavailable(error)) {
    if (request.originalUrl.startsWith("/api/auth/")) {
      sendApiError(
        response,
        503,
        "AUTH_UNAVAILABLE",
        "Authentication unavailable.",
      );
      return;
    }
    if (request.originalUrl.startsWith("/api/events")) {
      sendApiError(
        response,
        503,
        "EVENTS_UNAVAILABLE",
        "Events service unavailable.",
      );
      return;
    }
  }
  if (response.headersSent) {
    next(new Error("Internal server error."));
    return;
  }
  sendApiError(response, 500, "INTERNAL_ERROR", "Internal server error.");
};
