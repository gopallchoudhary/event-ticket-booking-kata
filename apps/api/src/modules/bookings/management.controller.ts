import type { BookingManagementService } from "@repo/services";
import type { RequestHandler } from "express";
import { bookingHistory } from "@repo/contracts";
export class ManagementController {
  constructor(private readonly service: BookingManagementService) {}
  history: RequestHandler = async (_req, res) => {
    if (!res.locals.user) throw Error("Missing identity");
    res.json(
      bookingHistory.parse({
        bookings: await this.service.history(res.locals.user.id),
      }),
    );
  };
}
