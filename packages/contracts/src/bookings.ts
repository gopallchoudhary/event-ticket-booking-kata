import { z } from "zod";
import { eventIdParam, eventDto } from "./events";
export const bookingParams = eventIdParam.transform(({ id }) => ({
  id: id.toLowerCase(),
}));
export const bookingBody = z.strictObject({
  tickets: z.number().int().positive().max(2147483647),
});

export const bookingKey = z.string().regex(/^[!-+\x2d-~]{1,128}$/);

const money = z.string().regex(/^(0|[1-9]\d*)\.\d{2}$/);
export const bookingDto = bookingBody
  .extend({
    id: z.uuid(),
    userId: z.uuid(),
    eventId: z.uuid(),
    ticketUnitPrice: money,
    totalPrice: money,
    bookedAt: z.iso.datetime(),
    status: z.enum(["CONFIRMED", "CANCELLED"]),
    cancelledAt: z.iso.datetime().nullable(),
  })
  .refine((row) => (row.status === "CONFIRMED") === (row.cancelledAt === null));
export type BookingDto = z.infer<typeof bookingDto>;

const summary = eventDto.pick({
  id: true,
  eventCode: true,
  name: true,
  venue: true,
  category: true,
  dateTime: true,
});
export const bookingHistory = z.strictObject({
  bookings: z.array(
    bookingDto
      .safeExtend({ event: summary, canCancel: z.boolean() })
      .refine((row) => row.eventId === row.event.id),
  ),
});
export type BookingHistory = z.infer<typeof bookingHistory>;

export const emptyBookingFields = z.strictObject({});
export const cancellationBody = emptyBookingFields.optional();
