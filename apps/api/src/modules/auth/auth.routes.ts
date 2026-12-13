import { login, registration } from "@repo/contracts";
import type { SessionService } from "@repo/services";
import cookieParser from "cookie-parser";
import { Router, type RequestHandler } from "express";
import { sendApiError } from "../../common/utils/api-response";
import { requireAuth } from "../../middlewares/auth.middleware";
import { requireCsrfAndOrigin } from "../../middlewares/csrf.middleware";
import {
  requireJsonContentType,
  validateBody,
} from "../../middlewares/validate.middleware";
import type { AuthController } from "./auth.controller";

const unavailable: RequestHandler = (_req, res) => {
  sendApiError(res, 503, "AUTH_UNAVAILABLE", "Authentication unavailable.");
};

export function createAuthRoutes(
  auth?: { origin: string },
  controller?: AuthController,
  sessions?: SessionService,
): Router {
  const router = Router();
  const postGuards: RequestHandler[] = auth
    ? [requireCsrfAndOrigin(auth.origin)]
    : [];

  router.post(
    ["/register", "/login"],
    ...postGuards,
    ...(auth ? [requireJsonContentType] : []),
    ...(controller ? [] : [unavailable]),
  );
  router.post(
    ["/refresh", "/logout"],
    ...postGuards,
    ...(controller ? [] : [unavailable]),
  );

  if (!controller || !sessions) {
    router.get("/me", unavailable);
    return router;
  }

  router.use(cookieParser());
  router.get(
    "/me",
    requireAuth((req) => sessions.identify(req.cookies.access_token)),
    controller.me,
  );
  router.post("/register", validateBody(registration), controller.register);
  router.post("/login", validateBody(login), controller.login);
  router.post("/refresh", controller.refresh);
  router.post("/logout", controller.logout);
  return router;
}
