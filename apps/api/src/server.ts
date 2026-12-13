import cookieParser from "cookie-parser";
import { protect } from "./authorize";
import { Sessions } from "@repo/services";
import { PrismaSessions, type Write } from "@repo/repositories";
import { Tokens } from "./tokens";
import { identitySql } from "@repo/db";
import { checkIdentity, type Identity } from "./database-target";
import { Authentication } from "@repo/services";
import { PrismaUsers } from "@repo/repositories";
import { AuthController } from "./auth";
import { passwords } from "./passwords";
import type { DatabaseClient } from "@repo/db";
import cors from "cors";
import { apiError } from "./errors";
import { type Availability, AvailabilityService } from "@repo/services";
import { OperationsController } from "./operations-controller";
import express, { type Express } from "express";

export function createApp(
  availability: Availability = new AvailabilityService(),
  auth?: { origin: string; secret: string },
  db?: DatabaseClient,
): Express {
  const app = express();
  app.use("/api/auth", (_req, res, next) => {
    res.set("Cache-Control", "no-store").vary("Origin");
    next();
  });
  if (auth)
    app.use(
      "/api/auth",
      cors({
        origin: (origin, allow) => allow(null, origin === auth.origin),
        credentials: true,
        methods: ["GET", "POST"],
        allowedHeaders: ["Content-Type", "X-CSRF-Protection"],
      }),
    );
  app.use("/api", express.json());
  const controller = new OperationsController(availability);
  app.get("/api/ready", controller.ready);
  app.get("/api/health", controller.health);
  const unavailable: express.RequestHandler = (_req, res) => {
    res.status(503).json({
      error: {
        code: "AUTH_UNAVAILABLE",
        message: "Authentication unavailable.",
      },
    });
  };
  app.post(
    ["register", "login", "refresh", "logout"].map(
      (path) => "/api/auth/" + path,
    ),
    (req, res, next) => {
      if (
        auth &&
        (req.get("Origin") !== auth.origin ||
          req.get("X-CSRF-Protection") !== "1")
      ) {
        res.status(403).json({
          error: {
            code: "CSRF_REJECTED",
            message: "Request origin or header rejected.",
          },
        });
        return;
      }
      if (
        auth &&
        /\/(register|login)\/?$/i.test(req.path) &&
        !req.is("application/json")
      ) {
        res.status(415).json({
          error: {
            code: "UNSUPPORTED_MEDIA_TYPE",
            message: "Expected application/json.",
          },
        });
        return;
      }
      next();
    },
    (req, res, next) => (auth && db ? next() : unavailable(req, res, next)),
  );
  if (auth && db) {
    const write: Write = (work) =>
      db.$transaction(async (tx) => {
        if (process.env.NODE_ENV === "test")
          checkIdentity(
            "test",
            (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
          );
        return work(tx);
      });
    app.use("/api/auth", cookieParser());
    const sessions = new Sessions(
      new PrismaSessions(write),
      new Tokens(auth.secret),
    );
    app.get(
      "/api/auth/me",
      protect((req) => sessions.identify(req.cookies.access_token)),
      (_req, res) => res.json(res.locals.user),
    );
    const controller = new AuthController(
      new Authentication(new PrismaUsers(db), passwords),
      sessions,
      auth.origin.startsWith("https:"),
    );
    app.post("/api/auth/register", controller.register);
    app.post("/api/auth/login", controller.login);
    app.post("/api/auth/refresh", controller.refresh);
    app.post("/api/auth/logout", controller.logout);
  }
  app.post(
    ["/api/auth/login", "/api/auth/logout", "/api/auth/refresh"],
    unavailable,
  );
  app.get("/api/auth/me", unavailable);
  app.use("/api", (_request, response) => {
    response
      .status(404)
      .json({ error: { code: "NOT_FOUND", message: "API route not found." } });
  });
  app.use("/api", apiError);
  return app;
}
