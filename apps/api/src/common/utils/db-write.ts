import { type DatabaseClient, identitySql } from "@repo/db";
import type { Write } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../config/database-target";

export function createDbWrite(db: DatabaseClient, mode?: "booking"): Write {
  return (work) =>
    db.$transaction(
      async (tx) => {
        if (process.env.NODE_ENV === "test") {
          checkIdentity(
            "test",
            (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
          );
        }
        if (mode === "booking")
          await tx.$queryRaw`SELECT set_config('lock_timeout','1s',true)`;
        return work(tx);
      },
      mode === "booking"
        ? { maxWait: 2000, timeout: 5000, isolationLevel: "ReadCommitted" }
        : undefined,
    );
}
