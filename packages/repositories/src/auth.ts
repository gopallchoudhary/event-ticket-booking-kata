import type { UserRepository, User } from "@repo/services";
import type { DatabaseClient } from "@repo/db";
export class PrismaUsers implements UserRepository {
  constructor(private readonly db: Pick<DatabaseClient, "user">) {}
  async create(data: Omit<User, "id"> & { passwordHash: string }) {
    return { ...data, id: "" };
  }
}
