import { sendApiError } from "../../common/utils/api-response";
import type { ManagementController } from "./management.controller";
import {
  validateQuery,
  validateBody,
  validateParams,
} from "../../middlewares/validate.middleware";
import {
  bookingParams,
  cancellationBody,
  emptyBookingFields,
} from "@repo/contracts";
import { requireCsrfAndOrigin } from "../../middlewares/csrf.middleware";
import { Router, type RequestHandler } from "express";
import type { SessionService } from "@repo/services";
import cookieParser from "cookie-parser";
import { protect } from "../../middlewares/authorize.middleware";
const optionalJson: RequestHandler = (req, res, next) => {
  const hasBody =
    req.headers["transfer-encoding"] !== undefined ||
    Number(req.headers["content-length"]) > 0;
  if (hasBody && !req.is("application/json")) {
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

export function managementRoutes(
  origin?: string,
  controller?: ManagementController,
  sessions?: SessionService,
): Router {
  const router = Router();
  const cancel = "/:id/cancel";
  if (!controller || !origin || !sessions) {
    const unavailable: RequestHandler = (_req, res) =>
      sendApiError(
        res,
        503,
        controller ? "AUTH_UNAVAILABLE" : "EVENTS_UNAVAILABLE",
        "Booking unavailable.",
      );
    router.get("/me", unavailable);
    router.post(cancel, unavailable);
    return router;
  }
  const guards = [
    cookieParser(),
    protect((req) => sessions.identify(req.cookies.access_token)),
    validateQuery(emptyBookingFields, "Invalid query."),
  ];
  router.get("/me", ...guards, controller.history);
  router.post(
    cancel,
    requireCsrfAndOrigin(origin),
    ...guards,
    validateParams(bookingParams, "Invalid booking identifier."),
    optionalJson,
    validateBody(cancellationBody, "Cancellation accepts no fields."),
    controller.cancel,
  );
  return router;
}
