import { createClient, seedAdmin } from "@repo/db";
import { adminInput } from "../src/admin";
import { passwords } from "../src/passwords";
import { loadRuntime } from "../src/load-env";
import { checkEndpoint, checkIdentity } from "../src/database-target";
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
