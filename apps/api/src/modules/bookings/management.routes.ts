import { sendApiError } from "../../common/utils/api-response";
import type { ManagementController } from "./management.controller";
import { validateQuery } from "../../middlewares/validate.middleware";
import { z } from "zod";
import { Router } from "express";
import type { SessionService } from "@repo/services";
import cookieParser from "cookie-parser";
import { protect } from "../../middlewares/authorize.middleware";
export function managementRoutes(
  controller?: ManagementController,
  sessions?: SessionService,
): Router {
  const router = Router();
  if (controller && sessions)
    router.get(
      "/me",
      cookieParser(),
      protect((req) => sessions.identify(req.cookies.access_token)),
      validateQuery(z.strictObject({}), "Invalid query."),
      controller.history,
    );
  else
    router.get("/me", (_req, res) =>
      sendApiError(
        res,
        503,
        controller ? "AUTH_UNAVAILABLE" : "EVENTS_UNAVAILABLE",
        "Booking unavailable.",
      ),
    );
  return router;
}
