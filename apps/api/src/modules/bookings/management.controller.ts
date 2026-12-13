import type {
  BookingManagementService,
  CancellationService,
} from "@repo/services";
import type { RequestHandler } from "express";
import { bookingHistory, bookingDto, bookingParams } from "@repo/contracts";
export class ManagementController {
  constructor(
    private readonly service: BookingManagementService,
    private readonly cancellations: CancellationService,
  ) {}
  cancel: RequestHandler = async (req, res) => {
    if (!res.locals.user) throw Error("Missing identity");
    const { id } = bookingParams.parse(req.params);
    const updated = await this.cancellations.cancel(res.locals.user.id, id);
    res.json(bookingDto.parse(updated));
  };
  history: RequestHandler = async (_req, res) => {
    if (!res.locals.user) throw Error("Missing identity");
    res.json(
      bookingHistory.parse({
        bookings: await this.service.history(res.locals.user.id),
      }),
    );
  };
}
