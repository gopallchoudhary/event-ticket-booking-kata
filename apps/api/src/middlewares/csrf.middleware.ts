import type { RequestHandler } from "express";
import { sendApiError } from "../common/utils/api-response";

export const noStoreAuthHeaders: RequestHandler = (_req, res, next) => {
  res.set("Cache-Control", "no-store").vary("Origin");
  next();
};

export function requireCsrfAndOrigin(origin: string): RequestHandler {
  return (req, res, next) => {
    if (req.get("Origin") !== origin || req.get("X-CSRF-Protection") !== "1") {
      sendApiError(
        res,
        403,
        "CSRF_REJECTED",
        "Request origin or header rejected.",
      );
      return;
    }
    next();
  };
}
