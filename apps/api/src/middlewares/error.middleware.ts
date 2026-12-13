import { BookingFailure } from "@repo/services";
import type { ErrorRequestHandler } from "express";
import {
  isMalformedJsonError,
  isStorageUnavailable,
  mapAuthFailure,
  mapEventFailure,
} from "../common/errors/http.error";
import { sendApiError } from "../common/utils/api-response";

const bookingErrors: Record<BookingFailure["code"], [number, string]> = {
  BOOKING_ALREADY_CANCELLED: [409, "Booking already cancelled."],
  BOOKING_NOT_FOUND: [404, "Booking not found."],
  EVENT_NOT_FOUND: [404, "Event not found."],
  EVENT_ALREADY_STARTED: [409, "This event has started."],
  INSUFFICIENT_SEATS: [409, "Not enough seats available."],
  IDEMPOTENCY_CONFLICT: [
    409,
    "Booking request conflicts with an earlier operation.",
  ],
  EVENTS_UNAVAILABLE: [503, "Booking unavailable."],
};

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
  if (error instanceof BookingFailure) {
    const [status, message] = bookingErrors[error.code];
    sendApiError(response, status, error.code, message);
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
    if (
      request.originalUrl.startsWith("/api/events") ||
      request.originalUrl.startsWith("/api/bookings")
    ) {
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
