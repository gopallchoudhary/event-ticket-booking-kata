import { apiError } from "./errors";
import { type Availability, AvailabilityService } from "@repo/services";
import { OperationsController } from "./operations-controller";
import express, { type Express } from "express";

export function createApp(
  availability: Availability = new AvailabilityService(),
  _auth?: { origin: string; secret: string },
): Express {
  const app = express();
  app.use("/api", express.json());
  const controller = new OperationsController(availability);
  app.get("/api/ready", controller.ready);
  app.get("/api/health", controller.health);
  const unavailable: express.RequestHandler = (_req, res) => {
    res
      .status(503)
      .json({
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
