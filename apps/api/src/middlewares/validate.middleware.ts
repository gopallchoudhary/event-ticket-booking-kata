import type { RequestHandler } from "express";
import type { z } from "zod";
import { sendApiError } from "../common/utils/api-response";

export const requireJsonContentType: RequestHandler = (req, res, next) => {
  if (!req.is("application/json")) {
    sendApiError(
      res,
      415,
      "UNSUPPORTED_MEDIA_TYPE",
      "Expected application/json.",
    );
    return;
  }
  next();
};

export function validateParams<T>(
  schema: z.ZodType<T>,
  message = "Invalid route parameter.",
): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.params);
    if (!parsed.success) {
      sendApiError(res, 400, "VALIDATION_ERROR", message);
      return;
    }
    res.locals.validatedParams = parsed.data;
    next();
  };
}

export function validateQuery<T>(
  schema: z.ZodType<T>,
  message = "Invalid query parameter.",
): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      sendApiError(res, 400, "VALIDATION_ERROR", message);
      return;
    }
    res.locals.validatedQuery = parsed.data;
    next();
  };
}

export function validateBody<T>(
  schema: z.ZodType<T>,
  message = "Invalid account data.",
): RequestHandler {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendApiError(res, 400, "VALIDATION_ERROR", message);
      return;
    }
    req.body = parsed.data;
    next();
  };
}
