import { Router } from "express";
import type { SessionService } from "@repo/services";
import cookieParser from "cookie-parser";
import { protect } from "../../middlewares/authorize.middleware";
export function managementRoutes(sessions?: SessionService): Router {
  const router = Router();
  if (sessions)
    router.get(
      "/me",
      cookieParser(),
      protect((req) => sessions.identify(req.cookies.access_token)),
    );
  return router;
}
