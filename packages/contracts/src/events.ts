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

export const eventListQuery = z
  .strictObject({
    q: z
      .string()
      .trim()
      .max(160)
      .refine((value) => !/[\0\uD800-\uDFFF]/u.test(value))
      .transform((value) => (value.length > 0 ? value : undefined))
      .optional(),
    name: eventName.optional(),
    venue: eventVenue.optional(),
    minPrice: z.string().pipe(eventPrice).optional(),
    maxPrice: z.string().pipe(eventPrice).optional(),
    category: eventCategory.optional(),
    from: isoDateTime.optional(),
    to: isoDateTime.optional(),
    includePast: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
  })
  .refine(
    (value) =>
      !value.from || !value.to || value.from.getTime() <= value.to.getTime(),
    { message: "Date range start must not follow end." },
  )
  .refine(
    ({ minPrice, maxPrice }) =>
      minPrice === undefined ||
      maxPrice === undefined ||
      BigInt(minPrice.replace(".", "")) <= BigInt(maxPrice.replace(".", "")),
    { message: "Minimum price must not exceed maximum price." },
  );

export type EventListQuery = z.infer<typeof eventListQuery>;

const canonicalPriceOutput = z.string().regex(/^(?:0|[1-9]\d*)\.\d{2}$/);

export const eventDto = z.strictObject({
  id: z.uuid(),
  eventCode,
  name: eventName,
  venue: eventVenue,
  category: eventCategory,
  dateTime: z.iso.datetime({ offset: true }),
  ticketPrice: canonicalPriceOutput,
  totalSeats: positiveSeatCount,
  seatsAvailable: z.number().int().min(0).max(MAX_INT32),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});

export type EventDto = z.infer<typeof eventDto>;

export const eventListResponse = z.strictObject({
  events: z.array(eventDto),
});

export type EventListResponse = z.infer<typeof eventListResponse>;
