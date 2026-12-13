import { publicUser } from "@repo/contracts";
import type { AuthService, Registration, SessionService } from "@repo/services";
import type { RequestHandler } from "express";
import { sendApiError } from "../../common/utils/api-response";
import { clearAuthCookies, cookies } from "../../config/cookie";

export class AuthController {
  constructor(
    private readonly service: AuthService,
    private readonly sessions: SessionService,
    private readonly secure: boolean,
  ) {}

  me: RequestHandler = (_req, res) => {
    res.json(res.locals.user);
  };

  logout: RequestHandler = async (req, res) => {
    if (
      !(await this.sessions.logout(
        req.cookies.access_token,
        req.cookies.refresh_token,
      ))
    ) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Sign in required.");
      return;
    }
    clearAuthCookies(res, this.secure);
    res.status(204).end();
  };

  refresh: RequestHandler = async (req, res) => {
    const { pair, user } = await this.sessions.refresh(
      req.cookies.refresh_token,
    );
    cookies(res, this.secure, pair);
    res.json(publicUser.parse(user));
  };

  login: RequestHandler<
    Record<string, string>,
    unknown,
    Omit<Registration, "name">
  > = async (req, res) => {
    const user = publicUser.parse(await this.service.verify(req.body));
    cookies(res, this.secure, await this.sessions.login(user));
    res.json(user);
  };

  register: RequestHandler<Record<string, string>, unknown, Registration> =
    async (req, res) => {
      const user = await this.service.register(req.body);
      res.status(201).json(publicUser.parse(user));
    };
}
