import type { User } from "@repo/services";
import type { Request, RequestHandler } from "express";
import { sendApiError } from "../common/utils/api-response";
import { requireAuth } from "./auth.middleware";

export function requireRole(role: User["role"]): RequestHandler {
  return (_req, res, next) => {
    const user = res.locals.user;
    if (!user) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Sign in required.");
      return;
    }
    if (user.role !== role) {
      sendApiError(res, 403, "FORBIDDEN", "Access denied.");
      return;
    }
    next();
  };
}

export function protect(
  resolve: (req: Request) => Promise<User | null>,
  role?: User["role"],
): RequestHandler {
  const authenticate = requireAuth(resolve);
  if (!role) return authenticate;
  const authorize = requireRole(role);
  return (req, res, next) => {
    void authenticate(req, res, (error?: unknown) => {
      if (error !== undefined) {
        next(error);
        return;
      }
      authorize(req, res, next);
    });
  };
}
