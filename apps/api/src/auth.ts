import { login } from "@repo/contracts";
import type { SessionService } from "@repo/services";
import { cookies } from "./cookies";
import type { RequestHandler } from "express";
import type { AuthService } from "@repo/services";
import { registration, publicUser } from "@repo/contracts";
export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly sessions: SessionService,
    private readonly secure: boolean,
  ) {}
  logout: RequestHandler = async (req, res) => {
    if (
      !(await this.sessions.logout(
        req.cookies.access_token,
        req.cookies.refresh_token,
      ))
    ) {
      res
        .status(401)
        .json({
          error: { code: "UNAUTHENTICATED", message: "Sign in required." },
        });
      return;
    }
    const options = {
      secure: this.secure,
      httpOnly: true,
      sameSite: "lax" as const,
    };
    res.clearCookie("access_token", { ...options, path: "/api" });
    res.clearCookie("refresh_token", { ...options, path: "/api/auth" });
    res.status(204).end();
  };
  refresh: RequestHandler = async (req, res) => {
    const { pair, user } = await this.sessions.refresh(
      req.cookies.refresh_token,
    );
    cookies(res, this.secure, pair);
    res.json(publicUser.parse(user));
  };
  login: RequestHandler = async (req, res) => {
    const parsed = login.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid account data." },
      });
      return;
    }
    const user = publicUser.parse(await this.service.verify(parsed.data));
    cookies(res, this.secure, await this.sessions.login(user));
    res.json(user);
  };
  register: RequestHandler = async (req, res) => {
    const parsed = registration.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: { code: "VALIDATION_ERROR", message: "Invalid account data." },
      });
      return;
    }
    const user = await this.service.register(parsed.data);
    res.status(201).json(publicUser.parse(user));
  };
}
