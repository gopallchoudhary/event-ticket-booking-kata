import type { DatabaseProbe } from "@repo/services";
import type { DatabaseClient } from "@repo/db";
export class PrismaDatabaseProbe implements DatabaseProbe {
  constructor(private readonly db: DatabaseClient) {}
  async check() {
    await this.db.$queryRaw`SELECT 1`;
  }
}
