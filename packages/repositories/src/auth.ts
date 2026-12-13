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
export type Tx = Pick<DatabaseClient, "user" | "session" | "$queryRaw">;
export type Write = <T>(work: (tx: Tx) => Promise<T>) => Promise<T>;
export class PrismaSessions {
  constructor(private readonly write: Write) {}
  async start(
    user: User,
    tokens: {
      issue(
        sub: string,
        sid: string,
        now: number,
        end: number,
      ): { hash: string; now: number; end: number };
    },
  ) {
    return tokens.issue(user.id, user.id, 1, 2);
  }
}
