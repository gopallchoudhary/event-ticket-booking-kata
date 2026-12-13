import { eventIdParam, eventListQuery } from "@repo/contracts";
import { Router, type RequestHandler } from "express";
import { sendApiError } from "../../common/utils/api-response";
import {
  validateParams,
  validateQuery,
} from "../../middlewares/validate.middleware";
import type { EventController } from "./event.controller";

const unavailable: RequestHandler = (_req, res) => {
  sendApiError(res, 503, "EVENTS_UNAVAILABLE", "Events service unavailable.");
};

export function createEventRoutes(controller?: EventController): Router {
  const router = Router();

  if (!controller) {
    router.get("/", unavailable);
    router.get("/:id", unavailable);
    return router;
  }

  router.get(
    "/",
    validateQuery(eventListQuery, "Invalid event filters."),
    controller.list,
  );
  router.get(
    "/:id",
    validateParams(eventIdParam, "Invalid event identifier."),
    controller.getById,
  );

  return router;
}
