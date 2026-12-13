import type { DatabaseClient } from "@repo/db";
import { PrismaEvents } from "@repo/repositories";
import { EventsManagement } from "@repo/services";
import { Router } from "express";
import { createDbWrite } from "../../common/utils/db-write";
import { createCors } from "../../config/cors";
import { createSessionsService } from "../auth/auth.module";
import { EventController } from "./event.controller";
import { createEventRoutes } from "./event.routes";

export function createEventsModule(
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Router {
  const router = Router();
  if (auth) {
    router.use(
      createCors(
        auth.origin,
        ["GET", "POST", "PATCH", "DELETE"],
        ["Idempotency-Key"],
      ),
    );
  }

  if (!db) {
    router.use(createEventRoutes());
    return router;
  }

  const controller = new EventController(
    new EventsManagement(new PrismaEvents(db, createDbWrite(db))),
  );
  const sessions = auth ? createSessionsService(auth.secret, db) : undefined;
  router.use(createEventRoutes(controller, auth, sessions));
  return router;
}
