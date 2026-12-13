import { type DatabaseClient, identitySql } from "@repo/db";
import { PrismaSessions, PrismaUsers, type Write } from "@repo/repositories";
import { Authentication, Sessions } from "@repo/services";
import type { Router } from "express";
import { checkIdentity, type Identity } from "../../config/database-target";
import { AuthController } from "./auth.controller";
import { passwords } from "./auth.passwords";
import { createAuthRoutes } from "./auth.routes";
import { Tokens } from "./auth.tokens";

export function createAuthModule(
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Router {
  if (!auth || !db) return createAuthRoutes(auth);

  const write: Write = (work) =>
    db.$transaction(async (tx) => {
      if (process.env.NODE_ENV === "test") {
        checkIdentity(
          "test",
          (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
        );
      }
      return work(tx);
    });

  const sessions = new Sessions(
    new PrismaSessions(write),
    new Tokens(auth.secret),
  );
  const controller = new AuthController(
    new Authentication(new PrismaUsers(db, write), passwords),
    sessions,
    auth.origin.startsWith("https:"),
  );

  return createAuthRoutes(auth, controller, sessions);
}
