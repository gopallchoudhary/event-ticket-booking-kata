import type { Request, RequestHandler } from "express";
import type { User } from "@repo/services";
export function protect(
  resolve: (req: Request) => Promise<User | null>,
  role?: User["role"],
): RequestHandler {
  return async (req, res, next) => {
    const user = await resolve(req);
    if (!user) {
      res
        .status(401)
        .json({
          error: { code: "UNAUTHENTICATED", message: "Sign in required." },
        });
      return;
    }
    res.locals.user = user;
    next();
  };
}
