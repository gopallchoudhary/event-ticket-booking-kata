import type { Issuer, SessionRepository } from "@repo/services";
import { randomUUID } from "node:crypto";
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
export class PrismaSessions implements SessionRepository {
  constructor(private readonly write: Write) {}
  active(sub: string, sid: string) {
    return this.write(async (tx) => {
      const [user] = await tx.$queryRaw<
        User[]
      >`SELECT u.id,u.name,u.email,u.role::text FROM users u JOIN sessions s ON s."userId"=u.id
WHERE s.id=${sid}::uuid AND u.id=${sub}::uuid AND s."revokedAt" IS NULL AND s."expiresAt">clock_timestamp()`;
      return user ?? null;
    });
  }
  start(user: User, tokens: Issuer) {
    return this.write(async (tx) => {
      const id = randomUUID(),
        now = Math.floor(Date.now() / 1000),
        end = now + 604800;
      const pair = tokens.issue(user.id, id, now, end);
      await tx.session.create({
        data: {
          id,
          userId: user.id,
          refreshTokenHash: pair.hash,
          createdAt: new Date(now * 1000),
          expiresAt: new Date(end * 1000),
        },
      });
      return pair;
    });
  }
}
