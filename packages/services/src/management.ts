export function canCancel(
  status: "CONFIRMED" | "CANCELLED",
  start: string,
  deleted: boolean,
  at: Date,
) {
  return status === "CONFIRMED" && !deleted && Date.parse(start) > at.getTime();
}

import type { BookingRecord } from "./bookings";
import type { EventRecord } from "./events";
export interface HistoryEntry {
  booking: BookingRecord;
  event: Pick<
    EventRecord,
    "id" | "name" | "venue" | "category" | "dateTime" | "eventCode"
  >;
  deleted: boolean;
  at: Date;
}
export interface HistoryRepository {
  history(owner: string): Promise<HistoryEntry[]>;
}
export type HistoryItem = BookingRecord & {
  event: HistoryEntry["event"];
  canCancel: boolean;
};
export interface BookingManagementService {
  history(owner: string): Promise<HistoryItem[]>;
}
export class BookingManagement implements BookingManagementService {
  constructor(private readonly reader: HistoryRepository) {}
  async history(owner: string): Promise<HistoryItem[]> {
    return (await this.reader.history(owner)).map(
      ({ booking, event, deleted, at }) => ({
        ...booking,
        event,
        canCancel: canCancel(booking.status, event.dateTime, deleted, at),
      }),
    );
  }
}
