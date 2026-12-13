import type { DatabaseClient } from "@repo/db";
import { type Availability, AvailabilityService } from "@repo/services";
import express, { type Express } from "express";
import { createApiRouter } from "./routes/index";

export function createApp(
  availability: Availability = new AvailabilityService(),
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Express {
  const app = express();
  app.use("/api", createApiRouter(availability, auth, db));
  return app;
}
