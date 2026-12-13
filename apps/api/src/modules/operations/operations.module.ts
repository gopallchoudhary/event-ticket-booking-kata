import type { Availability } from "@repo/services";
import type { Router } from "express";
import { OperationsController } from "./operations.controller";
import { createOperationsRoutes } from "./operations.routes";

export function createOperationsModule(availability: Availability): Router {
  const controller = new OperationsController(availability);
  return createOperationsRoutes(controller);
}
