import { createClient, type DatabaseClient } from "@repo/db";
import { id, testUrl } from "./fixtures";
export const account = () => ({
  name: "Alice",
  email: id() + "@example.test",
  password: " abcdef ",
});
export async function withAccount(
  data: ReturnType<typeof account>,
  work: (db: DatabaseClient) => Promise<void>,
) {
  const db = createClient(testUrl);
  try {
    await work(db);
  } finally {
    await db.$disconnect();
  }
}
