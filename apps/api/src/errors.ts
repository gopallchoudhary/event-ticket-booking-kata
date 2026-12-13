import { AuthFailure } from "@repo/services";
import type { ErrorRequestHandler } from "express";
export const apiError: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (
    error instanceof SyntaxError &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    response
      .status(400)
      .json({ error: { code: "INVALID_JSON", message: "Malformed JSON." } });
    return;
  }
  if (error instanceof AuthFailure && error.code === "INVALID_REFRESH") {
    response
      .status(401)
      .json({
        error: { code: error.code, message: "Invalid refresh credential." },
      });
    return;
  }
  if (error instanceof AuthFailure && error.code === "EMAIL_TAKEN") {
    response.status(409).json({
      error: { code: error.code, message: "Email already registered." },
    });
    return;
  }
  if (error instanceof AuthFailure && error.code === "INVALID_CREDENTIALS") {
    response
      .status(401)
      .json({ error: { code: error.code, message: "Invalid credentials." } });
    return;
  }
  if (
    _request.originalUrl.startsWith("/api/auth/") &&
    storageUnavailable(error)
  ) {
    response.status(503).json({
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication unavailable.",
      },
    });
    return;
  }
  if (response.headersSent) {
    next(new Error("Internal server error."));
    return;
  }
  response.status(500).json({
    error: { code: "INTERNAL_ERROR", message: "Internal server error." },
  });
};
function storageUnavailable(error: unknown) {
  const failure = z
    .object({
      code: z.string(),
      meta: z
        .object({
          driverAdapterError: z
            .object({ cause: z.object({ kind: z.string() }) })
            .optional(),
        })
        .optional(),
    })
    .safeParse(error);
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
import { z } from "zod";
