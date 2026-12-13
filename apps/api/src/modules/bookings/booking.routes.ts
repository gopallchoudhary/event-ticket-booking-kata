import { Router } from "express";
import cookieParser from "cookie-parser";
import type { SessionService } from "@repo/services";
import { sendApiError } from "../../common/utils/api-response";
import { protect } from "../../middlewares/authorize.middleware";
import { requireCsrfAndOrigin } from "../../middlewares/csrf.middleware";
export function createBookingRoutes(
  storage: boolean,
  origin?: string,
  sessions?: SessionService,
) {
  const router = Router();
  const path = "/:id/book";
  if (!storage || !origin || !sessions) {
    router.post(path, (_req, res) =>
      sendApiError(
        res,
        503,
        storage ? "AUTH_UNAVAILABLE" : "EVENTS_UNAVAILABLE",
        "Booking unavailable.",
      ),
    );
    return router;
  }
  router.post(
    path,
    requireCsrfAndOrigin(origin),
    cookieParser(),
    protect((req) => sessions.identify(req.cookies.access_token)),
  );
  return router;
}
