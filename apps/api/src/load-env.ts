import { z } from "zod";
import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createEnv } from "./env";

function readSettings(file: string) {
  try {
    return parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return {};
    }
    throw new Error(`Cannot read API settings from ${file}`, { cause: error });
  }
}

export const targets = {
  development: { name: "tickets_dev", port: 55432, key: "KATA_DEV_PASSWORD" },
  test: { name: "tickets_test", port: 55433, key: "KATA_TEST_PASSWORD" },
};
const productionUrl = z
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
export function loadRuntime(input: NodeJS.ProcessEnv) {
  const { NODE_ENV } = createEnv({ NODE_ENV: input.NODE_ENV });
  if (NODE_ENV === "production") {
    const result = productionUrl.safeParse(input.DATABASE_URL);
    if (!result.success) throw new Error("Invalid API setting: DATABASE_URL");
    return { env: createEnv(input), url: result.data };
  }
  const settings: Record<string, string> = readSettings(
    NODE_ENV === "test" ? ".env.test" : ".env",
  );
  const env = createEnv({ NODE_ENV, PORT: input.PORT ?? settings.PORT });
  const { name, key, port } = targets[NODE_ENV];
  const password = z.string().regex(/\S/).safeParse(settings[key]);
  const url = password.success
    ? `postgresql://${name}:${encodeURIComponent(password.data)}@127.0.0.1:${port}/${name}`
    : undefined;
  return { env, url };
}
export function loadEnv(input: NodeJS.ProcessEnv) {
  return loadRuntime(input).env;
}
export function loadAuth(input: NodeJS.ProcessEnv) {
  const { NODE_ENV } = createEnv({ NODE_ENV: input.NODE_ENV });
  const settings: NodeJS.ProcessEnv =
    NODE_ENV === "production"
      ? input
      : readSettings(NODE_ENV === "test" ? ".env.test" : ".env");
  const { JWT_ACCESS_SECRET: secret, WEB_ORIGIN: origin } = settings;
  if (secret === undefined && origin === undefined) return undefined;
  return { secret, origin };
}
