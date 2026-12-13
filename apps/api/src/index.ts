import http from "node:http";
import { loadEnv } from "./load-env";
import { createApp } from "./server";

function init() {
  let env;
  try {
    env = loadEnv(process.env);
  } catch (error) {
    console.error(
      error instanceof Error ? error.message : "Invalid API settings",
    );
    process.exitCode = 1;
    return;
  }

  const server = http.createServer(createApp());
  const PORT = env.PORT ? +env.PORT : 8000;
  server.listen(PORT, () => {
    console.log(`http server is running on port ${PORT}`);
  });
}

init();
