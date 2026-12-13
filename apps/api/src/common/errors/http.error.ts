import { AuthFailure, EventFailure } from "@repo/services";
import { z } from "zod";

const storageFailureSchema = z.object({
  code: z.string(),
  meta: z
    .object({
      driverAdapterError: z
        .object({ cause: z.object({ kind: z.string() }) })
        .optional(),
    })
    .optional(),
});

const authFailureResponses: Record<
  string,
  { status: number; message: string }
> = {
  INVALID_REFRESH: { status: 401, message: "Invalid refresh credential." },
  EMAIL_TAKEN: { status: 409, message: "Email already registered." },
  INVALID_CREDENTIALS: { status: 401, message: "Invalid credentials." },
};

export function isMalformedJsonError(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    "type" in error &&
    error.type === "entity.parse.failed"
  );
}

const eventFailureResponses: Record<
  string,
  { status: number; message: string }
> = {
  EVENT_NOT_FOUND: { status: 404, message: "Event not found." },
  EVENT_CODE_TAKEN: { status: 409, message: "Event code already exists." },
  EVENT_ALREADY_STARTED: {
    status: 409,
    message: "Cannot modify capacity after event has started.",
  },
  EVENT_HAS_CONFIRMED_BOOKINGS: {
    status: 409,
    message: "Cannot delete event with confirmed bookings.",
  },
  VALIDATION_ERROR: { status: 400, message: "Invalid event data." },
};

export function mapAuthFailure(error: unknown) {
  if (!(error instanceof AuthFailure)) return null;
  const mapped = authFailureResponses[error.code];
  return mapped ? { code: error.code, ...mapped } : null;
}

export function mapEventFailure(error: unknown) {
  if (!(error instanceof EventFailure)) return null;
  const mapped = eventFailureResponses[error.code];
  if (!mapped) return null;
  return {
    code: error.code,
    status: mapped.status,
    message: error.message !== error.code ? error.message : mapped.message,
  };
}

export function isStorageUnavailable(error: unknown): boolean {
  // pg-pool emits plain errors without a code on connection and queue timeouts.
  if (
    error instanceof Error &&
    (error.message === "Connection terminated due to connection timeout" ||
      error.message === "timeout exceeded when trying to connect")
  ) {
    return true;
  }
  const failure = storageFailureSchema.safeParse(error);
  if (!failure.success) return false;
  return (
    ["P1001", "P1002", "P1017", "P2024", "ECONNREFUSED"].includes(
      failure.data.code,
    ) ||
    ["DatabaseNotReachable", "ConnectionClosed", "SocketTimeout"].includes(
      failure.data.meta?.driverAdapterError?.cause.kind ?? "",
    )
  );
}
