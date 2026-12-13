import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z
    .string()
    .regex(/^[0-9]+$/)
    .transform(Number)
    .pipe(z.number().min(1).max(65535))
    .default(8000),
});

export type ApiEnv = z.infer<typeof envSchema>;

export const productionUrlSchema = z
  .string()
  .refine((value) => {
    try {
      const url = new URL(value);
      decodeURIComponent(value);
      return (
        /^postgres(ql)?:\/\//.test(value) &&
        !!url.hostname &&
        /^\/[^/]+$/.test(url.pathname) &&
        !url.hash &&
        !/\s/.test(value)
      );
    } catch {
      return false;
    }
  })
  .optional();

export function authSettingsSchema(nodeEnv: ApiEnv["NODE_ENV"]) {
  return z.object({
    JWT_ACCESS_SECRET: z.string().regex(/^[0-9a-f]{64}$/i),
    WEB_ORIGIN: z.string().refine((value) => {
      if (!URL.canParse(value) || /[*,]/.test(value)) return false;
      const url = new URL(value);
      return (
        value === url.origin &&
        (url.protocol === "https:" ||
          (nodeEnv !== "production" &&
            url.protocol === "http:" &&
            ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))
      );
    }),
  });
}
