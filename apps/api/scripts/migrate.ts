import { spawnSync } from "node:child_process";
import { inspectDatabase } from "@repo/db";
import { migrate } from "../src/config/database-target";
import { loadRuntime } from "../src/config/env";
try {
  const mode = process.argv[2];
  if (mode !== "development" && mode !== "test") throw Error();
  const { url } = loadRuntime({ NODE_ENV: mode });
  await migrate(mode, url, inspectDatabase, (connection) => {
    const env = { ...process.env, KATA_MIGRATION_URL: connection };
    for (const key of Object.keys(env))
      if (/^PG|^DATABASE_URL$|^DIRECT_URL$/i.test(key))
        Reflect.deleteProperty(env, key);
    const result = spawnSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      { cwd: new URL("../../../packages/db/", import.meta.url), env },
    );
    if (result.status !== 0) throw Error();
    console.log("Verified database and deployed migrations for", mode);
  });
} catch {
  console.error(
    "Database migration failed. Check the target, credentials and migration history.",
  );
  process.exitCode = 1;
}
