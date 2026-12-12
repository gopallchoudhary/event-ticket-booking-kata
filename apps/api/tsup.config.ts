import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["./src/index.ts"],
  format: ["esm"],
  platform: "node",
  splitting: false,
  bundle: true,
  // Bundle internal TypeScript packages into the API build.
  noExternal: [/^@repo\//],
  outDir: "./dist",
  clean: true,
  env: { IS_SERVER_BUILD: "true" },
  loader: { ".json": "copy" },
  minify: true,
  // Keep stack traces readable in production; the payload is not cacheable anyway.
  sourcemap: true,
});
