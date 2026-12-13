import type { User } from "@repo/services";
import type { Request, RequestHandler } from "express";
import { sendApiError } from "../common/utils/api-response";

export function requireAuth(
  resolve: (req: Request) => Promise<User | null>,
): RequestHandler {
  return async (req, res, next) => {
    const user = await resolve(req);
    if (!user) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Sign in required.");
      return;
    }
    res.locals.user = user;
    next();
  };
}
