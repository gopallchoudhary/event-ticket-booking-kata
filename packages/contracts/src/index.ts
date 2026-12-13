import { z } from "zod";
const name = z
  .string()
  .trim()
  .min(1)
  .refine((value) => Array.from(value).length <= 100);
const email = z.string().trim().max(254).toLowerCase().pipe(z.email());
const password = z
  .string()
  .min(1)
  .refine(
    (value) =>
      !/[\0\uD800-\uDFFF]/u.test(value) &&
      new TextEncoder().encode(value).length <= 72,
  );
export const registration = z.strictObject({
  name,
  email,
  password: password.refine((value) => Array.from(value).length >= 8),
});
export const publicUser = z.object({
  id: z.uuid(),
  name,
  email,
  role: z.enum(["USER", "ADMIN"]),
});
export type Profile = z.infer<typeof publicUser>;
export const login = z.strictObject({ email, password });
export * from "./events";

export * from "./bookings";
