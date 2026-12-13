import { z } from "zod";

export type WebEnvInput = Record<string, string | boolean | undefined>;

const apiUrlSchema = z
  .string()
  .refine((value) => {
    if (!URL.canParse(value)) return false;
    const url = new URL(value);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      !url.username &&
      !url.password &&
      !url.search &&
      !url.hash &&
      url.pathname.replace(/\/+$/, "") === "/api"
    );
  })
  .transform((value) => `${new URL(value).origin}/api`);

const webEnvSchema = z.object({
  VITE_API_URL: apiUrlSchema.default("http://localhost:8000/api"),
});

export function createWebEnv(input: WebEnvInput = import.meta.env): {
  VITE_API_URL: string;
} {
  for (const [key, value] of Object.entries(input)) {
    if (
      !key.startsWith("VITE_") &&
      /(?:SECRET|PASSWORD|DATABASE_URL)/i.test(key) &&
      value !== undefined
    ) {
      throw new Error(`Forbidden server key in web configuration: ${key}`);
    }
  }
  const parsed = webEnvSchema.safeParse({ VITE_API_URL: input.VITE_API_URL });
  if (!parsed.success) {
    throw new Error("Invalid web setting: VITE_API_URL");
  }
  return parsed.data;
}

export const webEnv = createWebEnv();
