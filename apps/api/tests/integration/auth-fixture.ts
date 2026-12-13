import { createClient, type DatabaseClient } from "@repo/db";
import { transaction, id, testUrl } from "./fixtures";
export const account = () => ({
  name: "Alice",
  email: id() + "@example.test",
  password: " abcdef ",
});
export async function withAccount(
  data: ReturnType<typeof account>,
  work: (db: DatabaseClient) => Promise<void>,
) {
  if (!/^[a-f0-9-]{36}@example\.test$/.test(data.email))
    throw Error("Unexpected fixture");
  const db = createClient(testUrl);
  try {
    await work(db);
  } finally {
    try {
      await transaction(async (c) => {
        const result = await c.query(
          "SELECT id FROM users WHERE email=$1 FOR UPDATE",
          [data.email],
        );
        for (const { id } of result.rows) {
          await c.query('DELETE FROM sessions WHERE "userId"=$1', [id]);
          await c.query("DELETE FROM users WHERE id=$1", [id]);
        }
      }, true);
    } finally {
      await db.$disconnect();
    }
  }
}
