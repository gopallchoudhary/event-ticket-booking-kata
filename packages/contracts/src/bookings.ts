import { z } from "zod";
import { eventIdParam } from "./events";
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

export const bookingHistory = z.unknown();
