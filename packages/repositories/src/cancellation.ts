import { BookingFailure } from "@repo/services";
import type { CancellationRepository, BookingRecord } from "@repo/services";
import type { Write } from "./tx";
export class PrismaCancellations implements CancellationRepository {
  constructor(private readonly write: Write) {}
  async cancelOwned(owner: string, id: string): Promise<BookingRecord> {
    return this.write(async (tx) => {
      const [link] = await tx.$queryRaw<
        { eventId: string }[]
      >`SELECT "eventId" FROM bookings WHERE id=${id}::uuid AND "userId"=${owner}::uuid`;
      if (!link) throw new BookingFailure("BOOKING_NOT_FOUND");
      throw Error("Unavailable");
    });
  }
}
