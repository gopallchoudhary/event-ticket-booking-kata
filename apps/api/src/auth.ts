import type { RequestHandler } from "express";
import type { AuthService } from "@repo/services";
import { registration, publicUser } from "@repo/contracts";
export class AuthController {
  constructor(private readonly service: AuthService) {}
  register: RequestHandler = async (req, res) => {
    const parsed = registration.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({
          error: { code: "VALIDATION_ERROR", message: "Invalid account data." },
        });
      return;
    }
    const user = await this.service.register(parsed.data);
    res.status(201).json(publicUser.parse(user));
  };
}
