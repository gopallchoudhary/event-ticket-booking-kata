import { readFileSync } from "node:fs";
import { parse } from "dotenv";
import { createEnv } from "./env";

function readPort() {
  try {
    return parse(readFileSync(new URL("../.env", import.meta.url), "utf8")).PORT;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return undefined;
    }
    throw error;
  }
}

export function loadEnv(input: NodeJS.ProcessEnv) {
  return createEnv({ NODE_ENV: input.NODE_ENV, PORT: readPort() });
}
