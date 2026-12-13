import { z } from "zod";
export const registration = z.object({
  name: z.string(),
  email: z.string(),
  password: z.string(),
});
export const publicUser = z.object({});
