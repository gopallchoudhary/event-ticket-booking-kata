import { Pool, type PoolClient } from "pg";
export type { PoolClient };
export function openPool(connectionString: string) {
  return new Pool({
    connectionString,
    connectionTimeoutMillis: 1500,
    statement_timeout: 3000,
    query_timeout: 4000,
  });
}
export const identitySql =
  "SELECT current_database() AS db,current_user AS role,current_schema() AS schema";
export async function inspectDatabase(url: string) {
  const pool = openPool(url);
  try {
    return (await pool.query(identitySql)).rows[0];
  } finally {
    await pool.end();
  }
}
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/client.ts";
export function createClient(connectionString: string) {
  return new PrismaClient({
    adapter: new PrismaPg({
      connectionString,
      // A new TLS connection to Neon can take longer than the query itself.
      connectionTimeoutMillis: 8000,
      statement_timeout: 1500,
      query_timeout: 1800,
    }),
  });
}
export type DatabaseClient = ReturnType<typeof createClient>;
export async function seedAdmin(
  db: DatabaseClient,
  admin: { name: string; email: string; passwordHash: string },
  verify: (identity: { role: string; db: string; schema: string }) => void,
) {
  await db.$transaction(async (tx) => {
    const [identity] =
      await tx.$queryRawUnsafe<Parameters<typeof verify>[0][]>(identitySql);
    if (!identity) throw Error("No database identity");
    verify(identity);
    await tx.user.create({ data: { ...admin, role: "ADMIN" } });
  });
}
