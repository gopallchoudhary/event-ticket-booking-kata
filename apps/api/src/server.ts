import { type Availability, AvailabilityService } from "@repo/services";
import { OperationsController } from "./operations-controller";
import express, { type Express } from "express";

export function createApp(
  availability: Availability = new AvailabilityService(),
): Express {
  const app = express();
  const controller = new OperationsController(availability);
  app.get("/api/ready", controller.ready);
  app.get("/api/health", controller.health);
  return app;
}
