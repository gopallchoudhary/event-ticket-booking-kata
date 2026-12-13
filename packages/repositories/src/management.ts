import type { DatabaseClient } from "@repo/db";
import type { HistoryRepository, HistoryEntry } from "@repo/services";
export class PrismaManagement implements HistoryRepository {
  constructor(private readonly db: DatabaseClient) {}
  async history(owner: string): Promise<HistoryEntry[]> {
    return [];
  }
}
