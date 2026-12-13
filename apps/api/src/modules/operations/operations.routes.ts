import { Router } from "express";
import type { OperationsController } from "./operations.controller";

export function createOperationsRoutes(
  controller: OperationsController,
): Router {
  const router = Router();
  router.get("/ready", controller.ready);
  router.get("/health", controller.health);
  return router;
}
