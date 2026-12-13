import { z } from "zod";
export const bookingParams = z.object({ id: z.string() });
export const bookingBody = z.object({ tickets: z.number() });
