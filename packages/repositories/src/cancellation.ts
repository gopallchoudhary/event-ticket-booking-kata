import type { CancellationRepository, BookingRecord } from "@repo/services";
import type { Write } from "./tx";
export class PrismaCancellations implements CancellationRepository {
  constructor(private readonly write: Write) {}
  async cancelOwned(owner: string, id: string): Promise<BookingRecord> {
    throw Error("Unavailable");
  }
}
