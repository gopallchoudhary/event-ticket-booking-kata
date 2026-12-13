import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "./src/server.ts" },
  format: ["esm"],
  platform: "node",
  splitting: false,
  bundle: true,
  // Node 24 loads the database workspace directly so its driver resolves locally.
  noExternal: [/^@repo\/(contracts|services|repositories)$/],
  outDir: "./dist",
  clean: true,
  env: { IS_SERVER_BUILD: "true" },
  loader: { ".json": "copy" },
  minify: true,
  // Keep stack traces readable in production; the payload is not cacheable anyway.
  sourcemap: true,
});
