import type { Response } from "express";
import type { Pair } from "@repo/services";
export function cookies(res: Response, secure: boolean, pair: Pair) {
  const shared = { secure, httpOnly: true, sameSite: "lax" as const };
  res.cookie("access_token", pair.access, {
    ...shared,
    path: "/api",
    maxAge: 900000,
  });
  res.cookie("refresh_token", pair.refresh, {
    ...shared,
    path: "/api/auth",
    maxAge: (pair.end - pair.now) * 1000,
  });
}
