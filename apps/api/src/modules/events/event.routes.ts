import {
  addSeats,
  createEvent,
  eventIdParam,
  eventListQuery,
  updateEvent,
} from "@repo/contracts";
import type { SessionService } from "@repo/services";
import cookieParser from "cookie-parser";
import { Router, type RequestHandler } from "express";
import { sendApiError } from "../../common/utils/api-response";
import { protect } from "../../middlewares/authorize.middleware";
import {
  noStoreAuthHeaders,
  requireCsrfAndOrigin,
} from "../../middlewares/csrf.middleware";
import {
  requireJsonContentType,
  validateBody,
  validateParams,
  validateQuery,
} from "../../middlewares/validate.middleware";
import type { EventController } from "./event.controller";

const unavailableEvents: RequestHandler = (_req, res) => {
  sendApiError(res, 503, "EVENTS_UNAVAILABLE", "Events service unavailable.");
};

const unavailableAuth: RequestHandler = (_req, res) => {
  sendApiError(res, 503, "AUTH_UNAVAILABLE", "Authentication unavailable.");
};

export function createEventRoutes(
  controller?: EventController,
  auth?: { origin: string },
  sessions?: SessionService,
): Router {
  const router = Router();

  if (!controller) {
    router.get(["/", "/search"], unavailableEvents);
    router.get("/:id", unavailableEvents);
    router.post("/", noStoreAuthHeaders, unavailableEvents);
    router.patch("/:id", noStoreAuthHeaders, unavailableEvents);
    router.post("/:id/seats", noStoreAuthHeaders, unavailableEvents);
    router.delete("/:id", noStoreAuthHeaders, unavailableEvents);
    return router;
  }

  router.get(
    ["/", "/search"],
    validateQuery(eventListQuery, "Invalid event filters."),
    controller.list,
  );
  router.get(
    "/:id",
    validateParams(eventIdParam, "Invalid event identifier."),
    controller.getById,
  );

  if (!auth || !sessions) {
    router.post("/", noStoreAuthHeaders, unavailableAuth);
    router.patch("/:id", noStoreAuthHeaders, unavailableAuth);
    router.post("/:id/seats", noStoreAuthHeaders, unavailableAuth);
    router.delete("/:id", noStoreAuthHeaders, unavailableAuth);
    return router;
  }

  const adminWriteGuards: RequestHandler[] = [
    noStoreAuthHeaders,
    requireCsrfAndOrigin(auth.origin),
    cookieParser(),
    protect((req) => sessions.identify(req.cookies.access_token), "ADMIN"),
  ];
  const idGuard = validateParams(eventIdParam, "Invalid event identifier.");

  router.post(
    "/",
    ...adminWriteGuards,
    requireJsonContentType,
    validateBody(createEvent, "Invalid event data."),
    controller.create,
  );
  router.patch(
    "/:id",
    ...adminWriteGuards,
    requireJsonContentType,
    idGuard,
    validateBody(updateEvent, "Invalid event data."),
    controller.update,
  );
  router.post(
    "/:id/seats",
    ...adminWriteGuards,
    requireJsonContentType,
    idGuard,
    validateBody(addSeats, "Invalid seat quantity."),
    controller.addSeats,
  );
  router.delete("/:id", ...adminWriteGuards, idGuard, controller.remove);

  return router;
}
