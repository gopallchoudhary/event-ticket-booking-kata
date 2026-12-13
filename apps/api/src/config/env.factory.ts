import { envSchema } from "./env.schema";

export function createEnv(env: NodeJS.ProcessEnv) {
  const safeParseResult = envSchema.safeParse(env);
  if (!safeParseResult.success) {
    const fields = safeParseResult.error.issues.map((issue) => issue.path[0]);
    throw new Error(`Invalid API setting: ${fields.join(", ")}`);
  }
  return safeParseResult.data;
}
