import type { Availability } from "@repo/services";
import { OperationsController } from "./operations-controller";
import express, { type Express } from "express";

export function createApp(_availability?: Availability): Express {
  const app = express();
  const controller = new OperationsController();
  app.get("/api/health", controller.health);
  return app;
}
