import { createClient } from "@repo/db";
import { AvailabilityService } from "@repo/services";
import { PrismaDatabaseProbe } from "@repo/repositories";
import http from "node:http";
import { loadAuth, loadRuntime } from "./load-env";
import { createApp } from "./server";

function init() {
  let runtime;
  try {
    runtime = { ...loadRuntime(process.env), auth: loadAuth(process.env) };
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Invalid API settings",
    );
    process.exitCode = 1;
    return;
  }

  const { env, url } = runtime;
  const client = url ? createClient(url) : undefined;
  const service = new AvailabilityService(
    client ? new PrismaDatabaseProbe(client) : undefined,
  );
  const server = http.createServer(createApp(service, runtime.auth, client));
  if (client) {
    server.once("close", () => {
      void client.$disconnect().catch(() => {
        process.exitCode = 1;
      });
    });
    const shutdown = () => server.close();
    process.once("SIGINT", shutdown);
    process.once("SIGTERM", shutdown);
  }
  server.listen(env.PORT, () => {
    console.log(`http server is running on port ${env.PORT}`);
  });
}

init();
