import { z } from "zod";

const MAX_INT32 = 2_147_483_647;
const PRICE_PATTERN = /^(?:0|[1-9]\d*)(?:\.\d{1,2})?$/;

function trimmedText(maxCodePoints: number) {
  return z
    .string()
    .trim()
    .min(1)
    .refine(
      (value) =>
        !/[\0\uD800-\uDFFF]/u.test(value) &&
        Array.from(value).length <= maxCodePoints,
    );
}

const eventCode = z
  .string()
  .trim()
  .min(1)
  .refine(
    (value) =>
      !/[\0\r\n\uD800-\uDFFF]/u.test(value) && Array.from(value).length <= 64,
  );

const eventName = trimmedText(160);
const eventVenue = trimmedText(200);

export const eventCategory = z.enum([
  "CONCERT",
  "CONFERENCE",
  "SPORTS",
  "THEATRE",
  "OTHER",
]);

export type EventCategory = z.infer<typeof eventCategory>;

const isoDateTime = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));

export const eventPrice = z
  .union([z.number(), z.string()])
  .transform((value, ctx) => {
    const raw =
      typeof value === "number"
        ? Number.isFinite(value)
          ? String(value)
          : ""
        : value.trim();
    if (!PRICE_PATTERN.test(raw)) {
      ctx.addIssue({
        code: "custom",
        message: "Price must be a nonnegative two-decimal amount.",
      });
      return z.NEVER;
    }
    const [whole, frac = ""] = raw.split(".");
    return `${whole}.${frac.padEnd(2, "0")}`;
  });

const positiveSeatCount = z.number().int().min(1).max(MAX_INT32);

const eventWriteShape = {
  eventCode,
  name: eventName,
  venue: eventVenue,
  category: eventCategory,
  dateTime: isoDateTime,
  ticketPrice: eventPrice,
};

export const createEvent = z.strictObject({
  ...eventWriteShape,
  totalSeats: positiveSeatCount,
});

export type CreateEventInput = z.infer<typeof createEvent>;

export const updateEvent = z
  .strictObject(eventWriteShape)
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one event field must be updated.",
  });

export type UpdateEventInput = z.infer<typeof updateEvent>;

export const addSeats = z.strictObject({
  quantity: positiveSeatCount,
});

export type AddSeatsInput = z.infer<typeof addSeats>;

export const eventIdParam = z.strictObject({
  id: z.uuid(),
});

export const eventListQuery = z.never();
export const eventDto = z.never();
export const eventListResponse = z.never();
