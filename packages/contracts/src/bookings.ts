import { z } from "zod";
import { eventIdParam } from "./events";
export const bookingParams = eventIdParam.transform(({ id }) => ({
  id: id.toLowerCase(),
}));
export const bookingBody = z.strictObject({
  tickets: z.number().int().positive().max(2147483647),
});

export const bookingKey = z.string().regex(/^[!-+\x2d-~]{1,128}$/);

export const bookingDto = z.unknown();
