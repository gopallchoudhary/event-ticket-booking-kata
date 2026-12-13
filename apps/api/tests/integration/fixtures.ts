import { randomUUID } from "node:crypto";
import { openPool, identitySql, type PoolClient } from "@repo/db";
import {
  checkEndpoint,
  checkIdentity,
  type Identity,
} from "../../src/database-target";
import { loadRuntime } from "../../src/load-env";
export const testUrl = checkEndpoint(
  "test",
  loadRuntime({ NODE_ENV: "test" }).url,
);
export const id = randomUUID;
export type Connection = PoolClient;
export async function verify(client: Connection) {
  const result = await client.query<Identity>(identitySql);
  checkIdentity("test", result.rows[0]!);
}
export async function transaction<T>(
  work: (client: Connection) => Promise<T>,
  commit = false,
) {
  const pool = openPool(testUrl);
  try {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await verify(client);
      const result = await work(client);
      if (commit) await client.query("COMMIT");
      return result;
    } finally {
      try {
        await client.query("ROLLBACK");
      } finally {
        client.release();
      }
    }
  } finally {
    await pool.end();
  }
}
