import { apiError } from "./errors";
import { type Availability, AvailabilityService } from "@repo/services";
import { OperationsController } from "./operations-controller";
import express, { type Express } from "express";

export function createApp(
  availability: Availability = new AvailabilityService(),
): Express {
  const app = express();
  app.use("/api", express.json());
  const controller = new OperationsController(availability);
  app.get("/api/ready", controller.ready);
  app.get("/api/health", controller.health);
  app.use("/api", (_request, response) => {
    response
      .status(404)
      .json({ error: { code: "NOT_FOUND", message: "API route not found." } });
  });
  app.use("/api", apiError);
  return app;
}
