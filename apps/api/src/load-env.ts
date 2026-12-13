import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createEnv } from "./env";

function readPort(file: string) {
  try {
    return parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"))
      .PORT;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw new Error(`Cannot read API settings from ${file}`, { cause: error });
  }
}

export function loadEnv(input: NodeJS.ProcessEnv) {
  const { NODE_ENV } = createEnv({ NODE_ENV: input.NODE_ENV });
  if (NODE_ENV === "production") return createEnv(input);
  const file = NODE_ENV === "test" ? ".env.test" : ".env";
  const filePort = readPort(file);
  return createEnv({ NODE_ENV, PORT: input.PORT ?? filePort });
}
export function loadRuntime(input: NodeJS.ProcessEnv) {
  return { env: loadEnv(input), url: undefined as string | undefined };
}
