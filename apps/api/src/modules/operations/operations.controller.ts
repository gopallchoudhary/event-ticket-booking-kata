import type { Availability } from "@repo/services";
import type { Request, Response } from "express";

export class OperationsController {
  constructor(private readonly availability: Availability) {}

  ready = async (_request: Request, response: Response) => {
    response.set("Cache-Control", "no-store");
    const ready = await this.availability.ready();
    response
      .status(ready ? 200 : 503)
      .json({ status: ready ? "ready" : "unavailable" });
  };

  health(_request: Request, response: Response) {
    response.json({ status: "ok" });
  }
}
