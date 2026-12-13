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
