import type {
  BookingCommand,
  BookingRepository,
  BookingResult,
} from "@repo/services";
import type { Write } from "./tx";
export class PrismaBookings implements BookingRepository {
  constructor(private readonly write: Write) {}
  async allocate(input: BookingCommand): Promise<BookingResult> {
    throw Error("Allocation unavailable");
  }
}
