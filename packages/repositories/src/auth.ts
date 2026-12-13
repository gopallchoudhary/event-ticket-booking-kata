import { AuthFailure, type UserRepository, type User } from "@repo/services";
import type { DatabaseClient } from "@repo/db";
export class PrismaUsers implements UserRepository {
  constructor(private readonly db: Pick<DatabaseClient, "$queryRaw">) {}
  async find(email: string) {
    const [user] = await this.db.$queryRaw<
      (User & { passwordHash: string })[]
    >`SELECT id,name,email,role::text,"passwordHash" FROM users WHERE lower(btrim(email))=lower(btrim(${email}))`;
    return user ?? null;
  }
  async create(data: Omit<User, "id"> & { passwordHash: string }) {
    const [user] = await this.db.$queryRaw<
      User[]
    >`INSERT INTO users(name,email,"passwordHash",role)
VALUES (${data.name},${data.email},${data.passwordHash},${data.role}::"Role")
ON CONFLICT (lower(btrim(email))) DO NOTHING RETURNING id,name,email,role::text`;
    if (!user) throw new AuthFailure("EMAIL_TAKEN");
    return user;
  }
}
