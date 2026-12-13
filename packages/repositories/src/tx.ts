import type { DatabaseClient } from "@repo/db";

export type Tx = Pick<DatabaseClient, "user" | "session" | "$queryRaw">;
export type Write = <T>(work: (tx: Tx) => Promise<T>) => Promise<T>;
