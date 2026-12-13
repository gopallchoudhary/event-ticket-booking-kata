import type { Request, Response } from "express";
export class OperationsController {
  health(_request: Request, response: Response) {
    response.json({ status: "ok" });
  }
}
