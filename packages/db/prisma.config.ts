import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Only the uncached migration launcher supplies this variable.
  // eslint-disable-next-line turbo/no-undeclared-env-vars
  datasource: { url: process.env.KATA_MIGRATION_URL },
});
