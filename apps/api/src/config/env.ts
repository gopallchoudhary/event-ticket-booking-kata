import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { z } from "zod";
import { createEnv } from "./env.factory";
import { authSettingsSchema, productionUrlSchema } from "./env.schema";

function readSettings(file: string) {
  try {
    const prefix = import.meta.url.includes("/src/config/") ? "../.." : "..";
    return parse(
      readFileSync(new URL(`${prefix}/${file}`, import.meta.url), "utf8"),
    );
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

export function loadRuntime(input: NodeJS.ProcessEnv) {
  const { NODE_ENV } = createEnv({ NODE_ENV: input.NODE_ENV });
  if (NODE_ENV === "production") {
    const result = productionUrlSchema.safeParse(input.DATABASE_URL);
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
  const result = authSettingsSchema(NODE_ENV).safeParse(settings);
  if (!result.success) {
    throw Error(
      "Invalid API setting: " + String(result.error.issues[0]?.path[0]),
    );
  }
  return {
    secret: result.data.JWT_ACCESS_SECRET,
    origin: result.data.WEB_ORIGIN,
  };
}
