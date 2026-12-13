import { type DatabaseClient, identitySql } from "@repo/db";
import type { Write } from "@repo/repositories";
import { checkIdentity, type Identity } from "../../config/database-target";

export function createDbWrite(db: DatabaseClient): Write {
  return (work) =>
    db.$transaction(async (tx) => {
      if (process.env.NODE_ENV === "test") {
        checkIdentity(
          "test",
          (await tx.$queryRawUnsafe<Identity[]>(identitySql))[0]!,
        );
      }
      return work(tx);
    });
}
