import { z } from "zod";
const name = z
  .string()
  .trim()
  .min(1)
  .refine((value) => Array.from(value).length <= 100);
const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
export const registration = z.strictObject({
  name,
  email,
  password: z.string(),
});
export const publicUser = z.object({
  id: z.uuid(),
  name,
  email,
  role: z.enum(["USER", "ADMIN"]),
});
export type Profile = z.infer<typeof publicUser>;
