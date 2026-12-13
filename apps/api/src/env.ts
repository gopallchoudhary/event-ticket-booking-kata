import { z } from "zod";

const envSchema = z.object({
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

export function createEnv(env: NodeJS.ProcessEnv) {
  const safeParseResult = envSchema.safeParse(env);
  if (!safeParseResult.success) {
    const fields = safeParseResult.error.issues.map((issue) => issue.path[0]);
    throw new Error(`Invalid API setting: ${fields.join(", ")}`);
  }
  return safeParseResult.data;
}
