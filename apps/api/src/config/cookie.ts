import type { Pair } from "@repo/services";
import type { Response } from "express";

function sharedCookieOptions(secure: boolean) {
  return { secure, httpOnly: true, sameSite: "lax" as const };
}

export function cookies(res: Response, secure: boolean, pair: Pair) {
  const shared = sharedCookieOptions(secure);
  res.cookie("access_token", pair.access, {
    ...shared,
    path: "/api",
    maxAge: Math.min(pair.end - pair.now, 900) * 1000,
  });
  res.cookie("refresh_token", pair.refresh, {
    ...shared,
    path: "/api/auth",
    maxAge: (pair.end - pair.now) * 1000,
  });
}

export function clearAuthCookies(res: Response, secure: boolean) {
  const shared = sharedCookieOptions(secure);
  res.clearCookie("access_token", { ...shared, path: "/api" });
  res.clearCookie("refresh_token", { ...shared, path: "/api/auth" });
}
