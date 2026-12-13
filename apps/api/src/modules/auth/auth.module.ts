import type { DatabaseClient } from "@repo/db";
import { PrismaSessions, PrismaUsers } from "@repo/repositories";
import { Authentication, Sessions } from "@repo/services";
import type { Router } from "express";
import { createDbWrite } from "../../common/utils/db-write";
import { AuthController } from "./auth.controller";
import { passwords } from "./auth.passwords";
import { createAuthRoutes } from "./auth.routes";
import { Tokens } from "./auth.tokens";

export function createSessionsService(secret: string, db: DatabaseClient) {
  return new Sessions(
    new PrismaSessions(createDbWrite(db)),
    new Tokens(secret),
  );
}

export function createAuthModule(
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Router {
  if (!auth || !db) return createAuthRoutes(auth);

  const write = createDbWrite(db);
  const sessions = createSessionsService(auth.secret, db);
  const controller = new AuthController(
    new Authentication(new PrismaUsers(db, write), passwords),
    sessions,
    auth.origin.startsWith("https:"),
  );

  return createAuthRoutes(auth, controller, sessions);
}
