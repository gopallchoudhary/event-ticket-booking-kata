import type { DatabaseClient } from "@repo/db";
import type { Availability } from "@repo/services";
import express, { Router } from "express";
import { createAuthCors } from "../config/cors";
import { noStoreAuthHeaders } from "../middlewares/csrf.middleware";
import { errorMiddleware } from "../middlewares/error.middleware";
import { notFoundMiddleware } from "../middlewares/not-found.middleware";
import { createAuthModule } from "../modules/auth/auth.module";
import { createEventsModule } from "../modules/events/event.module";
import { createOperationsModule } from "../modules/operations/operations.module";

export function createApiRouter(
  availability: Availability,
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Router {
  const router = Router();
  router.use("/auth", noStoreAuthHeaders);
  if (auth) router.use("/auth", createAuthCors(auth.origin));
  router.post("/events/:id/book", noStoreAuthHeaders);
  router.use(express.json());
  router.use(createOperationsModule(availability));
  router.use("/auth", createAuthModule(auth, db));
  router.use("/events", createEventsModule(auth, db));
  router.use(notFoundMiddleware);
  router.use(errorMiddleware);
  return router;
}
