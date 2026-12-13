import type { DatabaseClient } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { EventsManagement } from "@repo/services";
import { Router } from "express";
import { createDbWrite } from "../../common/utils/db-write";
import { createCors } from "../../config/cors";
import { EventController } from "./event.controller";
import { createEventRoutes } from "./event.routes";

export function createEventsModule(
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Router {
  const router = Router();
  if (auth) {
    router.use(createCors(auth.origin, ["GET", "POST", "PATCH", "DELETE"]));
  }

  if (!db) {
    router.use(createEventRoutes());
    return router;
  }

  const controller = new EventController(
    new EventsManagement(new PrismaEvents(db, createDbWrite(db))),
  );
  router.use(createEventRoutes(controller));
  return router;
}
