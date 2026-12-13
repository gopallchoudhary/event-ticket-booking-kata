import { createClient, seedAdmin } from "@repo/db";
import { adminInput } from "../src/config/admin";
import { checkEndpoint, checkIdentity } from "../src/config/database-target";
import { loadRuntime } from "../src/config/env";
import { passwords } from "../src/modules/auth/auth.passwords";
try {
  const { name, email, password } = adminInput(process.env);
  const url = checkEndpoint(
    "development",
    loadRuntime({ NODE_ENV: "development" }).url,
  );
  const client = createClient(url);
  try {
    await seedAdmin(
      client,
      { name, email, passwordHash: await passwords.hash(password) },
      (identity) => checkIdentity("development", identity),
    );
    console.log("Administrator created.");
  } finally {
    await client.$disconnect();
  }
} catch {
  console.error("Administrator creation failed.");
  process.exitCode = 1;
}
