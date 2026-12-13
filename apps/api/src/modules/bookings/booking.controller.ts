import type { BookingService, BookingCommand } from "@repo/services";
import type { Response } from "express";
import { bookingDto } from "@repo/contracts";
export class BookingController {
  constructor(private readonly service: BookingService) {}
  async book(res: Response, input: BookingCommand) {
    const result = await this.service.book(input);
    res
      .status(result.kind === "created" ? 201 : 200)
      .json(bookingDto.parse(result.booking));
  }
}
