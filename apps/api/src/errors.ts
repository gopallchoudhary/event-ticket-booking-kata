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
  if (response.headersSent) {
    next(new Error("Internal server error."));
    return;
  }
  response
    .status(500)
    .json({
      error: { code: "INTERNAL_ERROR", message: "Internal server error." },
    });
};
